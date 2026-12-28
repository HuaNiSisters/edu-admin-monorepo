import { PDFDocument, rgb } from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";
import type { PDFFont, PDFPage } from "pdf-lib";
import type { StudentOwingRow } from "@/app/students/owings/_components/owings-columns";
import type { SMSTemplateSummary } from "@/lib/api/types/sms";
import { formatPhoneNumber } from "@/utils/phone-utils";

const currency = new Intl.NumberFormat("en-AU", {
  style: "currency", currency: "AUD", minimumFractionDigits: 0, maximumFractionDigits: 2,
});

function amountLines(row: StudentOwingRow): string {
  const { breakdown } = row;
  const money = (cents: number) => currency.format(cents / 100);
  const subjects = new Set(breakdown.classes.map(({ subject_name }) => {
    const name = subject_name.trim().toLowerCase();
    return name === "mathematics" ? "maths" : name;
  }));
  if (subjects.size <= 1 && !breakdown.credit_cents && !breakdown.textbook_fee_cents) return money(breakdown.balance_cents);
  return [
    ...breakdown.classes.map((item) => `Y${item.grade} ${item.subject_name}: ${money(item.fee_cents)}${item.textbook_fee_cents ? ` (incl. ${money(item.textbook_fee_cents)} textbook)` : ""}`),
    ...(breakdown.discount_cents ? [`Discount: -${money(breakdown.discount_cents)}`] : []),
    ...(breakdown.credit_cents ? [`Lesson credits: -${money(breakdown.credit_cents)}`] : []),
    ...(breakdown.paid_cents ? [`Paid: -${money(breakdown.paid_cents)}`] : []),
    `Total: ${money(breakdown.balance_cents)}`,
  ].join("\n");
}

function wrapText(text: string, font: PDFFont, size: number, width: number): string[] {
  const lines: string[] = [];
  for (const paragraph of text.split("\n")) {
    let line = "";
    for (const word of paragraph.split(/\s+/)) {
      const candidate = line ? `${line} ${word}` : word;
      if (font.widthOfTextAtSize(candidate, size) <= width) {
        line = candidate;
        continue;
      }
      if (line) lines.push(line);
      line = "";
      for (const character of word) {
        if (line && font.widthOfTextAtSize(line + character, size) > width) {
          lines.push(line);
          line = "";
        }
        line += character;
      }
    }
    lines.push(line);
  }
  return lines;
}

/** Download every filtered row, including rows on subsequent table pages. */
export async function downloadOwingReport(rows: StudentOwingRow[], templates: SMSTemplateSummary[]) {
  const fontResponse = await fetch("/fonts/segoe-ui-regular.woff");
  if (!fontResponse.ok) throw new Error("Could not load the PDF font.");
  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  const font = await pdf.embedFont(await fontResponse.arrayBuffer(), { subset: true });
  const pageWidth = 842;
  const pageHeight = 595;
  const margin = 28;
  const widths = [105, 130, 130, 65, 240, 116];
  const headings = ["Sent", "Student", "Parents", "Term", "Class", "Amount"];
  const fontSize = 9;
  const lineHeight = 12;
  const padding = 5;
  let page: PDFPage;
  let top = 0;

  const drawCell = (x: number, y: number, width: number, height: number, lines: string[], fill = false) => {
    page.drawRectangle({ x, y: pageHeight - y - height, width, height,
      borderWidth: 0.5, borderColor: rgb(0.72, 0.75, 0.78),
      ...(fill ? { color: rgb(0.9, 0.93, 0.95) } : {}),
    });
    lines.forEach((line, index) => page.drawText(line, {
      x: x + padding, y: pageHeight - y - padding - fontSize - index * lineHeight,
      size: fontSize, font, color: rgb(0.1, 0.13, 0.16),
    }));
  };
  const addPage = () => {
    page = pdf.addPage([pageWidth, pageHeight]);
    page.drawText("Student owings", { x: margin, y: pageHeight - 32, size: 17, font });
    page.drawText(`Filtered rows: ${rows.length}  |  Page ${pdf.getPageCount()}`, {
      x: margin, y: pageHeight - 48, size: 9, font,
    });
    top = 60;
    let x = margin;
    headings.forEach((heading, index) => {
      const width = widths[index]!;
      drawCell(x, top, width, 22, [heading], true);
      x += width;
    });
    top += 22;
  };
  addPage();
  for (const row of rows) {
    const sent = templates.map((template) => {
      const isSent = row.sent_templates.includes(template.id);
      const lastSent = row.last_sent_at_by_template[template.id];
      const date = lastSent && isSent
        ? new Intl.DateTimeFormat("en-AU", {
            dateStyle: "short", timeStyle: "short", timeZone: "Australia/Sydney",
          }).format(new Date(lastSent))
        : "";
      return `${template.name}: ${isSent ? "Sent" : "Not sent"}${date ? `\n${date}` : ""}`;
    }).join("\n");
    const values = [
      sent || "—",
      [row.student_name, formatPhoneNumber(row.student_mobile)].filter(Boolean).join("\n"),
      row.parents.map((parent) => [parent.name, formatPhoneNumber(parent.phone)].filter(Boolean).join("\n")).join("\n\n") || "—",
      row.term_label,
      row.class_summaries.join("\n\n"),
      amountLines(row),
    ];
    const cells = values.map((value, index) => wrapText(value, font, fontSize, widths[index]! - padding * 2));
    const lineCount = Math.max(...cells.map((lines) => lines.length));
    let offset = 0;
    while (offset < lineCount) {
      const availableLines = Math.floor((pageHeight - margin - top - padding * 2) / lineHeight);
      if (availableLines < 1) { addPage(); continue; }
      const count = Math.min(lineCount - offset, availableLines);
      const height = count * lineHeight + padding * 2;
      let x = margin;
      cells.forEach((lines, index) => {
        const width = widths[index]!;
        drawCell(x, top, width, height, lines.slice(offset, offset + count));
        x += width;
      });
      top += height;
      offset += count;
    }
  }
  const bytes = await pdf.save();
  const blob = new Blob([Uint8Array.from(bytes).buffer], { type: "application/pdf" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "Student-Owings.pdf";
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
