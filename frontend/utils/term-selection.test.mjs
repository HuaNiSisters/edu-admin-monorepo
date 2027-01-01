import assert from "node:assert/strict";
import test from "node:test";
import { getCurrentOrNextTerm } from "./term-selection.ts";

const previous = { start_date: "2026-10-01", end_date: "2026-12-15" };
const next = { start_date: "2027-02-01", end_date: "2027-04-10" };
const later = { start_date: "2027-05-01", end_date: "2027-06-30" };

test("prefers the current term, including its final Sydney day", () => {
  assert.equal(getCurrentOrNextTerm([later, previous, next], new Date("2026-12-15T12:30:00Z")), previous);
});

test("prefills the next term during a break, including across years", () => {
  assert.equal(getCurrentOrNextTerm([later, previous, next], new Date("2026-12-27T00:00:00Z")), next);
});

test("leaves the selection empty when no current or future term exists", () => {
  assert.equal(getCurrentOrNextTerm([previous], new Date("2027-01-01T00:00:00Z")), undefined);
});
