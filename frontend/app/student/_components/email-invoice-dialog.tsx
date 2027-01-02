"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import {
  getInvoiceEmailDetails, sendInvoiceEmail, type InvoiceEmailDetails,
} from "@/lib/services/student-invoice-email";
import {
  createStudentInvoicePdf, getReceiptScheduleTerms, invoiceFileName, type StudentInvoiceData,
} from "@/lib/utils/student-invoice";
import type { PaymentWithDetails } from "@/lib/api/types";
import { termService } from "@/lib/services";

type Props = {
  studentId: string;
  invoice: StudentInvoiceData;
  termPayments: PaymentWithDetails[];
  onClose: () => void;
};

const historyDate = new Intl.DateTimeFormat("en-AU", {
  dateStyle: "medium", timeStyle: "short", timeZone: "Australia/Sydney",
});

function toBase64(bytes: Uint8Array) {
  let binary = "";
  for (let offset = 0; offset < bytes.length; offset += 8192) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + 8192));
  }
  return btoa(binary);
}

export default function EmailInvoiceDialog({ studentId, invoice, termPayments, onClose }: Props) {
  const [details, setDetails] = useState<InvoiceEmailDetails | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [loadVersion, setLoadVersion] = useState(0);
  const attempt = useRef<{ requestId: string; pdfBase64: string } | null>(null);
  const paymentIds = useMemo(
    () => (invoice.paymentRecords ?? [invoice.payment]).map(p => p.payment_id).sort((a, b) => a - b),
    [invoice],
  );

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    getInvoiceEmailDetails({ studentId, paymentIds, kind: "receipt" }).then(result => {
      if (!active) return;
      setDetails(result);
      setSelected([...new Set(result.recipients.map(r => r.email.toLowerCase()).filter(Boolean))]);
    }).catch((err: unknown) => {
      if (active) setError(err instanceof Error ? err.message : "Could not load receipt details.");
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [studentId, paymentIds, loadVersion]);

  const recipients = useMemo(() => {
    const entries: { label: string; email: string; key: string }[] = [];
    for (const recipient of details?.recipients ?? []) {
      const key = recipient.email.toLowerCase();
      const existing = key ? entries.find(entry => entry.key === key) : undefined;
      if (existing) existing.label += ` / ${recipient.label}`;
      else entries.push({ ...recipient, key: key || recipient.label });
    }
    return entries;
  }, [details]);

  const toggle = (email: string, checked: boolean) => {
    const key = email.toLowerCase();
    setSelected(current => checked ? [...new Set([...current, key])] : current.filter(e => e !== key));
    // A different recipient list is a new send request.
    attempt.current = null;
  };

  const send = async () => {
    if (sending || !selected.length || !details?.configured) return;
    setSending(true);
    setError("");
    try {
      if (!attempt.current) {
        const cutoff = [...(invoice.paymentRecords ?? [invoice.payment])].sort((a, b) =>
          String(b.payment_date ?? "").localeCompare(String(a.payment_date ?? "")) || b.payment_id - a.payment_id,
        )[0]!;
        const selectedEnrolments = new Set((invoice.paymentRecords ?? [invoice.payment]).map(p => p.enrolment_id));
        const enrolments = (invoice.termEnrolments ?? invoice.enrolments)
          .filter(e => e.status === "active" || selectedEnrolments.has(e.enrolment_id));
        const ids = new Set(enrolments.map(e => e.enrolment_id));
        const paymentRecords = termPayments.filter(p => {
          const date = String(p.payment_date ?? "");
          const cutoffDate = String(cutoff.payment_date ?? "");
          return ids.has(p.enrolment_id) && (date < cutoffDate || (date === cutoffDate && p.payment_id <= cutoff.payment_id));
        });
        const schedule = getReceiptScheduleTerms(await termService.getTermsAsync(), invoice.term);
        const bytes = await createStudentInvoicePdf({ ...invoice, enrolments, paymentRecords }, "receipt", schedule);
        attempt.current = { requestId: crypto.randomUUID(), pdfBase64: toBase64(bytes) };
      }
      await sendInvoiceEmail({
        studentId, paymentIds, kind: "receipt", emails: selected, filename: invoiceFileName(invoice, "receipt"),
        ...attempt.current,
      });
      toast.success("Receipt email sent.");
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send the receipt.");
    } finally {
      setSending(false);
    }
  };

  return (
    <Dialog open onOpenChange={open => { if (!open && !sending) onClose(); }}>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Send Receipt</DialogTitle>
          <DialogDescription className="sr-only">
            Select recipients for this receipt.
          </DialogDescription>
        </DialogHeader>
        {loading && <p role="status" className="text-sm">Loading receipt email details…</p>}
        {!loading && details && (
          <div className="space-y-4">
            <p className="text-sm text-muted-foreground">
              From: {details.sender || "Not configured"}
            </p>
            <fieldset className="space-y-3">
              <legend className="mb-2 text-sm font-medium">Recipients</legend>
              {recipients.map(({ label, email, key }) => (
                <div key={key} className="flex items-start gap-3">
                  <Checkbox
                    id={`invoice-recipient-${key}`}
                    checked={Boolean(email) && selected.includes(key)}
                    disabled={!email || sending || Boolean(attempt.current)}
                    onCheckedChange={checked => toggle(email, checked === true)}
                  />
                  <label htmlFor={`invoice-recipient-${key}`} className="text-sm leading-4">
                    <span className="font-medium">{label}</span>
                    <span className="block break-all text-muted-foreground">{email || "No saved email"}</span>
                  </label>
                </div>
              ))}
            </fieldset>
            {!details.configured && (
              <p className="text-sm text-destructive">Gmail is not connected. Ask an administrator to complete Gmail email setup.</p>
            )}
            {details.preview && (
              <details open className="space-y-2 border-t pt-3">
                <summary className="cursor-pointer text-sm font-medium">Email preview</summary>
                <p className="break-words text-sm"><strong>Subject:</strong> {details.preview.subject}</p>
                <iframe
                  title="Receipt email preview"
                  srcDoc={details.preview.html}
                  sandbox=""
                  referrerPolicy="no-referrer"
                  className="h-[420px] w-full rounded-md border bg-white"
                />
                <p className="break-all text-xs text-muted-foreground">
                  PDF attachment: {invoiceFileName(invoice, "receipt")}
                </p>
              </details>
            )}
            <div className="space-y-2 border-t pt-3">
              <h3 className="text-sm font-medium">Previous emails</h3>
              {!details.history.length && <p className="text-sm text-muted-foreground">No previous emails recorded.</p>}
              {details.history.map(entry => (
                <div key={entry.request_id} className="rounded-md border p-2 text-sm">
                  <p className="font-medium">
                    {entry.status === "sent" && entry.sent_at
                      ? `Sent ${historyDate.format(new Date(entry.sent_at))}`
                      : `Unconfirmed request · ${historyDate.format(new Date(entry.created_at))}`}
                  </p>
                  <p className="break-all text-muted-foreground">{entry.recipients.join(", ")}</p>
                </div>
              ))}
            </div>
          </div>
        )}
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        {error && attempt.current && <p className="text-xs text-muted-foreground">
          Retry uses the same send request. If delivery is unconfirmed, check Gmail Sent before closing and starting another request.
        </p>}
        {!loading && !details && (
          <Button variant="outline" onClick={() => setLoadVersion(v => v + 1)}>Retry loading</Button>
        )}
        <DialogFooter>
          <Button variant="outline" disabled={sending} onClick={onClose}>Cancel</Button>
          <Button disabled={loading || sending || !details?.configured || !selected.length}
            onClick={() => void send()}>
            {sending ? "Sending…" : "Send Receipt"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
