import { describe, expect, it } from "vitest";
import { CONTRACTS_PACKAGE } from "./index.js";

describe("contracts package", () => {
  it("is the GEO CORE contract package", () => {
    expect(CONTRACTS_PACKAGE).toBe("@visiox/contracts");
  });
});
