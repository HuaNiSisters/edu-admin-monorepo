import { PDFDocument, rgb } from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";
import { getCreditValueInCents, getTermFeeInCents, getTermWeeks } from "@/utils/term-fees";
import { BIOLOGY_TEXTBOOK_FEE_CENTS, getTextbookFeeEnrolmentId } from "@/utils/textbook-fees";
import type { PDFFont, PDFPage } from "pdf-lib";
import type {
  EnrolmentWithClassAndTerm,
  PaymentWithDetails,
  Term,
} from "@/lib/api/types";

export type StudentInvoiceData = {
  payment: PaymentWithDetails;
  paymentRecords?: PaymentWithDetails[];
  receiptPaymentRecords?: PaymentWithDetails[];
  term: Term;
  enrolments: EnrolmentWithClassAndTerm[];
  termEnrolments?: EnrolmentWithClassAndTerm[];
};

export type StudentTermInvoiceData = Omit<StudentInvoiceData, "payment"> & {
  payment?: never;
  studentName: string;
};

type InvoiceDocumentData = StudentInvoiceData | StudentTermInvoiceData;
export type InvoiceDocumentKind = "invoice" | "receipt";

const invoiceCurrency = new Intl.NumberFormat("en-AU", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const dateFormatter = new Intl.DateTimeFormat("en-AU", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "Australia/Sydney",
});

const shortDateFormatter = new Intl.DateTimeFormat("en-AU", {
  day: "numeric",
  month: "short",
  timeZone: "Australia/Sydney",
});

const formatTime = (time: string) => {
  const [hourText, minuteText = "00"] = time.split(":");
  const hour = Number(hourText);
  if (!Number.isFinite(hour)) return time;
  const displayHour = hour % 12 || 12;
  const period = hour >= 12 ? "pm" : "am";
  return `${displayHour}${minuteText === "00" ? "" : `:${minuteText}`}${period}`;
};

const shortDay = (day: string) => day.slice(0, 3);

const campusName = (location: string) => {
  switch (location) {
    case "cabramatta_and_canley_vale":
      return "Canley Heights";
    case "parramatta":
      return "Parramatta";
    case "online":
      return "Online";
    default:
      return location;
  }
};

const coverText = (
  page: PDFPage,
  region: { x: number; top: number; width: number; height: number },
) => {
  const pageHeight = page.getHeight();
  page.drawRectangle({
    x: region.x,
    y: pageHeight - region.top - region.height,
    width: region.width,
    height: region.height,
    color: rgb(1, 1, 1),
  });
};

const drawText = (
  page: PDFPage,
  text: string,
  x: number,
  baselineFromTop: number,
  font: PDFFont,
  size: number,
  maxWidth?: number,
) => {
  let fontSize = size;
  if (maxWidth) {
    while (font.widthOfTextAtSize(text, fontSize) > maxWidth && fontSize > 8) {
      fontSize -= 0.25;
    }
  }
  page.drawText(text, {
    x,
    y: page.getHeight() - baselineFromTop,
    font,
    size: fontSize,
    color: rgb(0, 0, 0),
  });
};

export function getReceiptScheduleTerms(terms: Term[], current: Term): Term[] {
  const baseYear = current.name <= 3 ? current.year - 1 : current.year;
  return terms.filter(t => (t.year === baseYear && t.name >= 4) || (t.year === baseYear + 1 && t.name <= 3))
    .sort((a, b) => String(a.start_date).localeCompare(String(b.start_date)));
}

export const createStudentInvoicePdf = async (
  data: InvoiceDocumentData, kind: InvoiceDocumentKind = "invoice", receiptSchedule: Term[] = [],
) => {
  const {
  payment,
  paymentRecords = payment ? [payment] : [],
  term,
  enrolments,
  termEnrolments = enrolments,
  } = data;
  const response = await fetch("/student-invoice-template.pdf");
  if (!response.ok) throw new Error("Could not load the invoice template.");

  const pdf = await PDFDocument.load(await response.arrayBuffer());
  pdf.registerFontkit(fontkit);
  const page = pdf.getPages()[0];
  if (!page) throw new Error("The invoice template has no pages.");

  const [regularFontResponse, boldFontResponse] = await Promise.all([
    fetch("/fonts/segoe-ui-regular.woff"),
    fetch("/fonts/segoe-ui-semibold.woff"),
  ]);
  if (!regularFontResponse.ok || !boldFontResponse.ok) {
    throw new Error("Could not load the invoice fonts.");
  }
  const [regularFontBytes, boldFontBytes] = await Promise.all([
    regularFontResponse.arrayBuffer(),
    boldFontResponse.arrayBuffer(),
  ]);
  const regularFont = await pdf.embedFont(regularFontBytes, { subset: true });
  const boldFont = await pdf.embedFont(boldFontBytes, { subset: true });
  const studentName = (payment?.student_name ?? ("studentName" in data ? data.studentName : "")).trim();
  const termDates = `${shortDateFormatter.format(new Date(term.start_date))} - ${shortDateFormatter.format(new Date(term.end_date))}`;
  const invoiceDate = dateFormatter.format(new Date());
  const classes = enrolments;
  const textbookClassId = getTextbookFeeEnrolmentId(term.name, termEnrolments.filter((item) => item.status === "active").map((item) => ({
    id: item.class_id, grade: item.ClassTime.SubjectOffering.grade,
    subjectName: item.ClassTime.SubjectOffering.subject_name, location: item.ClassTime.SubjectOffering.location,
  })));
  if (!classes.length && !payment) throw new Error("No enrolments found for this invoice.");
  const invoiceLines = classes.length
    ? classes.map((enrolment) => {
        const offering = enrolment.ClassTime.SubjectOffering;
        const records = paymentRecords.filter((record) => record.enrolment_id === enrolment.enrolment_id);
        const discount = records.reduce((total, record) => total + (record.cash_discount_cents ?? 0), 0);
        const credits = records.reduce((total, record) => total + (record.credit_count ?? 0), 0);
        const textbookFee = enrolment.class_id === textbookClassId ? BIOLOGY_TEXTBOOK_FEE_CENTS : 0;
        const gross = getTermFeeInCents(Number(offering.price_per_term), term.name) + textbookFee;
        const creditValue = getCreditValueInCents(Number(offering.price_per_term), term.name, credits);
        return {
          title: `Year ${offering.grade} ${offering.subject_name} - ${campusName(offering.location)}`,
          time: `${shortDay(enrolment.ClassTime.day_of_week)} ${formatTime(enrolment.ClassTime.start_time)}-${formatTime(enrolment.ClassTime.end_time)}`,
          credits, discount, gross, creditValue, textbookFee,
        };
      })
    : payment ? [{
        title: `Year ${payment.grade} ${payment.subject_name} - ${campusName(payment.location)}`,
        time: "",
        credits: payment.credit_count ?? 0,
        textbookFee: 0,
        discount: payment.cash_discount_cents ?? 0,
        gross: getTermFeeInCents(Number(payment.subject_price), term.name),
        creditValue: getCreditValueInCents(Number(payment.subject_price), term.name, payment.credit_count ?? 0),
      }] : [];
  const discountCents = invoiceLines.reduce((total, line) => total + line.discount, 0);
  const creditCents = invoiceLines.reduce((total, line) => total + line.creditValue, 0);
  const grossCents = invoiceLines.reduce((total, line) => total + line.gross, 0);
  const hasParramattaSubjects = classes.length
    ? classes.some(item => item.ClassTime.SubjectOffering.location.toLowerCase() === "parramatta")
    : payment?.location?.toLowerCase() === "parramatta";
  const paidCents = paymentRecords.reduce((total, record) => total + Math.round(record.amount_paid * 100), 0);
  const receiptPayments = data.receiptPaymentRecords ?? paymentRecords;
  const receiptPaidCents = receiptPayments
    .reduce((total, record) => total + Math.round(record.amount_paid * 100), 0);
  const selectedPaymentIds = new Set(receiptPayments.map(record => record.payment_id));
  const comparePayments = (a: PaymentWithDetails, b: PaymentWithDetails) =>
    String(a.payment_date ?? "").localeCompare(String(b.payment_date ?? "")) || a.payment_id - b.payment_id;
  const latestReceiptPayment = [...receiptPayments].sort(comparePayments).at(-1);
  let previousPaidCents = 0;
  let laterPaidCents = 0;
  for (const record of paymentRecords) {
    if (!latestReceiptPayment || selectedPaymentIds.has(record.payment_id)) continue;
    const cents = Math.round(record.amount_paid * 100);
    if (comparePayments(record, latestReceiptPayment) <= 0) previousPaidCents += cents;
    else laterPaidCents += cents;
  }
  const money = (cents: number) => `$ ${invoiceCurrency.format(cents / 100)}`;
  // Replace the template's bracketed fields and optional fee rows while
  // leaving its logo, rules, payment details, and typography in place.
  coverText(page, { x: 40, top: 140, width: 225, height: 24 });
  drawText(page, `Hi ${studentName},`, 41.5, 154.6, boldFont, 12, 220);

  coverText(page, { x: 40, top: 161, width: 500, height: 25 });
  drawText(
    page,
    `${kind === "receipt" ? "Thanks for paying! Here is your receipt" : "Here is your invoice"} for ${term.year} Term ${term.name}:  ${termDates}  (${getTermWeeks(term.name)} weeks)`,
    41.5,
    176.1,
    regularFont,
    12,
    495,
  );

  // Reposition the date and column headings together to leave room below
  // the term introduction while preserving the template's table rule.
  coverText(page, { x: 40, top: 184, width: 500, height: 59 });
  const documentDate = kind === "receipt" && payment?.payment_date
    ? dateFormatter.format(new Date(payment.payment_date)) : invoiceDate;
  drawText(page, documentDate, 317.6, 215.5, boldFont, 12, 170);
  drawText(page, "Description", 41.5, 235.5, boldFont, 12, 220);
  drawText(page, "Amount", 317.6, 235.5, boldFont, 12, 170);

  coverText(page, { x: 40, top: 256, width: 260, height: 129 });
  coverText(page, { x: 316, top: 258, width: 180, height: 124 });
  const drawInvoiceLine = (target: PDFPage, line: typeof invoiceLines[number], top: number) => {
    drawText(target, line.title, 41.5, top, regularFont, 10.5, 260);
    const details = [
      line.time,
      line.textbookFee > 0 ? `Textbook: ${money(line.textbookFee)}` : "",
      line.credits > 0 ? `Credits: ${line.credits} (-${money(line.creditValue)})` : "",
      line.discount > 0 ? `Cash discount: -${money(line.discount)}` : "",
    ].filter(Boolean).join(" | ");
    if (details) drawText(target, details, 41.5, top + 12, regularFont, 8.5, 265);
    drawText(target, money(line.gross), 317.6, top, regularFont, 11, 170);
  };
  invoiceLines.slice(0, 4).forEach((line, index) => drawInvoiceLine(page, line, 269 + index * 28));
  if (invoiceLines.length > 4) {
    drawText(page, "Additional enrolments on following pages", 41.5, 381, regularFont, 8.5, 260);
  }
  for (let offset = 4; offset < invoiceLines.length; offset += 16) {
    const continuation = pdf.addPage([595.2, 841.92]);
    drawText(continuation, `Student ${kind} - enrolment details`, 41.5, 55, boldFont, 16, 480);
    drawText(continuation, `${studentName} | ${term.year} Term ${term.name}`, 41.5, 78, regularFont, 11, 480);
    drawText(continuation, "Description", 41.5, 112, boldFont, 11, 260);
    drawText(continuation, "Amount", 317.6, 112, boldFont, 11, 170);
    invoiceLines.slice(offset, offset + 16).forEach((line, index) => drawInvoiceLine(continuation, line, 140 + index * 38));
  }
  coverText(page, { x: 30, top: 388, width: 535, height: 34 });
  drawText(page, "Total before adjustments", 41.5, 405, boldFont, 12, 220);
  drawText(
    page,
    money(grossCents),
    317.6,
    405,
    boldFont,
    12,
    115,
  );

  coverText(page, { x: 30, top: 438, width: 535, height: 68 });
  if (discountCents > 0) {
    drawText(page, "Cash discount", 41.5, 453, regularFont, 12, 220);
    drawText(page, `-${money(discountCents)}`, 317.6, 453, regularFont, 12, 170);
  }
  if (creditCents > 0) {
    drawText(page, "Lesson credits", 41.5, 473, regularFont, 12, 220);
    drawText(page, `-${money(creditCents)}`, 317.6, 473, regularFont, 12, 170);
  }
  coverText(page, { x: 30, top: 515, width: 535, height: 38 });
  const totalLabel = "Total after adjustments";
  if (kind === "receipt") {
    coverText(page, { x: 30, top: 388, width: 535, height: 165 });
    const due = Math.max(0, grossCents - discountCents - creditCents);
    const receiptRows: [string, number][] = [
      ["Total Due", due],
      ...(previousPaidCents > 0 ? [["Previous Payments", -previousPaidCents] as [string, number]] : []),
      ["Current Payment", -receiptPaidCents],
      ...(laterPaidCents ? [["Later Payments", -laterPaidCents] as [string, number]] : []),
      ["Balance Remaining", Math.max(0, due - paidCents)],
    ];
    for (const [index, [label, amount]] of receiptRows.entries()) {
      const font = index === receiptRows.length - 1 ? boldFont : regularFont;
      drawText(page, label, 41.5, 405 + index * 22, font, 12, 220);
      drawText(page, amount < 0 ? `-${money(-amount)}` : money(amount), 317.6, 405 + index * 22, font, 12, 170);
    }
  } else {
  drawText(page, totalLabel, 41.5, 531.4, boldFont, 12, 180);
  drawText(
    page,
    "(pay by date)",
    41.5 + boldFont.widthOfTextAtSize(totalLabel, 12) + 4,
    531.4,
    regularFont,
    12,
    150,
  );
  drawText(
    page,
    money(Math.max(0, grossCents - discountCents - creditCents)),
    317.6,
    531.4,
    boldFont,
    12,
    175,
  );
  }

  const endDate = dateFormatter.format(new Date(term.end_date));
  if (kind === "receipt") {
    coverText(page, { x: 35, top: 560, width: 525, height: 220 });
    if (receiptSchedule.length) {
      drawText(page, "Our term dates for standard classes are:", 41.5, 590, regularFont, 11, 500);
      receiptSchedule.slice(0, 5).forEach((t, index) => {
        const dates = `${shortDateFormatter.format(new Date(t.start_date))} - ${shortDateFormatter.format(new Date(t.end_date))}`;
        drawText(page, `Term ${t.name} (${t.year})`, 41.5, 615 + index * 21, boldFont, 10, 120);
        drawText(page, `${dates} (${getTermWeeks(t.name)} weeks)`, 165, 615 + index * 21, regularFont, 10, 320);
      });
    }
    drawText(page, "Please keep this receipt as proof of payment for the term.", 41.5, 748, boldFont, 11, 500);
  } else if (hasParramattaSubjects) {
    coverText(page, { x: 35, top: 565, width: 525, height: 215 });
    drawText(page, "There are two ways to make a payment:", 41.5, 588, regularFont, 11, 500);
    drawText(page, "1. By CASH at either our Canley Heights or Parramatta campus.", 41.5, 610, regularFont, 11, 500);
    drawText(page, "Parramatta cash discount: Save $20 per Parramatta subject when paying in cash.", 41.5, 628, boldFont, 10.5, 510);
    drawText(page, "2. By BANK transfer to the details below, and send a screenshot of the transfer receipt to", 41.5, 651, regularFont, 11, 510);
    drawText(page, "confirm payment:", 41.5, 667, regularFont, 11, 500);
    drawText(page, "PEAK TUITION PTY LTD", 112, 693, boldFont, 11, 400);
    drawText(page, "BSB: 112 879", 112, 708, regularFont, 11, 400);
    drawText(page, "Acct no.: 469 488 939", 112, 723, regularFont, 11, 400);
    drawText(page, `Payment must be received by the END OF TERM ${endDate} to secure a`, 41.5, 748, regularFont, 11, 500);
    drawText(page, "place for the following term.", 41.5, 765, regularFont, 11, 500);
  } else {
  coverText(page, { x: 40, top: 728, width: 510, height: 52 });
  drawText(
    page,
    `Payment must be received by the END OF TERM ${endDate} to secure a`,
    41.5,
    745,
    regularFont,
    11,
    500,
  );
  drawText(page, "place for the following term.", 41.5, 764, regularFont, 11, 500);
  }

  pdf.setTitle(invoiceFileName(data, kind));
  return pdf.save();
};

export const invoiceFileName = (data: InvoiceDocumentData, kind: InvoiceDocumentKind = "invoice") => {
  const safeName = (data.payment?.student_name ?? ("studentName" in data ? data.studentName : "Student"))
    .replace(/[^a-z0-9]+/gi, "-")
    .replace(/^-|-$/g, "");
  return `${kind === "receipt" ? "Receipt" : "Invoice"}-${safeName || "Student"}-T${data.term.name}-${data.term.year}.pdf`;
};

export const downloadStudentInvoice = async (data: StudentInvoiceData) => {
  const bytes = await createStudentInvoicePdf(data);
  const blob = new Blob([Uint8Array.from(bytes).buffer], {
    type: "application/pdf",
  });
  const url = URL.createObjectURL(blob);
  const downloadLink = document.createElement("a");
  downloadLink.href = url;
  downloadLink.download = invoiceFileName(data);
  downloadLink.style.display = "none";
  document.body.append(downloadLink);
  downloadLink.click();
  downloadLink.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
};
