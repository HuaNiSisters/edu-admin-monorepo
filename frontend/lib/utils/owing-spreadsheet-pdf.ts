import { PDFDocument, rgb } from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";
import type { PDFFont, PDFPage } from "pdf-lib";
import type { StudentOwingRow } from "@/app/students/owings/_components/owings-columns";

export type OwingSpreadsheetRow = StudentOwingRow & { sent: boolean };

const PAGE_WIDTH = 841.89;
const PAGE_HEIGHT = 595.28;
const MARGIN = 28;
const TABLE_WIDTH = PAGE_WIDTH - MARGIN * 2;
const columns = [
  { label: "#", width: 24 },
  { label: "Sent", width: 34 },
  { label: "Paid", width: 34 },
  { label: "Text", width: 34 },
  { label: "Call", width: 34 },
  { label: "Student", width: 103 },
  { label: "Parents", width: 145 },
  { label: "Term", width: 68 },
  { label: "Class", width: 190 },
  { label: "Amount", width: 120 },
];

const currency = new Intl.NumberFormat("en-AU", {
  style: "currency",
  currency: "AUD",
  maximumFractionDigits: 0,
});

const formatTime = (time: string) => {
  const [hourText, minuteText = "00"] = time.split(":");
  const hour = Number(hourText);
  if (!Number.isFinite(hour)) return time;
  const displayHour = hour % 12 || 12;
  const period = hour >= 12 ? "pm" : "am";
  return `${displayHour}:${minuteText}${period}`;
};

function wrapText(text: string, font: PDFFont, size: number, maxWidth: number) {
  const lines: string[] = [];
  for (const paragraph of text.split("\n")) {
    const words = paragraph.split(/\s+/).filter(Boolean);
    let line = "";
    for (const word of words) {
      const nextLine = line ? `${line} ${word}` : word;
      if (line && font.widthOfTextAtSize(nextLine, size) > maxWidth) {
        lines.push(line);
        line = word;
      } else {
        line = nextLine;
      }
    }
    lines.push(line);
  }
  return lines.length ? lines : [""];
}

function drawText(
  page: PDFPage,
  text: string,
  x: number,
  top: number,
  width: number,
  font: PDFFont,
  size: number,
  color = rgb(0.13, 0.16, 0.18),
) {
  const lines = wrapText(text, font, size, width);
  const lineHeight = size + 2;
  lines.forEach((line, index) => {
    page.drawText(line, {
      x,
      y: PAGE_HEIGHT - top - size - index * lineHeight,
      size,
      font,
      color,
    });
  });
  return lines.length * lineHeight;
}

function drawCheckbox(page: PDFPage, x: number, top: number, checked = false) {
  const size = 8;
  const y = PAGE_HEIGHT - top - size;
  page.drawRectangle({
    x,
    y,
    width: size,
    height: size,
    borderColor: rgb(0.43, 0.48, 0.5),
    borderWidth: 0.7,
  });
  if (checked) {
    page.drawLine({
      start: { x: x + 1.5, y: y + 4 },
      end: { x: x + 3.4, y: y + 1.8 },
      thickness: 1.2,
      color: rgb(0.12, 0.35, 0.29),
    });
    page.drawLine({
      start: { x: x + 3.4, y: y + 1.8 },
      end: { x: x + 6.8, y: y + 6.5 },
      thickness: 1.2,
      color: rgb(0.12, 0.35, 0.29),
    });
  }
}

function uniqueSummary(values: string[]) {
  const unique = [...new Set(values.filter(Boolean))];
  return unique.length === 1 ? unique[0] : unique.length ? "Multiple" : "—";
}

function getAmountBreakdownLines(row: OwingSpreadsheetRow) {
  const amountsBySubject = row.enrolments.reduce((amounts, owing) => {
    amounts.set(
      owing.subject_name,
      (amounts.get(owing.subject_name) ?? 0) + owing.amount_before_discount,
    );
    return amounts;
  }, new Map<string, number>());
  return [
    ...[...amountsBySubject].map(
      ([subject, amount]) => `${subject} = ${currency.format(amount)}`,
    ),
    row.discount_amount > 0
      ? `Total - ${currency.format(row.discount_amount)} discount = ${currency.format(row.amount_outstanding)}`
      : `Total = ${currency.format(row.amount_outstanding)}`,
  ];
}

function rowHeight(row: OwingSpreadsheetRow, regularFont: PDFFont) {
  const studentLines = wrapText(
    `${row.student_name}\n${row.student_mobile}`,
    regularFont,
    8,
    columns[5].width - 10,
  );
  const parentText = row.parents.length
    ? row.parents.map((parent) => `${parent.name}: ${parent.phone}`).join("\n")
    : "—";
  const parentLines = wrapText(parentText, regularFont, 7.5, columns[6].width - 10);
  const classText = row.class_summaries.join("\n\n");
  const classLines = wrapText(classText, regularFont, 7.5, columns[8].width - 10);
  const amountLines = getAmountBreakdownLines(row).flatMap((line) =>
    wrapText(line, regularFont, 7, columns[9].width - 10),
  );
  const contentHeight = Math.max(
    studentLines.length * 10,
    parentLines.length * 9.5,
    classLines.length * 10,
    amountLines.length * 9,
    10,
  );
  return Math.max(31, contentHeight + 11);
}

function addPage(
  pdf: PDFDocument,
  title: string,
  rows: OwingSpreadsheetRow[],
  firstRowNumber: number,
  pageNumber: number,
  regularFont: PDFFont,
  boldFont: PDFFont,
) {
  const page = pdf.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
  page.drawText(title, {
    x: MARGIN,
    y: PAGE_HEIGHT - 33,
    size: 16,
    font: boldFont,
    color: rgb(0.1, 0.13, 0.15),
  });
  const enrolments = rows.flatMap((row) => row.enrolments);
  const subtitle = `Term: ${uniqueSummary(rows.map((row) => row.term_label))}    Grade: ${uniqueSummary(enrolments.map((row) => String(row.grade)))}    Subject: ${uniqueSummary(enrolments.map((row) => row.subject_name))}    Class Start Time: ${uniqueSummary(enrolments.map((row) => formatTime(row.start_time)))}`;
  drawText(page, subtitle, MARGIN, 43, TABLE_WIDTH, regularFont, 8, rgb(0.36, 0.4, 0.42));
  page.drawText(new Date().toLocaleDateString("en-AU"), {
    x: PAGE_WIDTH - MARGIN - 66,
    y: PAGE_HEIGHT - 33,
    size: 8,
    font: regularFont,
    color: rgb(0.42, 0.45, 0.46),
  });

  let top = 61;
  const headerHeight = 21;
  page.drawRectangle({
    x: MARGIN,
    y: PAGE_HEIGHT - top - headerHeight,
    width: TABLE_WIDTH,
    height: headerHeight,
    color: rgb(0.34, 0.38, 0.39),
  });
  let x = MARGIN;
  for (const column of columns) {
    page.drawText(column.label, {
      x: x + 5,
      y: PAGE_HEIGHT - top - 14,
      size: 8,
      font: boldFont,
      color: rgb(1, 1, 1),
    });
    x += column.width;
  }
  top += headerHeight;

  rows.forEach((row, rowIndex) => {
    const parentText = row.parents.length
      ? row.parents.map((parent) => `${parent.name}: ${parent.phone}`).join("\n")
      : "—";
    const classText = row.class_summaries.join("\n\n");
    const amountText = getAmountBreakdownLines(row).join("\n");
    const height = rowHeight(row, regularFont);
    const bottom = PAGE_HEIGHT - top - height;

    page.drawRectangle({
      x: MARGIN,
      y: bottom,
      width: TABLE_WIDTH,
      height,
      color: rowIndex % 2 === 0 ? rgb(1, 1, 1) : rgb(0.96, 0.97, 0.96),
      borderColor: rgb(0.78, 0.8, 0.79),
      borderWidth: 0.55,
    });
    let cellX = MARGIN;
    const centerTop = top + (height - 8) / 2;
    drawText(page, String(firstRowNumber + rowIndex), cellX + 5, centerTop, columns[0].width - 8, regularFont, 7.5);
    cellX += columns[0].width;
    drawCheckbox(page, cellX + 12, centerTop, row.sent);
    cellX += columns[1].width;
    drawCheckbox(page, cellX + 12, centerTop);
    cellX += columns[2].width;
    drawCheckbox(page, cellX + 12, centerTop);
    cellX += columns[3].width;
    drawCheckbox(page, cellX + 12, centerTop);
    cellX += columns[4].width;
    drawText(page, `${row.student_name}\n${row.student_mobile}`, cellX + 5, top + 6, columns[5].width - 10, regularFont, 8);
    cellX += columns[5].width;
    drawText(page, parentText, cellX + 5, top + 6, columns[6].width - 10, regularFont, 7.5);
    cellX += columns[6].width;
    drawText(page, row.term_label, cellX + 5, centerTop, columns[7].width - 10, regularFont, 7.5);
    cellX += columns[7].width;
    drawText(page, classText, cellX + 5, top + 6, columns[8].width - 10, regularFont, 7.5);
    cellX += columns[8].width;
    drawText(page, amountText, cellX + 5, top + 6, columns[9].width - 10, regularFont, 7);
    top += height;
  });

  page.drawText(`Page ${pageNumber}`, {
    x: PAGE_WIDTH - MARGIN - 34,
    y: 15,
    size: 7,
    font: regularFont,
    color: rgb(0.45, 0.48, 0.49),
  });
}

export async function createOwingSpreadsheetPdf(rows: OwingSpreadsheetRow[]) {
  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  const [regularResponse, boldResponse] = await Promise.all([
    fetch("/fonts/segoe-ui-regular.woff"),
    fetch("/fonts/segoe-ui-semibold.woff"),
  ]);
  if (!regularResponse.ok || !boldResponse.ok) {
    throw new Error("Could not load fonts for the owing spreadsheet.");
  }
  const [regularBytes, boldBytes] = await Promise.all([
    regularResponse.arrayBuffer(),
    boldResponse.arrayBuffer(),
  ]);
  const regularFont = await pdf.embedFont(regularBytes, { subset: true });
  const boldFont = await pdf.embedFont(boldBytes, { subset: true });

  const pageRows: OwingSpreadsheetRow[][] = [];
  let currentPage: OwingSpreadsheetRow[] = [];
  let estimatedHeight = 82;
  for (const row of rows) {
    const height = rowHeight(row, regularFont);
    if (currentPage.length && estimatedHeight + height > PAGE_HEIGHT - 28) {
      pageRows.push(currentPage);
      currentPage = [];
      estimatedHeight = 82;
    }
    currentPage.push(row);
    estimatedHeight += height;
  }
  if (currentPage.length || !pageRows.length) pageRows.push(currentPage);

  let firstRowNumber = 1;
  for (const [index, pageRowsForPage] of pageRows.entries()) {
    addPage(
      pdf,
      "Owing Register",
      pageRowsForPage,
      firstRowNumber,
      index + 1,
      regularFont,
      boldFont,
    );
    firstRowNumber += pageRowsForPage.length;
  }
  return pdf.save();
}
