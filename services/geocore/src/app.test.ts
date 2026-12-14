import { afterEach, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { buildApp } from "./app.js";

describe("GET /v1/health", () => {
  let app: FastifyInstance;

  afterEach(async () => {
    await app.close();
  });

  it("reports the gateway is up", async () => {
    app = buildApp();
    const response = await app.inject({ method: "GET", url: "/v1/health" });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ status: "ok", service: "geocore" });
  });
});
