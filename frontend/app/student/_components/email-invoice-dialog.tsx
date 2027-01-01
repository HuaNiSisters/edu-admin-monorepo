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
  createStudentInvoicePdf, invoiceFileName, type StudentInvoiceData,
} from "@/lib/utils/student-invoice";

type Props = {
  studentId: string;
  invoice: StudentInvoiceData;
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

export default function EmailInvoiceDialog({ studentId, invoice, onClose }: Props) {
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
    getInvoiceEmailDetails({ studentId, paymentIds }).then(result => {
      if (!active) return;
      setDetails(result);
      setSelected([...new Set(result.recipients.map(r => r.email.toLowerCase()).filter(Boolean))]);
    }).catch((err: unknown) => {
      if (active) setError(err instanceof Error ? err.message : "Could not load invoice details.");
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
        const bytes = await createStudentInvoicePdf(invoice);
        attempt.current = { requestId: crypto.randomUUID(), pdfBase64: toBase64(bytes) };
      }
      await sendInvoiceEmail({
        studentId, paymentIds, emails: selected, filename: invoiceFileName(invoice),
        ...attempt.current,
      });
      toast.success("Invoice email sent.");
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send the invoice.");
    } finally {
      setSending(false);
    }
  };

  return (
    <Dialog open onOpenChange={open => { if (!open && !sending) onClose(); }}>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Email Invoice</DialogTitle>
          <DialogDescription className="sr-only">
            Select recipients for this invoice.
          </DialogDescription>
        </DialogHeader>
        {loading && <p role="status" className="text-sm">Loading invoice email details…</p>}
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
                    disabled={!email || sending}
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
              <p className="text-sm text-destructive">Gmail is not connected. Ask an administrator to complete Gmail invoice setup.</p>
            )}
            {details.preview && (
              <details open className="space-y-2 border-t pt-3">
                <summary className="cursor-pointer text-sm font-medium">Email preview</summary>
                <p className="break-words text-sm"><strong>Subject:</strong> {details.preview.subject}</p>
                <iframe
                  title="Invoice email preview"
                  srcDoc={details.preview.html}
                  sandbox=""
                  referrerPolicy="no-referrer"
                  className="h-[420px] w-full rounded-md border bg-white"
                />
                <p className="break-all text-xs text-muted-foreground">
                  PDF attachment: {invoiceFileName(invoice)}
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
        {!loading && !details && (
          <Button variant="outline" onClick={() => setLoadVersion(v => v + 1)}>Retry loading</Button>
        )}
        <DialogFooter>
          <Button variant="outline" disabled={sending} onClick={onClose}>Cancel</Button>
          <Button disabled={loading || sending || !details?.configured || !selected.length}
            onClick={() => void send()}>
            {sending ? "Sending…" : "Send Invoice"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
