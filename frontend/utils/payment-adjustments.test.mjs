import assert from "node:assert/strict";
import test from "node:test";
import {
  CASH_DISCOUNT_CENTS,
  getCashDiscountLabel,
  isCreditEligible,
} from "./payment-adjustments.ts";

const offering = (subject_name, location) => ({ subject_name, location });
const biology = offering("Biology", "parramatta");
const science = offering("Science", "parramatta");

test("credits are disabled for Parramatta and Canley Heights Biology", () => {
  assert.equal(isCreditEligible(biology), false);
  assert.equal(isCreditEligible(offering("English", "parramatta")), false);
  assert.equal(isCreditEligible(offering(" biology ", "cabramatta_and_canley_vale")), false);
  assert.equal(isCreditEligible(offering("English", "cabramatta_and_canley_vale")), true);
  assert.equal(isCreditEligible(offering("Biology", "online")), true);
});

test("cash discount labels reflect the qualifying Parramatta subjects", () => {
  assert.equal(CASH_DISCOUNT_CENTS, 2000);
  assert.equal(getCashDiscountLabel([biology, science]), "Cash discount for Parramatta Biology and Parramatta Science");
  assert.equal(getCashDiscountLabel([biology]), "Cash discount for Parramatta Biology");
  assert.equal(getCashDiscountLabel([science, science]), "Cash discount for Parramatta Science");
  assert.equal(getCashDiscountLabel([offering("Biology", "cabramatta_and_canley_vale")]), null);
});
