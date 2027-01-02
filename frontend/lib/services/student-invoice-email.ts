import { createClient } from "@/lib/api/supabase/client";

export type InvoiceRecipient = { label: string; email: string };
export type InvoiceEmailHistory = {
  request_id: string;
  recipients: string[];
  sender: string;
  status: "pending" | "sent";
  sent_at: string | null;
  created_at: string;
};
export type InvoiceEmailDetails = {
  recipients: InvoiceRecipient[];
  sender: string;
  configured: boolean;
  history: InvoiceEmailHistory[];
  preview?: { subject: string; html: string };
};

type InvoiceRequest = {
  studentId: string;
  paymentIds: number[];
  termId?: string;
  kind?: "invoice" | "receipt";
};

async function invokeInvoiceEmail<T>(body: Record<string, unknown>): Promise<T> {
  const { data, error } = await createClient().functions.invoke("send-student-invoice", { body });
  if (error) {
    const response = (error as { context?: Response }).context;
    const details = response instanceof Response
      ? await response.clone().json().catch(() => null)
      : null;
    throw new Error(details?.error || error.message || "Could not contact the invoice email service.");
  }
  return data as T;
}

export function getInvoiceEmailDetails(request: InvoiceRequest) {
  return invokeInvoiceEmail<InvoiceEmailDetails>({ ...request, action: "details" });
}

export async function getOwingInvoiceHistory(owings: { studentId: string; termId: string }[]) {
  const sends: { studentId: string; termId: string; sentAt: string }[] = [];
  for (let offset = 0; offset < owings.length; offset += 100) {
    const result = await invokeInvoiceEmail<{ sends: typeof sends }>({
      action: "owing-history", owings: owings.slice(offset, offset + 100),
    });
    sends.push(...result.sends);
  }
  return sends;
}

export function sendInvoiceEmail(request: InvoiceRequest & {
  requestId: string;
  emails: string[];
  filename: string;
  pdfBase64: string;
}) {
  return invokeInvoiceEmail<{ sentAt: string }>({ ...request, action: "send" });
}
