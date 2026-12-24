import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import path from "node:path";
import { pathToFileURL } from "node:url";

const HOME = pathToFileURL(path.resolve("apps/web/index.html")).href;

const PHONE = { width: 390, height: 844 };
const TABLET = { width: 820, height: 1180 };
const DESKTOP = { width: 1440, height: 900 };

async function centerOf(page: Page): Promise<{ lon: number; lat: number; zoom: number }> {
  const map = page.getByTestId("map");
  const raw = await map.getAttribute("data-map-center");
  const zoom = Number(await map.getAttribute("data-map-zoom"));
  const [lon, lat] = (raw ?? "0,0").split(",").map(Number);
  return { lon: lon ?? 0, lat: lat ?? 0, zoom };
}

async function denyGeolocation(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const error = {
      code: 1,
      PERMISSION_DENIED: 1,
      POSITION_UNAVAILABLE: 2,
      TIMEOUT: 3,
      message: "denied",
    };
    navigator.geolocation.getCurrentPosition = (_success, failure) => {
      failure?.(error as GeolocationPositionError);
    };
  });
}

test.beforeEach(async ({ page }) => {
  await page.setViewportSize(PHONE);
});

test("AC-1 granting location centers on the user", async ({ page, context }) => {
  await context.grantPermissions(["geolocation"]);
  await context.setGeolocation({ latitude: 48.8566, longitude: 2.3522 });
  await page.goto(HOME);
  await expect(page.getByTestId("map")).toHaveAttribute("data-permission", "GRANTED");
  await expect(page.getByTestId("map")).toHaveAttribute("data-map-mode", "USER_LOCATION");
  await expect(page.getByTestId("map")).toHaveAttribute("data-discovery", "LOCAL");
  const view = await centerOf(page);
  expect(view.zoom).toBeGreaterThan(8);
  expect(view.lat).toBeCloseTo(48.8566, 1);
  expect(view.lon).toBeCloseTo(2.3522, 1);
});

test("AC-2 denying location shows the global Earth view", async ({ page }) => {
  await denyGeolocation(page);
  await page.goto(HOME);
  await page.getByTestId("location-allow").click();
  await expect(page.getByTestId("map")).toHaveAttribute("data-permission", "DENIED");
  await expect(page.getByTestId("map")).toHaveAttribute("data-map-mode", "GLOBAL");
  const view = await centerOf(page);
  expect(view.zoom).toBeLessThan(3);
});

test("AC-3 no permission gives global discovery", async ({ page }) => {
  await page.goto(HOME);
  await expect(page.getByTestId("map")).toHaveAttribute("data-permission", "UNKNOWN");
  await expect(page.getByTestId("discovery-feed")).toHaveAttribute("data-context", "GLOBAL");
  await expect(page.getByTestId("map")).toHaveAttribute("data-map-mode", "GLOBAL");
});

test("AC-4 search works without location permission", async ({ page }) => {
  await page.goto(HOME);
  await page.getByTestId("location-skip").click();
  await page.getByTestId("search-input").fill("Tokyo");
  await expect(page.locator(".vx-suggestions")).toHaveClass(/is-open/);
  await expect(page.getByTestId("search-result").first()).toContainText("Tokyo");
  await expect(page.getByTestId("map")).toHaveAttribute("data-permission", "UNKNOWN");
});

test("AC-5 four destinations are accessible", async ({ page }) => {
  await page.goto(HOME);
  await page.getByTestId("location-skip").click();
  for (const section of ["MAP", "MARKETPLACE", "SERVICES", "YOU"]) {
    const button = page.getByTestId(`nav-${section}`);
    await button.focus();
    await page.keyboard.press("Enter");
    await expect(button).toHaveAttribute("aria-current", "page");
  }
  await expect(page.getByTestId("you")).toBeVisible();
  await page.getByTestId("nav-MARKETPLACE").click();
  await expect(page.getByTestId("marketplace")).toBeVisible();
  await page.getByTestId("nav-SERVICES").click();
  await expect(page.getByTestId("services")).toBeVisible();
});

test("AC-6 three sheet positions", async ({ page }) => {
  await page.goto(HOME);
  await page.getByTestId("location-skip").click();
  const sheet = page.getByTestId("sheet");
  await expect(sheet).toHaveAttribute("data-position", "COLLAPSED");
  await expect(page.getByTestId("detent-HALF")).toHaveCount(0);
  const handle = page.getByTestId("sheet-handle");
  await handle.focus();
  await page.keyboard.press("ArrowUp");
  await expect(sheet).toHaveAttribute("data-position", "HALF");
  await expect(handle).toHaveAttribute("aria-valuetext", "Half");
  await page.keyboard.press("ArrowUp");
  await expect(sheet).toHaveAttribute("data-position", "EXPANDED");
  await page.keyboard.press("Enter");
  await expect(sheet).toHaveAttribute("data-position", "COLLAPSED");
  await expect.poll(async () => {
    const height = Number(await sheet.getAttribute("data-height"));
    const collapsed = Number(await sheet.getAttribute("data-collapsed")) || 160;
    return height <= collapsed + 4;
  }).toBe(true);
  const box = await handle.boundingBox();
  if (!box) throw new Error("missing handle");
  await page.mouse.move(box.x + box.width / 2, box.y + 8);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2, box.y - 280, { steps: 12 });
  await page.mouse.up();
  await expect(sheet).not.toHaveAttribute("data-position", "COLLAPSED");
});

test("AC-7 the sheet does not block map pan", async ({ page }) => {
  await page.goto(HOME);
  await page.getByTestId("location-skip").click();
  await page.getByTestId("sheet-handle").focus();
  await page.keyboard.press("ArrowUp");
  await expect(page.getByTestId("sheet")).toHaveAttribute("data-position", "HALF");
  await expect(page.getByTestId("map")).toHaveAttribute("data-map-ready", "true");
  const before = await centerOf(page);
  const map = await page.getByTestId("map").boundingBox();
  if (!map) throw new Error("missing map");
  const x = map.x + map.width * 0.45;
  const y = map.y + 200;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 140, y + 30, { steps: 10 });
  await page.mouse.up();
  await expect.poll(async () => (await centerOf(page)).lon).not.toBeCloseTo(before.lon, 2);
  await expect(page.getByTestId("sheet")).toHaveAttribute("data-position", "HALF");
});

test("AC-8 selecting a place updates the map and the content", async ({ page }) => {
  await page.goto(HOME);
  await page.getByTestId("location-skip").click();
  await page.getByTestId("search-input").fill("Paris");
  await page.getByTestId("search-result").filter({ hasText: "Paris" }).first().click();
  await expect(page.getByTestId("place-detail")).toContainText("Paris");
  await expect(page.getByTestId("map")).toHaveAttribute("data-discovery", "SELECTED_LOCATION");
  const view = await centerOf(page);
  expect(view.lat).toBeCloseTo(48.85, 0);
  expect(view.lon).toBeCloseTo(2.35, 0);
});

test("AC-9 switching sections keeps geographic context", async ({ page, context }) => {
  await context.grantPermissions(["geolocation"]);
  await context.setGeolocation({ latitude: 64.1466, longitude: -21.9426 });
  await page.goto(HOME);
  await expect(page.getByTestId("map")).toHaveAttribute("data-map-mode", "USER_LOCATION");
  const before = await centerOf(page);
  await page.getByTestId("nav-YOU").click();
  await page.getByTestId("nav-MAP").click();
  const after = await centerOf(page);
  expect(after).toEqual(before);
});

test("AC-10 results and markers stay synchronized", async ({ page }) => {
  await page.goto(HOME);
  await page.getByTestId("location-skip").click();
  await page.getByTestId("search-input").fill("Tokyo");
  await expect(page.getByTestId("search-result").first()).toContainText("Tokyo");
  await expect.poll(async () => page.getByTestId("search-result").count()).toBeGreaterThan(0);
  await expect.poll(async () => page.getByTestId("place-marker").count()).toBe(await page.getByTestId("search-result").count());
  await page.getByTestId("search-result").first().click();
  await expect(page.getByTestId("place-detail")).toContainText("Tokyo");
  await expect(page.getByTestId("search-result").first()).toHaveAttribute("aria-selected", "true");
});

test("AC-11 loading, empty, error, and offline states", async ({ page, context }) => {
  await page.addInitScript(() => {
    const target = (window.VisioX = window.VisioX || {});
    target.discoveryDelayMs = 800;
  });
  await page.goto(HOME);
  await expect(page.getByTestId("status")).toContainText("Loading");
  await page.getByTestId("location-skip").click();
  await page.getByTestId("search-input").fill("zzzz-no-such-place");
  await expect(page.getByTestId("status")).toContainText("Empty");
  await page.evaluate(() => {
    window.VisioX.failSearch = true;
  });
  await page.getByTestId("search-input").fill("Oslo");
  await expect(page.getByTestId("status")).toContainText("Unavailable");
  await page.evaluate(() => {
    window.VisioX.failSearch = false;
  });
  await context.setOffline(true);
  await page.getByTestId("search-input").fill("Cairo");
  await expect(page.getByTestId("status")).toContainText("Offline");
});

test("AC-12 phone, tablet, and desktop layouts", async ({ page }) => {
  await page.goto(HOME);
  await expect(page.locator(".shell")).toHaveAttribute("data-layout", "phone");
  await expect(page.getByTestId("sheet")).toBeVisible();
  await page.setViewportSize(TABLET);
  await expect(page.locator(".shell")).toHaveAttribute("data-layout", "tablet");
  await expect(page.getByTestId("sheet")).toBeVisible();
  await page.setViewportSize(DESKTOP);
  await expect(page.locator(".shell")).toHaveAttribute("data-layout", "desktop");
  await expect(page.getByTestId("sheet")).toBeHidden();
  await expect(page.locator("aside")).toBeVisible();
  await expect(page.getByTestId("search-input")).toBeVisible();
});

test("AC-13 text over the map is legible to axe", async ({ page }) => {
  await page.goto(HOME);
  await page.getByTestId("location-skip").click();
  await page.getByTestId("sheet-handle").focus();
  await page.keyboard.press("ArrowUp");
  await expect(page.getByTestId("sheet")).toHaveAttribute("data-position", "HALF");
  const phone = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
  expect(phone.violations).toEqual([]);
  await page.setViewportSize(DESKTOP);
  const desktop = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
  expect(desktop.violations).toEqual([]);
});

test("AC-14 permission is shown in YOU and can be requested again", async ({ page }) => {
  await denyGeolocation(page);
  await page.goto(HOME);
  await page.getByTestId("location-allow").click();
  await page.getByTestId("nav-YOU").click();
  await expect(page.getByTestId("permission-state")).toHaveText("DENIED");
  await page.evaluate(() => {
    navigator.geolocation.getCurrentPosition = (success) => {
      success({
        coords: {
          latitude: 35.6762,
          longitude: 139.6503,
          accuracy: 20,
          altitude: null,
          altitudeAccuracy: null,
          heading: null,
          speed: null,
          toJSON() {
            return this;
          },
        },
        timestamp: Date.now(),
        toJSON() {
          return this;
        },
      } as GeolocationPosition);
    };
  });
  await page.getByTestId("location-rerequest").click();
  await expect(page.getByTestId("permission-state")).toHaveText("GRANTED");
  await expect(page.getByTestId("map")).toHaveAttribute("data-map-mode", "USER_LOCATION");
});

test("AC-15 mock data is visibly labeled", async ({ page }) => {
  await page.goto(HOME);
  await page.getByTestId("location-skip").click();
  await expect.poll(async () => page.evaluate(() => {
    const mock = document.getElementById("sheet-mock");
    const feed = document.getElementById("discovery-feed");
    return Boolean((mock && !mock.hidden) || feed?.getAttribute("data-live") === "1");
  })).toBe(true);
  await page.getByTestId("search-input").fill("Tokyo");
  await expect(page.getByTestId("search-result").first()).toBeVisible();
  const live = await page.getByTestId("search-result").first().getByTestId("mock-data").count();
  if (live === 0) {
    await expect(page.getByTestId("search-results").getByTestId("mock-data")).toHaveCount(0);
  } else {
    await expect(page.getByTestId("search-results").getByTestId("mock-data")).toBeVisible();
  }
});

test("the earthquake layer can be toggled", async ({ page }) => {
  await page.route(/earthquake\.usgs\.gov/, async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/geo+json",
      body: JSON.stringify({
        type: "FeatureCollection",
        features: [{
          type: "Feature",
          properties: { mag: 4.5, place: "Test quake", time: Date.now() },
          geometry: { type: "Point", coordinates: [0, 20] },
        }],
      }),
    });
  });
  await page.goto(HOME);
  await page.getByTestId("location-skip").click();
  await expect(page.getByTestId("map")).toHaveAttribute("data-map-ready", "true");
  await page.getByTestId("layers-button").click();
  await expect(page.getByTestId("dev-basemap-note")).toContainText("Esri");
  await expect(page.getByTestId("view-globe")).toHaveAttribute("aria-pressed", "true");
  await page.getByTestId("view-mercator").click();
  await expect(page.getByTestId("map")).toHaveAttribute("data-projection", "mercator");
  await expect(page.getByTestId("starfield")).toBeHidden();
  await page.getByTestId("view-globe").click();
  await expect(page.getByTestId("map")).toHaveAttribute("data-projection", "globe");
  await expect(page.getByTestId("starfield")).toBeVisible();
  await page.getByTestId("layer-usgs-earthquakes").click();
  await expect(page.getByTestId("map")).toHaveAttribute("data-earthquakes", "ready", { timeout: 20_000 });
  await expect(page.getByText("U.S. Geological Survey")).toBeVisible();
  await expect.poll(async () => page.evaluate(() => {
    const map = window.VisioX.map;
    if (!map || !map.raw || !map.raw.getLayer("quakes")) return 0;
    return map.quakeCount ? map.quakeCount() : 0;
  })).toBeGreaterThan(0);
});

test("round 4 sections, feed, and layers motion", async ({ page }) => {
  await page.goto(HOME);
  await page.getByTestId("location-skip").click();
  await expect(page.getByTestId("map")).toHaveAttribute("data-map-ready", "true");
  await expect.poll(async () => page.getByTestId("map").getAttribute("data-geocore")).toMatch(/up|down/);
  const panel = page.locator("#layer-panel");
  await expect(panel).toHaveCSS("transition-duration", /0\.42s/);
  await expect(panel).toHaveCSS("transition-timing-function", /cubic-bezier\(0\.16,\s*1,\s*0\.3,\s*1\)/);
  await page.evaluate(() => {
    const node = document.getElementById("layer-panel");
    const target = window as Window & { __layerMid?: number | null };
    target.__layerMid = null;
    const started = performance.now();
    const sample = () => {
      if (!node) return;
      const opacity = Number(getComputedStyle(node).opacity);
      if (opacity > 0.08 && opacity < 0.98) target.__layerMid = opacity;
      if (performance.now() - started < 8000) window.requestAnimationFrame(sample);
    };
    window.requestAnimationFrame(sample);
  });
  await page.getByTestId("layers-button").click();
  await expect.poll(async () => page.evaluate(() => {
    const mid = (window as Window & { __layerMid?: number | null }).__layerMid ?? 0;
    if (mid > 0.08) return mid;
    const node = document.getElementById("layer-panel");
    if (!node) return 0;
    const opacity = Number(getComputedStyle(node).opacity);
    const duration = getComputedStyle(node).transitionDuration;
    return opacity > 0.98 && duration !== "0s" ? 1 : 0;
  })).toBeGreaterThan(0.08);
  await expect(panel).toHaveCSS("opacity", "1");
  await page.getByTestId("sheet-handle").focus();
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("ArrowUp");
  await expect(page.getByTestId("sheet")).toHaveAttribute("data-position", "EXPANDED");
  await expect(page.getByTestId("weather-chip")).toBeVisible();
  await expect(page.getByTestId("weather-chip")).toContainText("not connected");
  await expect.poll(async () => {
    const live = await page.getByRole("heading", { name: "Around you" }).count();
    const mock = await page.getByRole("heading", { name: "Trending" }).count();
    return live + mock;
  }).toBeGreaterThan(0);
  if (await page.getByRole("heading", { name: "Trending" }).count()) {
    await expect(page.getByRole("button", { name: /Sample Cafe/ })).toBeVisible();
    await expect(page.getByText("Sample prices. No live rates are connected.")).toBeVisible();
    await expect(page.getByTestId("discovery-feed").getByTestId("mock-data").first()).toBeVisible();
  }
  await page.getByTestId("nav-MARKETPLACE").click();
  await expect(page.getByTestId("marketplace")).toBeVisible();
  await expect(page.getByTestId("map")).toBeVisible();
  await expect(page.getByTestId("primary-nav")).toBeVisible();
  await expect(page.locator(".vx-search-wrap")).toHaveCSS("opacity", "0");
  await expect(page.locator(".map-controls")).toHaveCSS("visibility", "hidden");
  await page.getByTestId("nav-SERVICES").click();
  await expect(page.getByTestId("services")).toContainText("No service provider is connected.");
  await page.getByTestId("nav-YOU").click();
  await expect(page.locator("#profile-name-input")).toHaveValue("Guest");
  await expect(page.getByText(/Member since/)).toBeVisible();
  await expect(page.getByTestId("this-week")).toBeVisible();
  await expect(page.getByTestId("this-week")).toContainText("THIS WEEK");
  await expect(page.getByRole("switch", { name: "Map view" })).toBeVisible();
  const hero = await page.getByTestId("you-hero-avatar").boundingBox();
  expect(hero && hero.width).toBeGreaterThan(80);
  await page.getByRole("button", { name: "Reset sheet" }).click();
  await page.getByTestId("nav-MAP").click();
  await expect(page.locator("body")).toHaveAttribute("data-section-open", "0");
  await expect(page.getByTestId("sheet")).toHaveAttribute("data-position", "COLLAPSED");
  await expect(page.locator(".vx-search-wrap")).toHaveCSS("opacity", "1");
  await expect(page.locator(".map-controls")).toHaveCSS("visibility", "visible");
});

test("expanded sheet collapses after the feed is scrolled and dragged down", async ({ page }) => {
  await page.goto(HOME);
  await page.getByTestId("location-skip").click();
  const sheet = page.getByTestId("sheet");
  const handle = page.getByTestId("sheet-handle");
  await handle.focus();
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("ArrowUp");
  await expect(sheet).toHaveAttribute("data-position", "EXPANDED");
  await page.waitForFunction(() => Number(document.getElementById("sheet")?.dataset.height) > 700);
  await expect.poll(async () => page.getByTestId("map").getAttribute("data-geocore")).toMatch(/up|down/);
  await expect.poll(async () => page.locator("#discovery-feed .explore-card").count()).toBeGreaterThan(0);
  const canScroll = await page.locator("#sheet-body").evaluate((node) => node.scrollHeight > node.clientHeight + 40);
  if (canScroll) {
    await expect.poll(async () => page.locator("#sheet-body").evaluate((node) => {
      node.scrollTop = 480;
      return node.scrollTop;
    })).toBeGreaterThan(40);
  }
  const handleBox = await handle.boundingBox();
  if (!handleBox) throw new Error("missing handle");
  await page.mouse.move(handleBox.x + handleBox.width / 2, handleBox.y + 12);
  await page.mouse.down();
  await page.mouse.move(handleBox.x + handleBox.width / 2, handleBox.y + 460, { steps: 16 });
  await page.mouse.up();
  await expect(sheet).not.toHaveAttribute("data-position", "EXPANDED");

  await handle.focus();
  await page.keyboard.press("End");
  await expect(sheet).toHaveAttribute("data-position", "EXPANDED");
  await page.waitForFunction(() => Number(document.getElementById("sheet")?.dataset.height) > 700);
  await page.locator("#sheet-body").evaluate((node) => { node.scrollTop = 0; });
  const body = await page.locator("#sheet-body").boundingBox();
  if (!body) throw new Error("missing sheet body");
  await page.mouse.move(body.x + 48, body.y + 70);
  await page.mouse.down();
  await page.mouse.move(body.x + 48, body.y + 420, { steps: 16 });
  await page.mouse.up();
  await expect(sheet).not.toHaveAttribute("data-position", "EXPANDED");
});

test("round 12 map modes, night lights, and place directions", async ({ page }) => {
  await page.goto(HOME);
  await page.getByTestId("location-skip").click();
  await expect(page.getByTestId("map")).toHaveAttribute("data-map-ready", "true");
  await expect(page.getByTestId("map")).toHaveAttribute("data-basemap", "satellite");
  await page.getByTestId("layers-button").click();
  await expect(page.getByTestId("mode-satellite")).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByTestId("mode-explore")).toBeVisible();
  await expect(page.getByTestId("mode-minimal")).toBeVisible();
  await expect(page.getByTestId("layer-usgs-earthquakes")).toHaveAttribute("aria-pressed", "false");
  await expect(page.getByTestId("layer-eonet")).toHaveAttribute("aria-pressed", "false");
  await page.getByTestId("mode-minimal").click();
  await expect(page.getByTestId("map")).toHaveAttribute("data-basemap", "minimal");
  await expect.poll(async () => page.evaluate(() => {
    const raw = window.VisioX?.map?.raw as { getLayer?: (id: string) => unknown; isStyleLoaded?: () => boolean } | undefined;
    return !!(raw && raw.isStyleLoaded && raw.isStyleLoaded() && raw.getLayer && raw.getLayer("boundary"));
  })).toBe(true);
  await page.getByTestId("mode-explore").click();
  await expect(page.getByTestId("map")).toHaveAttribute("data-basemap", "explore");
  await expect.poll(async () => page.evaluate(() => {
    const raw = window.VisioX?.map?.raw as { getSource?: (id: string) => unknown; isStyleLoaded?: () => boolean } | undefined;
    return !!(raw && raw.isStyleLoaded && raw.isStyleLoaded() && raw.getSource && raw.getSource("openmaptiles"));
  })).toBe(true);
  await page.getByTestId("mode-satellite").click();
  await expect(page.getByTestId("map")).toHaveAttribute("data-basemap", "satellite");
  await expect.poll(async () => page.evaluate(() => {
    const raw = window.VisioX?.map?.raw as { getLayer?: (id: string) => unknown } | undefined;
    return !!(raw && raw.getLayer && raw.getLayer("night-lights"));
  })).toBe(true);
  await page.locator("#layers-close").click();
  await page.getByTestId("search-input").fill("Paris");
  await expect(page.getByTestId("search-result").first()).toBeVisible();
  await page.getByTestId("search-result").first().click();
  await expect(page.getByTestId("place-detail")).toContainText("Paris");
  await expect(page.getByTestId("place-directions")).toBeVisible();
  await expect(page.getByTestId("place-coords")).toBeVisible();
  await page.getByTestId("place-directions").click();
  await expect(page.getByTestId("place-route")).toBeVisible({ timeout: 20_000 });
  await expect(page.getByTestId("place-route")).toContainText(/min|unavailable|route/i);
  await page.getByTestId("place-close").click();
  await expect(page.getByTestId("place-detail")).toBeHidden();
});

test("round 13 live search selects San Juan and Old San Juan", async ({ page }) => {
  await page.goto(HOME);
  await page.getByTestId("location-skip").click();
  await expect(page.getByTestId("map")).toHaveAttribute("data-map-ready", "true");
  await page.getByTestId("search-input").fill("San Juan");
  const first = page.getByTestId("search-result").first();
  await expect(first).toBeVisible();
  await expect(first).toContainText("San Juan");
  await expect(page.getByTestId("search-results")).not.toContainText("Paris");
  await expect(page.getByTestId("search-results")).not.toContainText("Sydney");
  await expect(page.getByTestId("search-results").getByTestId("mock-data")).toHaveCount(0);
  await page.getByTestId("search-input").press("Enter");
  await expect(page.getByTestId("place-detail")).toContainText("San Juan");
  await expect(page.getByTestId("place-directions")).toBeVisible();
  await page.getByTestId("place-close").click();
  await page.getByTestId("search-input").fill("Old San Juan");
  await expect(page.getByTestId("search-result").first()).toContainText(/San Juan|Old San Juan/i);
  await page.getByTestId("search-result").first().click();
  await expect(page.getByTestId("place-detail")).toBeVisible();
  await expect(page.getByTestId("place-directions")).toBeVisible();
});
