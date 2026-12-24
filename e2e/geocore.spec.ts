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
  await expect(page.locator(".explore-card", { hasText: "Stub Storm" })).not.toContainText("rating");
  await expect(page.locator("#sheet-mock")).toBeHidden();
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

test("live point layers stay off until their map view toggles", async ({ page }) => {
  await page.addInitScript(() => {
    window.localStorage.setItem("visiox-geocore-url", "http://localhost:8787");
  });
  await page.route(`${GATEWAY}/**`, async (route) => {
    const target = route.request().url();
    if (target.includes("/health")) {
      await route.fulfill({ json: { ok: true, service: "geocore" } });
      return;
    }
    if (target.includes("/p/eonet") || target.includes("/p/firms") || target.includes("/p/openaq")) {
      await route.fulfill({
        json: {
          provider: "live",
          ok: true,
          is_mock: false,
          data: {
            type: "FeatureCollection",
            features: [{
              type: "Feature",
              geometry: { type: "Point", coordinates: [0, 20] },
              properties: { title: "Stub Point" },
            }],
          },
        },
      });
      return;
    }
    await route.fulfill({ json: { ok: false, is_mock: false, data: { features: [], items: [] } } });
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(HOME);
  await page.getByTestId("location-skip").click();
  await expect(page.getByTestId("map")).toHaveAttribute("data-geocore", "up");
  await expect.poll(async () => page.evaluate(() => {
    const raw = window.VisioX?.map?.raw;
    if (!raw) return -1;
    return ["eonet", "gdacs", "firms", "openaq", "ocm", "tomtom"].filter((provider) => raw.getLayer("geocore-" + provider + "-circles")).length;
  })).toBe(0);
  await page.getByTestId("layers-button").click();
  for (const id of ["layer-usgs-earthquakes", "layer-eonet", "layer-gdacs", "layer-firms", "layer-ocm", "layer-tomtom", "layer-openaq"]) {
    await expect(page.getByTestId(id)).toHaveAttribute("aria-pressed", "false");
  }
  await page.getByTestId("layer-eonet").click();
  await page.getByTestId("layer-firms").click();
  await expect.poll(async () => page.evaluate(() => {
    const raw = window.VisioX?.map?.raw;
    return raw && raw.getLayer("geocore-eonet-circles") && raw.getLayer("geocore-firms-circles") ? 1 : 0;
  })).toBe(1);
  await page.getByTestId("layer-eonet").click();
  await expect.poll(async () => page.evaluate(() => {
    const raw = window.VisioX?.map?.raw;
    return raw && !raw.getLayer("geocore-eonet-circles") && raw.getLayer("geocore-firms-circles") ? 1 : 0;
  })).toBe(1);
});

test("an unreachable gateway keeps the mock feed and the not-connected line", async ({ page }) => {
  await page.route(`${GATEWAY}/**`, (route) => route.abort("connectionrefused"));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(HOME);
  await page.getByTestId("location-skip").click();
  await expect.poll(async () => page.getByTestId("map").getAttribute("data-geocore")).toMatch(/up|down/);
  await expect(page.getByTestId("weather-chip")).toContainText("not connected");
  await page.getByTestId("sheet-handle").focus();
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("ArrowUp");
  await expect.poll(async () => {
    const live = await page.getByRole("heading", { name: "Around you" }).count();
    const mock = await page.getByTestId("discovery-feed").getByTestId("mock-data").count();
    return live + mock;
  }).toBeGreaterThan(0);
});

test("a stubbed geonames search flies to the place", async ({ page }) => {
  await page.addInitScript(() => {
    window.localStorage.setItem("visiox-geocore-url", "http://localhost:8787");
  });
  await page.route(`${GATEWAY}/**`, async (route) => {
    const target = route.request().url();
    if (target.includes("/health")) {
      await route.fulfill({ json: { ok: true, service: "geocore" } });
      return;
    }
    if (target.includes("/p/geonames")) {
      await route.fulfill({
        json: {
          provider: "geonames",
          ok: true,
          is_mock: false,
          attribution: "GeoNames",
          data: {
            type: "FeatureCollection",
            features: [{
              type: "Feature",
              geometry: { type: "Point", coordinates: [-66.1057, 18.4655] },
              properties: { title: "San Juan", country: "Puerto Rico", category: "capital", id: 4568138 },
            }],
          },
        },
      });
      return;
    }
    await route.fulfill({ json: { ok: false, is_mock: false, data: { features: [], items: [] } } });
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(HOME);
  await page.getByTestId("location-skip").click();
  await expect(page.getByTestId("map")).toHaveAttribute("data-geocore", "up");
  await page.route(/api\.tomtom\.com\/search\/2\/search/, async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        results: [{
          type: "Geography",
          id: "sj",
          position: { lat: 18.4655, lon: -66.1057 },
          address: { freeformAddress: "San Juan, Puerto Rico", countrySubdivision: "Puerto Rico", municipality: "San Juan" },
        }],
      }),
    });
  });
  await page.getByTestId("search-input").fill("San Juan");
  const result = page.getByTestId("search-result").filter({ hasText: "San Juan" });
  await expect(result).toBeVisible();
  await expect(result.getByTestId("mock-data")).toHaveCount(0);
  await result.click();
  await expect(page.getByTestId("map")).toHaveAttribute("data-map-center", "-66.1057,18.4655");
  await expect(page.locator("#sheet-mock")).toBeHidden();
});
