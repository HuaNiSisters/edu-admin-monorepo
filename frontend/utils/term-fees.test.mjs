import assert from "node:assert/strict";
import test from "node:test";
import { getCreditValueInCents, getTermFeeInCents, getTermWeeks } from "./term-fees.ts";

test("Term 5 charges eight weeks of the standard ten-week fee", () => {
  assert.equal(getTermWeeks(5), 8);
  assert.equal(getTermFeeInCents(350, 5), 28000);
  assert.equal(getTermFeeInCents(550, 5), 44000);
  assert.equal(getTermFeeInCents(123.47, 5), 9878);
});

test("each lesson credit deducts one week of the term fee", () => {
  assert.equal(getCreditValueInCents(350, 1, 2), 7000);
  assert.equal(getCreditValueInCents(350, 5, 2), 7000);
  assert.equal(getCreditValueInCents(550, 5, 1), 5500);
  assert.equal(getCreditValueInCents(123.47, 5, 2), 2470);
  assert.equal(getCreditValueInCents(350, 5, 0), 0);
  assert.equal(getCreditValueInCents(350, 5, 20), 28000);
});

test("Terms 1 to 4 retain the full ten-week fee", () => {
  for (const term of [1, 2, 3, 4]) {
    assert.equal(getTermWeeks(term), 10);
    assert.equal(getTermFeeInCents(350.25, term), 35025);
  }
});
