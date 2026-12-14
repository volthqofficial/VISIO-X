import Fastify, { type FastifyInstance } from "fastify";

export function buildApp(): FastifyInstance {
  const app = Fastify({ logger: false });

  app.get("/v1/health", async () => {
    return { status: "ok", service: "geocore" };
  });

  return app;
}
