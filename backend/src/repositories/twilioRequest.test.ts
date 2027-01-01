import assert from "node:assert/strict";
import test from "node:test";
import { twilioRequest } from "./twilioRequest.js";

test("returns successful Twilio responses", async () => {
  assert.equal(await twilioRequest(async () => "ok"), "ok");
});

test("removes credentials from authentication errors", async () => {
  const secret = "sensitive-token";
  await assert.rejects(
    twilioRequest(async () => {
      throw { response: { status: 401 }, config: { auth: { password: secret } } };
    }),
    (error: unknown) => {
      assert.ok(error instanceof Error);
      assert.equal((error as Error & { statusCode: number }).statusCode, 503);
      assert.ok(!JSON.stringify(error).includes(secret));
      assert.equal(error.cause, undefined);
      return true;
    },
  );
});

test("sanitizes other provider errors", async () => {
  await assert.rejects(
    twilioRequest(async () => { throw Object.assign(new Error("secret"), { status: 500 }); }),
    { message: "Twilio request failed.", statusCode: 502 },
  );
});

test("explains unsupported Twilio test credentials", async () => {
  await assert.rejects(
    twilioRequest(async () => {
      throw { response: { status: 403, data: { code: 20008 } } };
    }),
    { message: "Twilio test credentials cannot access this resource. Configure live credentials for SMS templates.", statusCode: 503 },
  );
});
