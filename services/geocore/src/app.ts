import cors from "@fastify/cors";
import Fastify, { type FastifyInstance } from "fastify";
import { HttpError, ROUTE_NOT_IMPLEMENTED } from "./httpError.js";
import { BASEMAP_LAYER_ID, EARTHQUAKE_LAYER_ID, listLayers } from "./layers.js";
import { buildMapStyle } from "./mapStyle.js";
import { MockPlaceProvider } from "./providers/mockPlaceProvider.js";
import type { PlaceProvider } from "./providers/placeProvider.js";
import { fetchEarthquakeCollection } from "./providers/usgsEarthquakes.js";
import { config } from "./config.js";
import type { DiscoveryContext, ErrorBody } from "./types.js";

const CONTEXTS = new Set<DiscoveryContext>([
  "LOCAL",
  "GLOBAL",
  "SEARCH",
  "SELECTED_LOCATION",
]);

export interface BuildOptions {
  placeProvider?: PlaceProvider;
  fetchImpl?: typeof fetch;
  now?: () => Date;
  usgsFeedUrl?: string;
}

function errorBody(status: number, error: string, message: string): ErrorBody {
  return { status, error, message };
}

function parseLimit(raw: unknown): number {
  if (raw === undefined) return 10;
  const value = Number(raw);
  if (!Number.isInteger(value) || value < 1 || value > 25) {
    throw new HttpError(400, "limit must be an integer from 1 to 25.");
  }
  return value;
}

function parseCoordinate(raw: unknown, name: string): number {
  const value = Number(raw);
  if (!Number.isFinite(value)) {
    throw new HttpError(400, `${name} must be a number.`);
  }
  return value;
}

export function buildApp(options: BuildOptions = {}): FastifyInstance {
  const app = Fastify({ logger: false });
  const placeProvider = options.placeProvider ?? new MockPlaceProvider();
  const fetchImpl = options.fetchImpl ?? fetch;
  const now = options.now ?? (() => new Date());
  const usgsFeedUrl = options.usgsFeedUrl ?? config.usgsEarthquakeFeedUrl;

  void app.register(cors, { origin: true });

  app.setErrorHandler((error, _request, reply) => {
    if (error instanceof HttpError) {
      reply.status(error.statusCode).send(errorBody(error.statusCode, error.error, error.message));
      return;
    }
    const statusCode =
      typeof error === "object" &&
      error !== null &&
      "statusCode" in error &&
      typeof error.statusCode === "number"
        ? error.statusCode
        : 500;
    const message =
      statusCode === 500
        ? "GEO CORE failed before it could finish the request."
        : error instanceof Error
          ? error.message
          : "Request failed.";
    const title = statusCode === 500 ? "Internal Server Error" : "Error";
    reply.status(statusCode).send(errorBody(statusCode, title, message));
  });

  app.get("/v1/health", async () => ({ status: "ok", service: "geocore" }));

  app.get("/v1/search", async (request) => {
    const query = request.query as { q?: unknown; limit?: unknown };
    if (typeof query.q !== "string" || query.q.trim() === "") {
      throw new HttpError(400, "Query parameter q is required.");
    }
    const limit = parseLimit(query.limit);
    return placeProvider.search(query.q, limit, now());
  });

  app.get("/v1/places/:id", async (request) => {
    const { id } = request.params as { id: string };
    const place = await placeProvider.getPlace(id, now());
    if (!place) {
      throw new HttpError(404, `No place with id ${id}.`);
    }
    return place;
  });

  app.get("/v1/discovery", async (request) => {
    const query = request.query as {
      context?: unknown;
      lat?: unknown;
      lon?: unknown;
      q?: unknown;
      place_id?: unknown;
    };
    if (typeof query.context !== "string" || !CONTEXTS.has(query.context as DiscoveryContext)) {
      throw new HttpError(
        400,
        "context must be LOCAL, GLOBAL, SEARCH, or SELECTED_LOCATION.",
      );
    }
    const context = query.context as DiscoveryContext;
    if (context === "LOCAL" && (query.lat === undefined || query.lon === undefined)) {
      throw new HttpError(400, "LOCAL discovery requires lat and lon.");
    }
    if (context === "SEARCH" && (typeof query.q !== "string" || query.q.trim() === "")) {
      throw new HttpError(400, "SEARCH discovery requires q.");
    }
    if (context === "SELECTED_LOCATION" && (typeof query.place_id !== "string" || query.place_id.trim() === "")) {
      throw new HttpError(400, "SELECTED_LOCATION discovery requires place_id.");
    }
    const lat = query.lat === undefined ? undefined : parseCoordinate(query.lat, "lat");
    const lon = query.lon === undefined ? undefined : parseCoordinate(query.lon, "lon");
    if (lat !== undefined && (lat < -90 || lat > 90)) {
      throw new HttpError(400, "lat is out of range.");
    }
    if (lon !== undefined && (lon < -180 || lon > 180)) {
      throw new HttpError(400, "lon is out of range.");
    }
    const response = await placeProvider.discovery(
      {
        context,
        lat,
        lon,
        q: typeof query.q === "string" ? query.q : undefined,
        placeId: typeof query.place_id === "string" ? query.place_id : undefined,
      },
      now(),
    );
    if (context === "SELECTED_LOCATION" && response.cards.length === 0) {
      throw new HttpError(404, `No place with id ${String(query.place_id)}.`);
    }
    return response;
  });

  app.get("/v1/map/style", async (request) => {
    const { color_scheme: scheme = "dark" } = request.query as { color_scheme?: unknown };
    if (scheme !== "light" && scheme !== "dark") {
      throw new HttpError(400, "color_scheme must be light or dark.");
    }
    return buildMapStyle(scheme, now());
  });

  app.get("/v1/layers", async () => listLayers(now()));

  app.get("/v1/layers/:id/data", async (request, reply) => {
    const { id } = request.params as { id: string };
    if (id === BASEMAP_LAYER_ID) {
      throw new HttpError(404, "The basemap is served as a MapLibre style at /v1/map/style.");
    }
    if (id !== EARTHQUAKE_LAYER_ID) {
      throw new HttpError(404, `Unknown layer ${id}.`);
    }
    try {
      return await fetchEarthquakeCollection({ fetchImpl, feedUrl: usgsFeedUrl, now: now() });
    } catch (error) {
      const message = error instanceof Error ? error.message : "USGS feed failed.";
      reply.status(502).send(errorBody(502, "Bad Gateway", message));
      return reply;
    }
  });

  app.get("/v1/routes", async (_request, reply) => {
    reply.status(501).send(errorBody(501, "Not Implemented", ROUTE_NOT_IMPLEMENTED));
    return reply;
  });

  return app;
}
