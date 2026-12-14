const TITLES: Record<number, string> = {
  400: "Bad Request",
  404: "Not Found",
  501: "Not Implemented",
  502: "Bad Gateway",
};

export class HttpError extends Error {
  readonly statusCode: number;
  readonly error: string;

  constructor(statusCode: number, message: string) {
    super(message);
    this.statusCode = statusCode;
    this.error = TITLES[statusCode] ?? "Error";
  }
}

export const ROUTE_NOT_IMPLEMENTED =
  "Routing is not available in GEO CORE v1. Self-hosted Valhalla is planned and is not provisioned in this development build.";
