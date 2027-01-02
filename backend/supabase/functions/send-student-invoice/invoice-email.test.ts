import { strict as assert } from "node:assert";
import { test } from "node:test";
import { buildInvoiceEmailSummary, type InvoiceEnrolment } from "./invoice-email-summary.ts";
import { isInvoiceEmailSummary, renderInvoiceEmail } from "./invoice-email-template.ts";

const term = { name: 5, year: 2026, start_date: "2026-10-19", end_date: "2026-12-13" };
const enrolments: InvoiceEnrolment[] = [{
  enrolment_id: "enrolment", class_id: "class", status: "active",
  ClassTime: {
    day_of_week: "Monday", start_time: "16:00", end_time: "17:00",
    SubjectOffering: { subject_name: "Chemistry", grade: 12, location: "parramatta", price_per_term: 500 },
  },
}];

test("term invoices include active enrolments even without a payment", () => {
  const summary = buildInvoiceEmailSummary(term, [], enrolments, true);
  assert.equal(isInvoiceEmailSummary(summary), true);
  assert.equal(summary.invoiceLines[0]?.gross, 40000);
  assert.equal(summary.paidCents, 0);
  assert.match(renderInvoiceEmail("A & B", term, summary), /A &amp; B/);
  assert.doesNotMatch(renderInvoiceEmail("A & B", term, summary), /Amount Paid/);
});

test("receipts show payment and balance without payment instructions", () => {
  const summary = buildInvoiceEmailSummary(term, [{
    enrolment_id: "enrolment", amount_paid: 250, credit_count: 0, cash_discount_cents: 0,
  }], enrolments);
  const html = renderInvoiceEmail("Student", term, summary, "receipt");
  assert.match(html, /Thanks for paying/);
  assert.match(html, /Balance Remaining/);
  assert.match(html, /Amount Paid/);
  assert.match(html, /\$ 150\.00/);
  assert.doesNotMatch(html, /BSB:/);
  assert.doesNotMatch(html, /Save \$20 per Parramatta subject/);
});

test("cash discount note is limited to invoices containing Parramatta subjects", () => {
  const parramatta = buildInvoiceEmailSummary(term, [], enrolments, true);
  assert.match(renderInvoiceEmail("Student", term, parramatta), /Save \$20 per Parramatta subject/);
  const other = structuredClone(enrolments);
  other[0]!.ClassTime.SubjectOffering.location = "online";
  const online = buildInvoiceEmailSummary(term, [], other, true);
  assert.doesNotMatch(renderInvoiceEmail("Student", term, online), /Save \$20 per Parramatta subject/);
});
