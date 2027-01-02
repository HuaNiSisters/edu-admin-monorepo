type InvoiceLine = {
  title: string; time: string; credits: number; discount: number;
  gross: number; creditValue: number; textbookFee: number;
};

export type InvoiceEmailSummary = {
  termDates: string; invoiceDate: string; endDate: string; weeks: number;
  invoiceLines: InvoiceLine[]; paidCents: number; totalPaidCents: number;
  previousPaidCents: number; laterPaidCents: number;
  hasParramattaSubjects?: boolean;
  termSchedule?: { label: string; dates: string; weeks: number }[];
};

export function isInvoiceEmailSummary(value: unknown): value is InvoiceEmailSummary {
  if (!value || typeof value !== "object") return false;
  const s = value as Record<string, unknown>;
  const text = (v: unknown) => typeof v === "string" && v.length > 0 && v.length <= 160;
  const amount = (v: unknown) => Number.isSafeInteger(v) && Number(v) >= 0 && Number(v) <= 1_000_000_000;
  return text(s.termDates) && text(s.invoiceDate) && text(s.endDate) &&
    amount(s.weeks) && amount(s.paidCents) && amount(s.totalPaidCents) &&
    amount(s.previousPaidCents) && amount(s.laterPaidCents) &&
    Array.isArray(s.invoiceLines) && s.invoiceLines.length > 0 && s.invoiceLines.length <= 200 &&
    s.invoiceLines.every((line: Record<string, unknown>) => line && text(line.title) &&
      typeof line.time === "string" && line.time.length <= 160 &&
      [line.credits, line.discount, line.gross, line.creditValue, line.textbookFee].every(amount));
}

const escapeHtml = (value: string) => value.replace(/[&<>"']/g, char => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
})[char]!);

const currency = new Intl.NumberFormat("en-AU", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const money = (cents: number) => `$ ${currency.format(cents / 100)}`;

export function renderInvoiceEmail(
  studentName: string, term: { year: number; name: number }, summary: InvoiceEmailSummary,
  kind: "invoice" | "receipt" = "invoice",
) {
  const gross = summary.invoiceLines.reduce((sum, line) => sum + line.gross, 0);
  const discount = summary.invoiceLines.reduce((sum, line) => sum + line.discount, 0);
  const credits = summary.invoiceLines.reduce((sum, line) => sum + line.creditValue, 0);
  const rows = summary.invoiceLines.map(line => {
    const details = [
      line.time,
      line.textbookFee ? `Textbook: ${money(line.textbookFee)}` : "",
      line.credits ? `Credits: ${line.credits} (-${money(line.creditValue)})` : "",
      line.discount ? `Cash discount: -${money(line.discount)}` : "",
    ].filter(Boolean).join(" | ");
    return `<tr><td style="padding:14px 0;border-bottom:1px solid #d7dce0;vertical-align:top">${escapeHtml(line.title)}
      ${details ? `<br><span style="font-size:13px;color:#626970">${escapeHtml(details)}</span>` : ""}</td>
      <td style="padding:14px 0 14px 12px;border-bottom:1px solid #d7dce0;text-align:right;vertical-align:top;white-space:nowrap">${money(line.gross)}</td></tr>`;
  }).join("");
  const totalRow = (label: string, value: string, bold = false) =>
    `<tr><td style="padding:5px 0;${bold ? "font-weight:bold" : ""}">${label}</td>
      <td style="padding:5px 0;text-align:right;${bold ? "font-weight:bold" : ""}">${value}</td></tr>`;
  return `<!doctype html><html><body style="margin:0;padding:0;background:#f7f8f7;color:#222;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:1.5">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f7f8f7"><tr><td align="center">
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr><td align="center" style="background:#e9eae9;padding:22px 12px">
        <img src="cid:peak-invoice-logo" alt="PEAK Tuition" width="225" style="display:block;width:225px;max-width:90%;height:auto;border:0">
      </td></tr></table>
      <table role="presentation" width="600" cellspacing="0" cellpadding="0" style="width:100%;max-width:600px"><tr><td style="padding:34px 22px 30px">
        <p style="font-size:22px;font-weight:bold;margin:0 0 22px">${kind === "receipt" ? "Hi" : "Hello"} ${escapeHtml(studentName)},</p>
        <p style="margin:0 0 20px">${kind === "receipt" ? "Thanks for paying! Here is your receipt for" : "Please find your invoice attached for"} <strong>${term.year} Term ${term.name}</strong>.</p>
        <p style="margin:0 0 22px;color:#555">${escapeHtml(summary.termDates)} &nbsp; (${summary.weeks} weeks)</p>
        <p style="text-align:right;font-weight:bold;margin:0 0 10px">${escapeHtml(summary.invoiceDate)}</p>
        <table width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse;font-size:15px">
          <tr><th align="left" style="padding:10px 0;border-bottom:1px solid #858b91">Description</th>
          <th align="right" style="padding:10px 0;border-bottom:1px solid #858b91">Amount</th></tr>
          ${rows}
          ${totalRow(kind === "receipt" ? "Total Due" : "Total before adjustments", money(kind === "receipt" ? Math.max(0, gross - discount - credits) : gross), true)}
          ${kind === "invoice" && discount ? totalRow("Cash discount", "-" + money(discount)) : ""}
          ${kind === "invoice" && credits ? totalRow("Lesson credits", "-" + money(credits)) : ""}
          ${kind === "receipt" && summary.previousPaidCents > 0 ? totalRow("Previous Payments", "-" + money(summary.previousPaidCents)) : ""}
          ${kind === "receipt" ? totalRow("Current Payment", "-" + money(summary.paidCents)) : ""}
          ${kind === "receipt" && summary.laterPaidCents ? totalRow("Later Payments", "-" + money(summary.laterPaidCents)) : ""}
          ${kind === "receipt"
            ? totalRow("Balance Remaining", money(Math.max(0, gross - discount - credits - summary.totalPaidCents)), true)
            : totalRow("Total after adjustments", money(Math.max(0, gross - discount - credits)), true)}
        </table>
        ${kind === "receipt" ? `
          ${summary.termSchedule?.length ? `<p style="margin:30px 0 12px">Our term dates for standard classes are:</p>
            <table width="100%" cellspacing="0" cellpadding="0" style="font-size:15px">${summary.termSchedule.map(t =>
              `<tr><td style="padding:4px 8px 4px 0"><strong>${escapeHtml(t.label)}</strong></td><td style="padding:4px 0">${escapeHtml(t.dates)} (${t.weeks} weeks)</td></tr>`
            ).join("")}</table>` : ""}
          <p style="margin:30px 0 18px"><strong>Please keep this receipt as proof of payment for the term.</strong></p>` : `
        <p style="margin:30px 0 12px">There are two ways to make a payment:</p>
        <p style="margin:0 0 12px">1. By <strong>CASH</strong> at either our Canley Heights or Parramatta campus.</p>
        ${summary.hasParramattaSubjects ? '<p style="margin:0 0 12px"><strong>Parramatta cash discount:</strong> Save $20 per Parramatta subject when paying in cash.</p>' : ""}
        <p style="margin:0 0 12px">2. By <strong>BANK</strong> transfer to the details below, and send a screenshot of the transfer receipt to confirm payment:</p>
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr><td style="background:#e9eae9;border-radius:10px;padding:15px 20px">
          <strong>PEAK TUITION PTY LTD</strong><br>BSB: 112 879<br>Acct no.: 469 488 939
        </td></tr></table>
        <p style="margin:22px 0 12px">Payment must be received by the <strong>END OF TERM ${escapeHtml(summary.endDate)}</strong> to secure a place for the following term.</p>
        <p style="margin:0 0 18px">For any questions, please feel free to reach out for assistance.</p>`}
        <p style="margin:0">Thank you,<br>PEAK Tuition</p>
      </td></tr></table>
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr><td align="center" style="background:#e9eae9;padding:20px 12px">
        <strong>PEAK Tuition</strong><br>
        Hieu Le: <a href="tel:0404754848" style="color:#333">0404 754 848</a> &nbsp; | &nbsp;
        Office: <a href="tel:0497952888" style="color:#333">0497 952 888</a><br>
        <a href="https://www.peaktuition.com.au" style="color:#21693e">www.peaktuition.com.au</a>
      </td></tr></table>
    </td></tr></table></body></html>`;
}
