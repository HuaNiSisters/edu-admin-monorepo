import type { InvoiceEmailSummary } from "./invoice-email-template.ts";

type Term = { name: number; year: number; start_date: string; end_date: string };
type Payment = {
  enrolment_id: string; amount_paid: number | string;
  payment_id?: number; payment_date?: string | null;
  credit_count: number | null; cash_discount_cents: number | null;
};

function receiptPaymentBreakdown(payments: Payment[], selected: Payment[]) {
  const selectedIds = new Set(selected.map(p => p.payment_id).filter(id => id !== undefined));
  const compare = (a: Payment, b: Payment) =>
    String(a.payment_date ?? "").localeCompare(String(b.payment_date ?? "")) || (a.payment_id ?? 0) - (b.payment_id ?? 0);
  const latest = [...selected].sort(compare).at(-1);
  let previousPaidCents = 0;
  let laterPaidCents = 0;
  for (const payment of payments) {
    if (!latest || selected.includes(payment) || (payment.payment_id !== undefined && selectedIds.has(payment.payment_id))) continue;
    const cents = Math.round(Number(payment.amount_paid) * 100);
    if (compare(payment, latest) <= 0) previousPaidCents += cents;
    else laterPaidCents += cents;
  }
  return { previousPaidCents, laterPaidCents };
}
type Enrolment = {
  enrolment_id: string; class_id: string; status: string;
  ClassTime: {
    day_of_week: string; start_time: string; end_time: string;
    SubjectOffering: {
      subject_name: string; grade: number; location: string; price_per_term: number | string;
    };
  };
};

const shortDate = new Intl.DateTimeFormat("en-AU", {
  day: "numeric", month: "short", timeZone: "Australia/Sydney",
});
const longDate = new Intl.DateTimeFormat("en-AU", {
  day: "numeric", month: "long", year: "numeric", timeZone: "Australia/Sydney",
});

function formatTime(time: string) {
  const [hourText, minute = "00"] = time.split(":");
  const hour = Number(hourText);
  if (!Number.isFinite(hour)) return time;
  return `${hour % 12 || 12}${minute === "00" ? "" : `:${minute}`}${hour >= 12 ? "pm" : "am"}`;
}

function campus(location: string) {
  switch (location) {
    case "cabramatta_and_canley_vale": return "Canley Heights";
    case "parramatta": return "Parramatta";
    case "online": return "Online";
    default: return location;
  }
}

// Keep these calculations aligned with frontend/lib/utils/student-invoice.ts,
// frontend/utils/term-fees.ts and frontend/utils/textbook-fees.ts.
export function buildInvoiceEmailSummary(
  term: Term, payments: Payment[], termEnrolments: Enrolment[], includeAllEnrolments = false,
  receiptPayments: Payment[] = payments,
): InvoiceEmailSummary {
  const weeks = term.name === 5 ? 8 : 10;
  const textbookClassId = term.name === 4 ? termEnrolments.filter(e => {
    const o = e.ClassTime.SubjectOffering;
    return e.status === "active" && o.grade === 12 &&
      o.subject_name.trim().toLowerCase().includes("biology") &&
      ["cabramatta_and_canley_vale", "parramatta"].includes(o.location.toLowerCase());
  }).map(e => e.class_id).sort()[0] : undefined;
  const paymentEnrolmentIds = new Set(payments.map(p => p.enrolment_id));
  const includedEnrolments = termEnrolments.filter(e => includeAllEnrolments
    ? e.status === "active" || paymentEnrolmentIds.has(e.enrolment_id)
    : paymentEnrolmentIds.has(e.enrolment_id));
  const invoiceLines = includedEnrolments.map(e => {
    const c = e.ClassTime;
    const o = c.SubjectOffering;
    const records = payments.filter(p => p.enrolment_id === e.enrolment_id);
    const discount = records.reduce((sum, p) => sum + (p.cash_discount_cents ?? 0), 0);
    const credits = records.reduce((sum, p) => sum + (p.credit_count ?? 0), 0);
    const textbookFee = e.class_id === textbookClassId ? 5500 : 0;
    const termFee = Math.round(Math.round(Number(o.price_per_term) * 100) * weeks / 10);
    const creditValue = Math.min(termFee, Math.round(termFee / weeks) * Math.max(0, Math.floor(credits)));
    return {
      title: `Year ${o.grade} ${o.subject_name} - ${campus(o.location)}`,
      time: `${c.day_of_week.slice(0, 3)} ${formatTime(c.start_time)}-${formatTime(c.end_time)}`,
      credits, discount, gross: termFee + textbookFee, creditValue, textbookFee,
    };
  });
  if (new Set(termEnrolments.filter(e => paymentEnrolmentIds.has(e.enrolment_id)).map(e => e.enrolment_id)).size !== paymentEnrolmentIds.size) {
    throw new Error("Invoice enrolments are missing.");
  }
  return {
    termDates: `${shortDate.format(new Date(term.start_date))} - ${shortDate.format(new Date(term.end_date))}`,
    invoiceDate: longDate.format(new Date()), endDate: longDate.format(new Date(term.end_date)),
    weeks, invoiceLines,
    hasParramattaSubjects: includedEnrolments.some(e => e.ClassTime.SubjectOffering.location.toLowerCase() === "parramatta"),
    paidCents: receiptPayments.reduce((sum, p) => sum + Math.round(Number(p.amount_paid) * 100), 0),
    totalPaidCents: payments.reduce((sum, p) => sum + Math.round(Number(p.amount_paid) * 100), 0),
    ...receiptPaymentBreakdown(payments, receiptPayments),
  };
}

export type { Enrolment as InvoiceEnrolment };
