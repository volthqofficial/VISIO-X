import type { Provenance } from "./types.js";

export const MOCK_PROVENANCE = {
  provider: "visiox-mock",
  licence:
    "Synthetic development catalog. Not a geocoding provider and not for navigation.",
  attribution:
    "VISIO-X mock catalog. Not Photon, not OpenStreetMap, and not a commercial places API.",
  freshness: "static",
  coverage: "small synthetic global sample",
  is_mock: true,
} as const;

export function stamp(
  fields: Omit<Provenance, "retrieved_at">,
  now: Date,
): Provenance {
  return { ...fields, retrieved_at: now.toISOString() };
}

export function mockStamp(now: Date): Provenance {
  return stamp(MOCK_PROVENANCE, now);
}
