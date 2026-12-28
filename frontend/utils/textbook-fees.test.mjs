import assert from "node:assert/strict";
import test from "node:test";
import { BIOLOGY_TEXTBOOK_FEE_CENTS, getTextbookFeeEnrolmentId } from "./textbook-fees.ts";

const biology = { id: "b", grade: 12, subjectName: "Biology", location: "parramatta" };
const canley = { ...biology, id: "a", location: "cabramatta_and_canley_vale" };

test("Y12 Biology at either campus has the annual fee throughout Term 4", () => {
  assert.equal(BIOLOGY_TEXTBOOK_FEE_CENTS, 5500);
  assert.equal(getTextbookFeeEnrolmentId(4, [biology]), "b");
  assert.equal(getTextbookFeeEnrolmentId(4, [canley]), "a");
  for (const term of [1, 2, 3, 5]) assert.equal(getTextbookFeeEnrolmentId(term, [biology]), undefined);
});

test("the annual fee is assigned once when a student attends both campuses", () => {
  assert.equal(getTextbookFeeEnrolmentId(4, [biology, canley]), "a");
  assert.equal(getTextbookFeeEnrolmentId(4, [canley, biology]), "a");
});

test("other grades, subjects and online classes do not qualify", () => {
  assert.equal(getTextbookFeeEnrolmentId(4, [
    { ...biology, grade: 11 }, { ...biology, subjectName: "Science" }, { ...biology, location: "online" },
  ]), undefined);
});
