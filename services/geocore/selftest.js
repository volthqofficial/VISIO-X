/**
 * Calls every GEO CORE adapter and prints a table. No secret values.
 * Exit code is always 0 so a missing key or a down provider does not fail CI.
 */
import { listProviders, runProvider, sampleCount } from "./server.js";

const lat = process.env.GEOCORE_TEST_LAT || "18.4655";
const lon = process.env.GEOCORE_TEST_LON || "-66.1057";

function cell(value, width) {
  const text = String(value);
  return text.length >= width ? text.slice(0, width) : text + " ".repeat(width - text.length);
}

const providers = listProviders();
const header = `${cell("provider", 20)} ${cell("status", 14)} ${cell("http", 6)} ${cell("ms", 8)} samples`;
console.log(header);
console.log("-".repeat(header.length));

for (const provider of providers) {
  const started = Date.now();
  let payload;
  try {
    payload = await runProvider(provider.name, { lat, lon });
  } catch {
    payload = { ok: false, status: 0, error: "request_failed", data: { items: [] } };
  }
  const ms = Date.now() - started;
  let status = "error";
  if (payload && payload.error === "missing_key") status = "missing_key";
  else if (payload && payload.ok) status = "ok";
  const http = payload && payload.status ? payload.status : 0;
  const samples = sampleCount(payload);
  console.log(`${cell(provider.name, 20)} ${cell(status, 14)} ${cell(http, 6)} ${cell(ms, 8)} ${samples}`);
}

process.exit(0);
