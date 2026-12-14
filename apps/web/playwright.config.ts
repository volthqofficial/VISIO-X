import { defineConfig, devices } from "@playwright/test";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../..", import.meta.url));

export default defineConfig({
  testDir: "./e2e",
  timeout: 60_000,
  expect: { timeout: 20_000 },
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  use: {
    ...devices["Desktop Chrome"],
    baseURL: "http://127.0.0.1:5173",
    viewport: { width: 390, height: 844 },
    trace: "on-first-retry",
    launchOptions: {
      args: ["--use-gl=angle", "--use-angle=swiftshader", "--ignore-gpu-blocklist"],
    },
  },
  webServer: [
    {
      command: "pnpm --filter @visiox/geocore start",
      url: "http://127.0.0.1:8787/v1/health",
      reuseExistingServer: !process.env.CI,
      cwd: root,
      timeout: 30_000,
    },
    {
      command: "pnpm --filter @visiox/web dev",
      url: "http://127.0.0.1:5173",
      reuseExistingServer: !process.env.CI,
      cwd: root,
      timeout: 30_000,
    },
  ],
});
