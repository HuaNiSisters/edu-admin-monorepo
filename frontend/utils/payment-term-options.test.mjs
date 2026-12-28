import assert from "node:assert/strict";
import test from "node:test";
import {
  getPaymentEnrolmentOptions,
  getPaymentTerms,
  canEnrolForPayment,
} from "./payment-term-options.ts";
import { toEnrolmentDateValue } from "./enrolment-dates.ts";

const past = { term_id: "past", start_date: "2025-02-01T00:00:00+11:00", end_date: "2025-06-01" };
const current = { term_id: "current", start_date: "2026-02-01", end_date: "2026-12-31" };
const future = { term_id: "future", start_date: "2027-02-01T00:00:00Z", end_date: "2027-06-01" };
const unvisited = { term_id: "unvisited", start_date: "2024-02-01", end_date: "2024-06-01" };
const today = "2026-12-27";
const oldClass = { term_id: "past", class_id: "old" };
const currentClass = { term_id: "current", class_id: "current-class" };
const futureClass = { term_id: "future", class_id: "current-class" };

test("payment terms include all enrolled terms and future terms", () => {
  assert.deepEqual(
    getPaymentTerms([unvisited, future, current, past], current, [oldClass, currentClass], today)
      .map((term) => term.term_id),
    ["past", "current", "future"],
  );
  assert.equal(canEnrolForPayment(past, today), false);
  assert.equal(canEnrolForPayment({ ...current, end_date: today }, today), true);
});

test("past terms show only their actual enrolments", () => {
  assert.deepEqual(getPaymentEnrolmentOptions([currentClass], [oldClass, currentClass], past, today), [oldClass]);
  assert.deepEqual(getPaymentEnrolmentOptions([currentClass], [currentClass], unvisited, today), []);
});

test("future terms reuse existing enrolments and offer source classes without duplicates", () => {
  assert.deepEqual(getPaymentEnrolmentOptions([currentClass], [futureClass], future, today), [futureClass]);
  assert.deepEqual(getPaymentEnrolmentOptions([currentClass], [], future, today), [currentClass]);
  assert.deepEqual(
    getPaymentEnrolmentOptions([currentClass], [futureClass, { term_id: "future", class_id: "other" }], future, today)
      .map((item) => item.class_id),
    ["current-class", "other"],
  );
});

test("enrolment dates accept date-only values and database timestamps", () => {
  const date = toEnrolmentDateValue("2027-02-01");
  assert.equal(toEnrolmentDateValue("2027-02-01T00:00:00+11:00"), date);
  assert.equal(new Date(date).getHours(), 12);
  assert.throws(() => toEnrolmentDateValue("2027-02-30"), /valid class start date/);
  assert.throws(() => toEnrolmentDateValue("invalid"), /valid class start date/);
});
