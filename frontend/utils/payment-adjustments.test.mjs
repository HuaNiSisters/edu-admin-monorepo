import assert from "node:assert/strict";
import test from "node:test";
import {
  CASH_DISCOUNT_CENTS,
  getCashDiscountEnrolments,
  getCashDiscountSubject,
  getCashDiscountSubjectLabel,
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

test("cash discounts have separate subject identifiers and labels", () => {
  assert.equal(CASH_DISCOUNT_CENTS, 2000);
  assert.equal(getCashDiscountSubject(biology), "biology");
  assert.equal(getCashDiscountSubject(science), "science");
  assert.equal(getCashDiscountSubject(offering("Biology", "cabramatta_and_canley_vale")), null);
  assert.equal(getCashDiscountSubjectLabel("biology"), "Cash discount for Parramatta Biology");
  assert.equal(getCashDiscountSubjectLabel("science"), "Cash discount for Parramatta Science");
});

test("separate enrolments in the same subject each receive a discount option", () => {
  const enrolments = [biology, biology, science, offering("English", "parramatta")]
    .map((subject, index) => ({ id: index, ClassTime: { SubjectOffering: subject } }));
  assert.deepEqual(getCashDiscountEnrolments(enrolments).map((item) => item.id), [0, 1, 2]);
});
