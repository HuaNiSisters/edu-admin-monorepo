import assert from "node:assert/strict";
import test from "node:test";
import { dateKeyInSydney, isScienceOrBiology, runGradeRollover } from "./gradeRolloverService.js";

test("cron dates are interpreted in Sydney time", () => {
  assert.equal(dateKeyInSydney(new Date("2027-01-10T13:00:00.000Z")), "2027-01-11");
});

test("Science and Biology are assigned to the Term 4 rollover group", () => {
  assert.equal(isScienceOrBiology("Science"), true);
  assert.equal(isScienceOrBiology("Biology Extension"), true);
  assert.equal(isScienceOrBiology("Mathematics"), false);
});

test("rollover dry runs reject invalid calendar dates before accessing the database", async () => {
  await assert.rejects(
    runGradeRollover({ dateKey: "2027-02-30", dryRun: true }),
    /Date must use YYYY-MM-DD format/,
  );
});

test("dates before activation cannot trigger historical rollovers", async () => {
  const result = await runGradeRollover({ dateKey: "2026-12-31", dryRun: true });
  assert.deepEqual(result.events, []);
  assert.equal(result.activationDate, "2027-01-11");
});
