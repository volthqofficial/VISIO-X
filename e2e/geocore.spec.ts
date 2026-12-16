import { expect, test } from "@playwright/test";
import path from "node:path";
import { pathToFileURL } from "node:url";

const HOME = pathToFileURL(path.resolve("apps/web/index.html")).href;
const GATEWAY = "http://localhost:8787";

test("a stubbed gateway feeds the map and the discovery row", async ({ page }) => {
  await page.addInitScript(() => {
    window.localStorage.setItem("visiox-geocore-url", "http://localhost:8787");
  });
  await page.route(`${GATEWAY}/**`, async (route) => {
    const target = route.request().url();
    if (target.includes("/health")) {
      await route.fulfill({ json: { ok: true, service: "geocore" } });
      return;
    }
    if (target.includes("/p/usgs-earthquakes")) {
      await route.fulfill({
        json: {
          provider: "usgs-earthquakes",
          ok: true,
          is_mock: false,
          fetched_at: "2026-12-16T00:00:00.000Z",
          attribution: "U.S. Geological Survey",
          data: {
            type: "FeatureCollection",
            features: [{
              type: "Feature",
              geometry: { type: "Point", coordinates: [-66.1, 18.46] },
              properties: { mag: 4.2, title: "Stub Quake" },
            }],
          },
        },
      });
      return;
    }
    if (target.includes("/p/eonet")) {
      await route.fulfill({
        json: {
          provider: "eonet",
          ok: true,
          is_mock: false,
          attribution: "NASA EONET",
          data: {
            type: "FeatureCollection",
            features: [{
              type: "Feature",
              geometry: { type: "Point", coordinates: [-66.1, 18.5] },
              properties: { title: "Stub Storm" },
            }],
            items: [{ title: "Stub Storm" }],
          },
        },
      });
      return;
    }
    await route.fulfill({
      json: { ok: false, is_mock: false, data: { features: [], items: [] } },
    });
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(HOME);
  await page.getByTestId("location-skip").click();
  await expect(page.getByTestId("map")).toHaveAttribute("data-map-ready", "true");
  await expect(page.getByTestId("map")).toHaveAttribute("data-geocore", "up");
  await expect.poll(async () => page.locator(".explore-card__name", { hasText: "Stub Storm" }).count()).toBeGreaterThan(0);
  await page.getByTestId("layers-button").click();
  await page.getByTestId("layer-usgs-earthquakes").click();
  await expect.poll(async () => page.evaluate(() => {
    const raw = window.VisioX?.map?.raw;
    if (!raw || !raw.getLayer("quakes")) return 0;
    return raw.querySourceFeatures("quakes").length;
  })).toBeGreaterThan(0);
  await page.getByTestId("sheet-handle").focus();
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("ArrowUp");
  await expect(page.getByText("Stub Storm").first()).toBeVisible();
});

test("an unreachable gateway keeps the mock feed and the not-connected line", async ({ page }) => {
  await page.route(`${GATEWAY}/**`, (route) => route.abort("connectionrefused"));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(HOME);
  await page.getByTestId("location-skip").click();
  await expect(page.getByTestId("map")).toHaveAttribute("data-geocore", "down");
  await expect(page.getByTestId("weather-chip")).toContainText("not connected");
  await page.getByTestId("sheet-handle").focus();
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("ArrowUp");
  await expect(page.getByTestId("discovery-feed").getByTestId("mock-data").first()).toBeVisible();
});
