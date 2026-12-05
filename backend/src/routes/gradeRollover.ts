import type { FastifyInstance, FastifyPluginOptions, FastifyRequest } from "fastify";
import { runGradeRollover } from "../service/gradeRolloverService.js";

type Query = { dryRun?: string; date?: string };

export default async function gradeRolloverRoutes(
  fastify: FastifyInstance,
  _options: FastifyPluginOptions,
) {
  fastify.get(
    "/grade-rollover",
    async (request: FastifyRequest<{ Querystring: Query }>, reply) => {
      const secret = process.env.CRON_SECRET;
      if (!secret) {
        return reply.code(503).send({ error: "Cron endpoint is not configured" });
      }
      if (request.headers.authorization !== `Bearer ${secret}`) {
        return reply.code(401).send({ error: "Unauthorized" });
      }

      const dryRun = request.query.dryRun === "true";
      if (request.query.date && !dryRun) {
        return reply.code(400).send({ error: "A test date can only be used with dryRun=true" });
      }

      try {
        const result = await runGradeRollover({
          ...(request.query.date ? { dateKey: request.query.date } : {}),
          dryRun,
        });
        return reply.send(result);
      } catch (error) {
        request.log.error({ err: error }, "Grade rollover failed");
        return reply.code(500).send({ error: "Grade rollover failed" });
      }
    },
  );
}
