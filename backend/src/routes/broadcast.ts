import type {
  FastifyInstance,
  FastifyPluginOptions,
  FastifyRequest,
} from "fastify";
import {
  getSmsSendMode,
  getOwingSmsSendsAsync,
  getStudentSmsSendsAsync,
  createSMSTemplateAsync,
  getSMSTemplateByIdAsync,
  getSMSTemplatesAsync,
  sendSMSTemplateAsync,
  updateSMSTemplateAsync,
} from "../service/smsService.js";
import type { GetSMSTemplateResponse } from "../interfaces/ISmsWrapper.js";

async function routes(
  fastify: FastifyInstance,
  _options: FastifyPluginOptions,
) {
  const app = fastify;

  app.get("/sms-send-mode", async () => getSmsSendMode());

  app.get("/owing-sms-sends", async () => getOwingSmsSendsAsync());

  app.get(
    "/student-sms-sends",
    { schema: { querystring: { type: "object", required: ["termId"], properties: { termId: { type: "string", format: "uuid" } } } } },
    async (request: FastifyRequest<{ Querystring: { termId: string } }>) =>
      getStudentSmsSendsAsync(request.query.termId),
  );

  app.get("/template/sms", async () => getSMSTemplatesAsync());

  app.post(
    "/template/sms",
    {
      schema: {
        body: {
          type: "object",
          required: ["name", "content", "category"],
          additionalProperties: false,
          properties: {
            name: { type: "string", minLength: 1 },
            content: { type: "string", minLength: 1 },
            category: { type: "string", enum: ["owing", "general"] },
          },
        },
      },
    },
    async (
      request: FastifyRequest<{
        Body: {
          name: string;
          content: string;
          category: "owing" | "general";
        };
      }>,
      reply,
    ) => {
      const template = await createSMSTemplateAsync(request.body);
      return reply.code(201).send(template);
    },
  );

  app.get(
    "/template/sms/:templateId",
    // // For OpenAPI
    // {
    //   schema: {
    //     params: {
    //       type: "object",
    //       properties: {
    //         templateId: { type: "string" },
    //       },
    //     },
    //   },
    // },
    async (
      request: FastifyRequest<{
        Params: { templateId: string };
        Reply: GetSMSTemplateResponse;
      }>,
    ) => {
      const { templateId } = request.params;
      const getTemplateResponse = await getSMSTemplateByIdAsync(templateId);
      return getTemplateResponse;
    },
  );

  app.put(
    "/template/sms/:templateId",
    // // For OpenAPI
    {
      schema: {
        params: {
          type: "object",
          properties: {
            templateId: { type: "string" },
          },
        },
        body: {
          type: "object",
          required: ["name", "content", "category"],
          additionalProperties: false,
          properties: {
            name: { type: "string", minLength: 1 },
            content: { type: "string", minLength: 1 },
            category: { type: "string", enum: ["owing", "general"] },
          },
        },
      },
    },
    async (
      request: FastifyRequest<{
        Params: {
          templateId: string;
        };
        Body: {
          name: string;
          content: string;
          category: "owing" | "general";
        };
      }>,
    ) => {
      const { templateId } = request.params;
      const { name, content, category } = request.body;
      const result = await updateSMSTemplateAsync(templateId, name, content, category);
      return result;
    },
  );

  app.post(
    "/send-sms",
    {
      schema: {
        body: {
          type: "object",
          required: ["templateId", "toPhoneNumber"],
          properties: {
            templateId: { type: "string", format: "uuid" },
            toPhoneNumber: { type: "string", minLength: 1 },
            templateVariables: { type: "object", additionalProperties: { type: "string" } },
            owing: {
              type: "object", required: ["enrolmentId", "termId"], additionalProperties: false,
              properties: {
                enrolmentId: { type: "string", format: "uuid" },
                termId: { type: "string", format: "uuid" },
              },
            },
            student: {
              type: "object", required: ["studentId", "termId"], additionalProperties: false,
              properties: {
                studentId: { type: "string", format: "uuid" },
                termId: { type: "string", format: "uuid" },
              },
            },
          },
        },
      },
    },
    async (
      request: FastifyRequest<{
        Body: {
          templateId: string;
          toPhoneNumber: string;
          templateVariables?: Record<string, string>;
          owing?: { enrolmentId: string; termId: string };
          student?: { studentId: string; termId: string };
        };
      }>,
    ) => {
      const { templateId, toPhoneNumber, templateVariables, owing, student } = request.body;
      await sendSMSTemplateAsync(templateId, toPhoneNumber, templateVariables, owing, student);
      return { message: getSmsSendMode().mock ? "Mock send saved; no SMS sent" : "SMS sent successfully" };
    },
  );
}

export default routes;
