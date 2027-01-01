import assert from "node:assert/strict";
import test from "node:test";
import { getFilteredOwingCents, getOwingPaymentCount } from "./payment-summary.ts";

const row = (id, overrides = {}) => ({
  enrolment_id: id, amount_outstanding: 100, student_name: `Student ${id}`,
  student_mobile: "", parents: [], term_label: "Term 4 2026", subject_name: "Biology",
  grade: 12, location: "parramatta", day_of_week: "Monday", ...overrides,
});
const rows = [row("a"), row("b", { amount_outstanding: 50.25, location: "online" })];

test("counts filtered payment records linked to outstanding enrolments", () => {
  assert.equal(getOwingPaymentCount(rows, [
    { enrolment_id: "a" }, { enrolment_id: "a" }, { enrolment_id: "paid" },
  ]), 2);
  assert.equal(getOwingPaymentCount(rows, []), 0);
});

test("totals outstanding enrolments once, including those without payments", () => {
  assert.equal(getFilteredOwingCents([...rows, rows[0]], [], "", new Set()), 15025);
});

test("dimension filters include unpaid enrolments and respect selections", () => {
  assert.equal(getFilteredOwingCents(rows, [{ id: "location", value: ["parramatta"] }], "", new Set()), 10000);
  assert.equal(getFilteredOwingCents(rows, [{ id: "term_label", value: ["Term 1 2027"] }], "", new Set()), 0);
});

test("payment type and status filters use matching enrolments without duplicating instalments", () => {
  assert.equal(getFilteredOwingCents(rows, [{ id: "payment_type", value: ["cash"] }], "", new Set(["b"])), 5025);
  assert.equal(getFilteredOwingCents(rows, [{ id: "status", value: ["partial"] }], "", new Set()), 0);
});

test("search matches unpaid students and matching payment receipts", () => {
  assert.equal(getFilteredOwingCents(rows, [], "student a", new Set()), 10000);
  assert.equal(getFilteredOwingCents(rows, [], "receipt123", new Set(["b"])), 5025);
});
