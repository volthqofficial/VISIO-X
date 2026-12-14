import { defineConfig, devices } from "@playwright/test";

const phone = { width: 390, height: 844 };

export default defineConfig({
  testDir: "./e2e",
  timeout: 60_000,
  expect: { timeout: 20_000 },
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  projects: [
    {
      name: "chromium",
      use: {
        ...devices["Desktop Chrome"],
        viewport: phone,
        launchOptions: {
          args: [
            "--allow-file-access-from-files",
            "--use-gl=angle",
            "--use-angle=swiftshader",
            "--ignore-gpu-blocklist",
          ],
        },
      },
    },
    {
      name: "webkit",
      use: {
        browserName: "webkit",
        viewport: phone,
      },
    },
  ],
});
