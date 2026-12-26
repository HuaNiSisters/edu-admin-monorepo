import assert from "node:assert/strict";
import test from "node:test";
import { getTermFeeInCents, getTermWeeks } from "./term-fees.ts";

test("Term 5 charges eight weeks of the standard ten-week fee", () => {
  assert.equal(getTermWeeks(5), 8);
  assert.equal(getTermFeeInCents(350, 5), 28000);
  assert.equal(getTermFeeInCents(550, 5), 44000);
  assert.equal(getTermFeeInCents(123.47, 5), 9878);
});

test("Terms 1 to 4 retain the full ten-week fee", () => {
  for (const term of [1, 2, 3, 4]) {
    assert.equal(getTermWeeks(term), 10);
    assert.equal(getTermFeeInCents(350.25, term), 35025);
  }
});
