import assert from "node:assert/strict";
import test from "node:test";
import Fastify from "fastify";
import gradeRolloverRoutes from "./gradeRollover.js";

test("grade rollover endpoint is disabled until its secret is configured", async () => {
  const previousSecret = process.env.CRON_SECRET;
  delete process.env.CRON_SECRET;
  const app = Fastify();
  await app.register(gradeRolloverRoutes);
  const response = await app.inject({ method: "GET", url: "/grade-rollover" });
  assert.equal(response.statusCode, 503);
  await app.close();
  if (previousSecret !== undefined) process.env.CRON_SECRET = previousSecret;
});

test("grade rollover endpoint rejects requests without the cron bearer secret", async () => {
  const previousSecret = process.env.CRON_SECRET;
  process.env.CRON_SECRET = "unit-test-secret";
  const app = Fastify();
  await app.register(gradeRolloverRoutes);
  const response = await app.inject({ method: "GET", url: "/grade-rollover" });
  assert.equal(response.statusCode, 401);
  await app.close();
  if (previousSecret === undefined) delete process.env.CRON_SECRET;
  else process.env.CRON_SECRET = previousSecret;
});

test("manual dates are accepted only for dry runs", async () => {
  const previousSecret = process.env.CRON_SECRET;
  process.env.CRON_SECRET = "unit-test-secret";
  const app = Fastify();
  await app.register(gradeRolloverRoutes);
  const response = await app.inject({
    method: "GET",
    url: "/grade-rollover?date=2027-01-11",
    headers: { authorization: "Bearer unit-test-secret" },
  });
  assert.equal(response.statusCode, 400);
  await app.close();
  if (previousSecret === undefined) delete process.env.CRON_SECRET;
  else process.env.CRON_SECRET = previousSecret;
});
