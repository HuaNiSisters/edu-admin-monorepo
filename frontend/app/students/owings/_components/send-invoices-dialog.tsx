"use client";

import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { enrolmentService, paymentService } from "@/lib/services";
import { getInvoiceEmailDetails, sendInvoiceEmail, type InvoiceEmailDetails } from "@/lib/services/student-invoice-email";
import { createStudentInvoicePdf, invoiceFileName, type StudentTermInvoiceData } from "@/lib/utils/student-invoice";
import type { StudentOwingRow } from "./owings-columns";
import { PdfDownloadLink } from "@/components/pdf-download-link";

type Target = { key: string; row: StudentOwingRow };
type Entry = {
  details?: InvoiceEmailDetails;
  emails: string[];
  sent?: boolean;
  error?: string;
};
type Attempt = { requestId: string; pdfBase64: string; filename: string; emails: string[] };

const dateFormat = new Intl.DateTimeFormat("en-AU", {
  dateStyle: "medium", timeStyle: "short", timeZone: "Australia/Sydney",
});

function toBase64(bytes: Uint8Array) {
  let binary = "";
  for (let offset = 0; offset < bytes.length; offset += 8192) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + 8192));
  }
  return btoa(binary);
}

async function loadInvoice(row: StudentOwingRow): Promise<StudentTermInvoiceData> {
  const [allEnrolments, payments] = await Promise.all([
    enrolmentService.getEnrolmentsByStudentIdAsync(row.student_id),
    paymentService.getPaymentsByStudentIdAsync(row.student_id),
  ]);
  const termEnrolments = allEnrolments.filter(e => e.term_id === row.term_id);
  const enrolments = termEnrolments.filter(e => e.status === "active");
  if (!enrolments.length) throw new Error("No active enrolments for this term.");
  const ids = new Set(enrolments.map(e => e.enrolment_id));
  return {
    studentName: row.student_name, term: enrolments[0]!.Term, enrolments, termEnrolments,
    paymentRecords: payments.filter(p => ids.has(p.enrolment_id)),
  };
}

export default function SendInvoicesDialog({ rows, onClose, onSent }: {
  rows: StudentOwingRow[]; onClose: () => void; onSent: (key: string, sentAt: string) => void;
}) {
  const [targets] = useState<Target[]>(() => rows.map(row => ({ key: row.row_key, row })));
  const [entries, setEntries] = useState<Record<string, Entry>>(() => Object.fromEntries(
    rows.map(row => [row.row_key, { emails: [] }]),
  ));
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [previewKey, setPreviewKey] = useState("");
  const attempts = useRef(new Map<string, Attempt>());

  useEffect(() => {
    let active = true;
    let cursor = 0;
    const worker = async () => {
      while (active && cursor < targets.length) {
        const target = targets[cursor++]!;
        try {
          const details = await getInvoiceEmailDetails({
            studentId: target.row.student_id, termId: target.row.term_id, paymentIds: [], kind: "invoice",
          });
          const emails = [...new Set(details.recipients.map(r => r.email.toLowerCase()).filter(Boolean))];
          if (active) setEntries(current => ({ ...current, [target.key]: {
            details, emails,
          } }));
        } catch (error) {
          if (active) setEntries(current => ({ ...current, [target.key]: {
            emails: [], error: error instanceof Error ? error.message : "Could not load invoice details.",
          } }));
        }
      }
    };
    void Promise.all(Array.from({ length: Math.min(4, targets.length) }, worker))
      .then(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [targets]);

  const update = (key: string, changes: Partial<Entry>) => setEntries(current => ({
    ...current, [key]: { ...current[key]!, ...changes },
  }));
  const ready = targets.filter(({ key }) => {
    const entry = entries[key];
    return !entry?.sent && entry?.details?.configured && entry.emails.length > 0;
  });
  const send = async () => {
    if (sending || loading || !ready.length) return;
    setSending(true);
    let count = 0;
    for (const { key, row } of ready) {
      try {
        update(key, { error: undefined });
        let attempt = attempts.current.get(key);
        if (!attempt) {
          const invoice = await loadInvoice(row);
          attempt = {
            requestId: crypto.randomUUID(), pdfBase64: toBase64(await createStudentInvoicePdf(invoice)),
            filename: invoiceFileName(invoice), emails: [...entries[key]!.emails],
          };
          attempts.current.set(key, attempt);
        }
        const result = await sendInvoiceEmail({
          studentId: row.student_id, termId: row.term_id, paymentIds: [], kind: "invoice", ...attempt,
        });
        update(key, { sent: true });
        onSent(key, result.sentAt);
        count++;
      } catch (error) {
        update(key, { error: error instanceof Error ? error.message : "Could not send invoice." });
      }
    }
    if (count) toast.success(`${count} invoice email${count === 1 ? "" : "s"} sent.`);
    setSending(false);
  };
  const sample = targets.find(target => target.key === previewKey) ?? targets[0];
  const sampleDetails = sample ? entries[sample.key]?.details : undefined;
  const preview = sampleDetails?.preview;
  const unavailable = targets.filter(({ key }) => {
    const entry = entries[key];
    return !entry?.sent && (!entry?.details?.configured || !entry.emails.length);
  });
  const previousSends = targets.flatMap(({ key, row }) =>
    (entries[key]?.details?.history ?? []).map(item => ({ ...item, studentName: row.student_name })),
  );
  return (
    <Dialog open onOpenChange={open => { if (!open && !sending) onClose(); }}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Send email</DialogTitle>
          <DialogDescription>Send each selected student’s invoice PDF to their saved student and parent emails.</DialogDescription>
        </DialogHeader>
        {loading && <p role="status" className="text-sm">Loading email details…</p>}
        {targets.length > 0 && <div className="space-y-2">
          <h3 className="text-sm font-medium">Preview</h3>
          <Select value={sample?.key ?? ""} onValueChange={setPreviewKey} disabled={sending}>
            <SelectTrigger className="w-full">
              <SelectValue placeholder="Select a student to preview" />
            </SelectTrigger>
            <SelectContent>
              {targets.map(({ key, row }) => <SelectItem key={key} value={key}>
                {row.student_name} · {row.term_label}
              </SelectItem>)}
            </SelectContent>
          </Select>
          {sample && <PdfDownloadLink label="Download invoice PDF" disabled={sending} generate={async () => {
            const invoice = await loadInvoice(sample.row);
            return { bytes: await createStudentInvoicePdf(invoice), filename: invoiceFileName(invoice) };
          }} />}
          {preview && <>
          <p className="text-xs text-muted-foreground">From: {sampleDetails?.sender || "Not configured"}</p>
          <p className="break-all text-xs text-muted-foreground">
            To (sample): {sampleDetails?.recipients.find(recipient => recipient.email)?.email || "No saved email"}
          </p>
          <p className="break-words text-sm"><strong>Subject:</strong> {preview.subject}</p>
          <iframe title="Invoice email preview" srcDoc={preview.html} sandbox="" referrerPolicy="no-referrer"
            className="h-[420px] w-full rounded-md border bg-white" />
          <p className="text-xs text-muted-foreground">Preview uses {sample?.row.student_name}’s invoice.</p>
          </>}
          {!preview && !loading && <p className="text-sm text-muted-foreground">
            {sample ? entries[sample.key]?.error || "Preview unavailable." : "No student selected."}
          </p>}
        </div>}
        {!loading && unavailable.length > 0 && <div className="space-y-1 text-sm text-destructive" role="alert">
          <p>These invoices cannot be sent yet.</p>
          {unavailable.map(({ key, row }) => <p key={key}>
            {row.student_name} · {row.term_label} — {entries[key]?.error ||
              (!entries[key]?.details?.configured ? "Gmail is not configured" : "No saved email")}
          </p>)}
        </div>}
        {targets.filter(({ key }) => entries[key]?.sent || (entries[key]?.error && entries[key]?.details)).map(({ key, row }) =>
          <p key={key} className="text-sm" role="status">
            {row.student_name} · {row.term_label} — {entries[key]?.sent ? "Sent" : entries[key]?.error}
          </p>,
        )}
        {previousSends.length > 0 && <details className="space-y-1 text-sm">
          <summary className="cursor-pointer font-medium">Previous emails ({previousSends.length})</summary>
          {previousSends.map(item => <p key={item.request_id} className="break-words text-xs text-muted-foreground">
            {item.studentName} · {item.status === "sent" && item.sent_at
              ? `Sent ${dateFormat.format(new Date(item.sent_at))}` : `Unconfirmed ${dateFormat.format(new Date(item.created_at))}`} · {item.recipients.join(", ")}
          </p>)}
        </details>}
        <DialogFooter>
          <Button variant="outline" disabled={sending} onClick={onClose}>Close</Button>
          <Button disabled={loading || sending || !ready.length} onClick={() => void send()}>
            {sending ? "Sending…" : `Send ${ready.length} invoice${ready.length === 1 ? "" : "s"}`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
