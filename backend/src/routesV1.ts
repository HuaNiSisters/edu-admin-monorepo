import type {
  FastifyInstance,
  FastifyPluginOptions,
} from "fastify";
import swaggerUi from "@fastify/swagger-ui";
import userRoutes from "./routes/user.js";
import broadcastRoutes from "./routes/broadcast.js";
import gradeRolloverRoutes from "./routes/gradeRollover.js";

export default async function (
  fastify: FastifyInstance,
  opts: FastifyPluginOptions,
) {
  await fastify.register(swaggerUi, {
    routePrefix: "/docs", // Serve the Swagger UI at this path
    uiConfig: {
      docExpansion: "full",
      deepLinking: false,
    },
  });

  fastify.register(userRoutes, { prefix: "/user" });
  fastify.register(broadcastRoutes, { prefix: "/broadcast" });
  fastify.register(gradeRolloverRoutes, { prefix: "/automation" });
};
