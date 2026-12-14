import { readFileSync } from "node:fs";

export const CONTRACTS_PACKAGE = "@visiox/contracts" as const;

export function readOpenApiDocument(): string {
  return readFileSync(new URL("../openapi/geocore.yaml", import.meta.url), "utf8");
}

export type { components, paths } from "./generated/schema.js";
