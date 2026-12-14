import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { CONTRACTS_PACKAGE, readOpenApiDocument } from "./index.js";

const REQUIRED_SCHEMAS = [
  "Place",
  "SearchResult",
  "Provenance",
  "Layer",
  "Route",
  "DiscoveryCard",
  "User",
  "Entitlement",
];

describe("contracts package", () => {
  it("publishes the GEO CORE OpenAPI document and the required schemas", () => {
    expect(CONTRACTS_PACKAGE).toBe("@visiox/contracts");
    const document = readOpenApiDocument();
    expect(document).toContain("openapi: 3.1.0");
    for (const name of REQUIRED_SCHEMAS) {
      expect(document).toContain(`\n    ${name}:`);
    }
  });

  it("keeps generated TypeScript types aligned with the OpenAPI document", () => {
    const directory = mkdtempSync(join(tmpdir(), "visiox-schema-"));
    const output = join(directory, "schema.ts");
    const spec = fileURLToPath(new URL("../openapi/geocore.yaml", import.meta.url));
    execFileSync("pnpm", ["exec", "openapi-typescript", spec, "-o", output], {
      cwd: fileURLToPath(new URL("..", import.meta.url)),
    });
    const committed = readFileSync(new URL("./generated/schema.ts", import.meta.url), "utf8");
    expect(readFileSync(output, "utf8")).toBe(committed);
  });
});
