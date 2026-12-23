import { expect, test, type Page } from "@playwright/test";
import path from "node:path";
import { pathToFileURL } from "node:url";

const HOME = pathToFileURL(path.resolve("apps/web/index.html")).href;

async function openHome(page: Page): Promise<void> {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto(HOME);
  await page.getByTestId("location-skip").click();
  await expect(page.getByTestId("map")).toHaveAttribute("data-map-ready", "true");
  await expect.poll(async () => page.getByTestId("map").getAttribute("data-geocore")).toMatch(/up|down/);
}

test("bearing stays continuous after a rotate and does not snap to north", async ({ page }) => {
  await openHome(page);
  await expect(page.getByTestId("map")).toHaveAttribute("data-projection", "globe");
  await page.waitForFunction(() => window.VisioX?.map?.raw?.loaded());
  const result = await page.evaluate(async () => {
    const map = window.VisioX?.map?.raw;
    if (!map) return { ok: false as const, reason: "no map" };
    map.jumpTo({ bearing: 42, pitch: 0 });
    const held = map.getBearing();
    map.easeTo({ bearing: 0, duration: 0, essential: true });
    const afterJump = map.getBearing();
    const samples: number[] = [];
    map.on("move", () => { samples.push(map.getBearing()); });
    map.easeTo({ bearing: 70, duration: 560, essential: true });
    await new Promise<void>((resolve) => { window.setTimeout(resolve, 1600); });
    const uniq: number[] = [];
    samples.forEach((value) => {
      const rounded = Math.round(value);
      if (uniq[uniq.length - 1] !== rounded) uniq.push(rounded);
    });
    let maxStep = 0;
    for (let i = 1; i < samples.length; i += 1) {
      const step = Math.abs(samples[i] - samples[i - 1]);
      if (step > maxStep) maxStep = step;
    }
    return {
      ok: true as const,
      held,
      afterJump,
      maxStep,
      uniq,
      finalBearing: map.getBearing(),
      star: document.getElementById("starfield")?.dataset.bearing || "",
    };
  });
  expect(result.ok, JSON.stringify(result)).toBe(true);
  if (!result.ok) return;
  expect(result.held, JSON.stringify(result)).toBeGreaterThan(30);
  expect(Math.abs(result.afterJump - result.held), JSON.stringify(result)).toBeLessThan(2);
  expect(result.maxStep, JSON.stringify(result)).toBeLessThan(24);
  expect(result.uniq.length, JSON.stringify(result)).toBeGreaterThanOrEqual(4);
  expect(result.finalBearing, JSON.stringify(result)).toBeGreaterThan(55);
  expect(Number(result.star), JSON.stringify(result)).toBeGreaterThan(55);
});

test("tab transitions change the section transform over time", async ({ page }) => {
  await openHome(page);
  await page.evaluate(() => {
    const host = document.getElementById("section-host");
    const samples: string[] = [];
    const timer = window.setInterval(() => {
      if (!host) return;
      samples.push(getComputedStyle(host).transform);
      (window as Window & { __sectionFrames?: string[] }).__sectionFrames = samples;
    }, 16);
    window.setTimeout(() => window.clearInterval(timer), 2500);
  });
  await page.getByTestId("nav-MARKETPLACE").click();
  await expect.poll(async () => page.evaluate(() => {
    const frames = (window as Window & { __sectionFrames?: string[] }).__sectionFrames || [];
    return new Set(frames).size;
  })).toBeGreaterThan(2);
  await expect(page.getByTestId("marketplace")).toBeVisible();
  await expect(page.locator("#section-host")).toHaveClass(/is-open/);
  await page.getByTestId("nav-SERVICES").click();
  await page.getByTestId("nav-YOU").click();
  await expect(page.getByTestId("you")).toBeVisible();
  await page.getByTestId("nav-MAP").click();
  await expect(page.locator("body")).toHaveAttribute("data-section-open", "0");
});

test("THIS WEEK renders a real seven-day count", async ({ page }) => {
  await openHome(page);
  await page.getByTestId("nav-YOU").click();
  const card = page.getByTestId("this-week");
  await expect(card).toBeVisible();
  await expect(card).toContainText("THIS WEEK");
  await expect(page.getByTestId("week-count")).toHaveText(/\d+ actions?/);
  await expect(page.locator(".week-day")).toHaveCount(7);
  await expect(page.locator(".week-day.is-today")).toHaveCount(1);
  await expect(page.locator(".week-bar.is-flat")).toHaveCount(6);
  const stored = await page.evaluate(() => window.localStorage.getItem("visiox-activity-v1"));
  expect(stored).toContain("days");
});

test("appearance defaults to system and a dark choice persists", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ colorScheme: "light", reducedMotion: "no-preference" });
  await page.goto(HOME);
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await expect(page.locator("html")).toHaveAttribute("data-theme-source", "system");
  await page.emulateMedia({ colorScheme: "dark" });
  await expect.poll(async () => page.locator("html").getAttribute("data-theme")).toBe("dark");
  await page.getByTestId("location-skip").click();
  await page.getByTestId("nav-YOU").click();
  await page.getByTestId("open-settings").click();
  await page.getByRole("button", { name: "Appearance", exact: true }).click();
  await expect(page.locator(".theme-toggle")).toHaveAttribute("data-active", "auto");
  await page.locator('.theme-toggle__label[data-value="dark"]').click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(page.locator("html")).toHaveAttribute("data-theme-source", "saved");
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.getByTestId("location-skip").click();
  await page.getByTestId("nav-YOU").click();
  await page.getByTestId("open-settings").click();
  await page.getByRole("button", { name: "Appearance", exact: true }).click();
  await expect(page.locator(".theme-toggle")).toHaveAttribute("data-active", "dark");
});

test("a pitched pan keeps the globe covered and does not flatten the camera", async ({ page }) => {
  await openHome(page);
  const result = await page.evaluate(async () => {
    const map = window.VisioX?.map?.raw;
    if (!map) return { ok: false as const, reason: "no map" };
    map.jumpTo({ center: [-58, -15], zoom: 1.7, bearing: 28, pitch: 0 });
    map.jumpTo({ pitch: 55 });
    const pitched = map.getPitch();
    const heldBearing = map.getBearing();
    for (let step = 0; step < 5; step += 1) map.panBy([0, 320], { duration: 0 });
    map.easeTo({ pitch: 0, duration: 0, essential: true });
    await new Promise<void>((resolve) => {
      window.requestAnimationFrame(() => window.requestAnimationFrame(() => resolve()));
    });
    const center = map.getCenter();
    const mask = map.getCanvas().style.maskImage || "";
    const radius = Number((/([0-9.]+)px,\s*transparent/.exec(mask) || [])[1] || 0);
    return {
      ok: true as const,
      pitched,
      heldBearing,
      pitch: map.getPitch(),
      zoom: map.getZoom(),
      bearing: map.getBearing(),
      lat: center.lat,
      radius,
    };
  });
  expect(result.ok, JSON.stringify(result)).toBe(true);
  if (!result.ok) return;
  expect(result.pitched, JSON.stringify(result)).toBeGreaterThan(40);
  expect(result.pitch, JSON.stringify(result)).toBeGreaterThan(30);
  expect(result.zoom, JSON.stringify(result)).toBeGreaterThan(0.45);
  expect(Math.abs(result.bearing - result.heldBearing), JSON.stringify(result)).toBeLessThan(2);
  expect(result.lat, JSON.stringify(result)).toBeLessThan(-40);
  expect(result.radius, JSON.stringify(result)).toBeGreaterThan(96);
});

test("map view opens through a fade and closes after the exit transition", async ({ page }) => {
  await openHome(page);
  const panel = page.locator("#layer-panel");
  const backdrop = page.locator("#layer-backdrop");
  await page.evaluate(() => {
    const target = window as Window & { __layerFade?: number | null; __backdropFade?: number | null };
    target.__layerFade = null;
    target.__backdropFade = null;
    const started = performance.now();
    const sample = () => {
      const card = document.getElementById("layer-panel");
      const dim = document.getElementById("layer-backdrop");
      if (card) {
        const opacity = Number(getComputedStyle(card).opacity);
        const scale = getComputedStyle(card).transform;
        if (opacity > 0.08 && opacity < 0.98) target.__layerFade = opacity;
        if (scale && scale !== "none" && opacity > 0.05 && opacity < 0.98) target.__layerFade = opacity;
      }
      if (dim) {
        const opacity = Number(getComputedStyle(dim).opacity);
        if (opacity > 0.05 && opacity < 0.95) target.__backdropFade = opacity;
      }
      if (performance.now() - started < 8000) window.requestAnimationFrame(sample);
    };
    window.requestAnimationFrame(sample);
  });
  await page.getByTestId("layers-button").click();
  await expect.poll(async () => page.evaluate(() => {
    const mid = (window as Window & { __backdropFade?: number | null }).__backdropFade ?? 0;
    if (mid > 0.05) return mid;
    const dim = document.getElementById("layer-backdrop");
    if (!dim) return 0;
    const opacity = Number(getComputedStyle(dim).opacity);
    const duration = getComputedStyle(dim).transitionDuration;
    return opacity > 0.95 && duration !== "0s" ? 1 : 0;
  })).toBeGreaterThan(0.05);
  await expect(panel).toHaveCSS("opacity", "1");
  await expect(backdrop).toHaveCSS("opacity", "1");
  await expect(panel).toBeVisible();
  await page.getByTestId("layers-button").click();
  await expect.poll(async () => page.evaluate(() => {
    const node = document.getElementById("layer-panel");
    return node ? node.classList.contains("is-leaving") || node.hidden : false;
  })).toBe(true);
  await expect(panel).toBeHidden();
  await expect(backdrop).toBeHidden();
});

test("the theme pill slides and the palette crossfades", async ({ page }) => {
  await openHome(page);
  await page.evaluate(() => window.VisioSettings?.set("appearance.theme", "light"));
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await page.getByTestId("nav-YOU").click();
  await page.getByTestId("open-settings").click();
  await page.getByRole("button", { name: "Appearance", exact: true }).click();
  await expect(page.locator(".theme-toggle")).toHaveAttribute("data-active", "light");
  const slide = await page.evaluate(async () => {
    const knob = document.querySelector(".theme-toggle__knob");
    const toggle = knob?.parentElement;
    if (!knob || !toggle) return { xs: [] as number[], view: false, fallback: false };
    const xs: number[] = [];
    const target = window as Window & { __viewTheme?: boolean; __themeClass?: boolean };
    target.__viewTheme = false;
    target.__themeClass = false;
    const doc = document as Document & { startViewTransition?: (callback: () => void) => { finished: Promise<void> } };
    const original = doc.startViewTransition?.bind(document);
    if (original) {
      doc.startViewTransition = (callback) => {
        target.__viewTheme = true;
        return original(callback);
      };
    }
    const root = document.documentElement;
    const observer = new MutationObserver(() => {
      if (root.classList.contains("vx-theme-fade")) target.__themeClass = true;
    });
    observer.observe(root, { attributes: true, attributeFilter: ["class"] });
    const readX = () => knob.getBoundingClientRect().left - toggle.getBoundingClientRect().left;
    xs.push(Math.round(readX()));
    const timer = window.setInterval(() => {
      const x = readX();
      if (!xs.length || Math.abs(xs[xs.length - 1] - x) > 0.5) xs.push(Math.round(x));
    }, 16);
    const label = document.querySelector('.theme-toggle__label[data-value="dark"]') as HTMLButtonElement | null;
    label?.click();
    await new Promise<void>((resolve) => { window.setTimeout(resolve, 2000); });
    window.clearInterval(timer);
    const endX = knob.getBoundingClientRect().left - toggle.getBoundingClientRect().left;
    if (!xs.length || Math.abs(xs[xs.length - 1] - endX) > 0.5) xs.push(Math.round(endX));
    const duration = getComputedStyle(knob).transitionDuration;
    observer.disconnect();
    return { xs, duration, view: !!target.__viewTheme, fallback: !!target.__themeClass };
  });
  const first = slide.xs[0] ?? 0;
  const last = slide.xs[slide.xs.length - 1] ?? 0;
  expect(last - first, JSON.stringify(slide)).toBeGreaterThan(40);
  expect(slide.duration, JSON.stringify(slide)).toContain("0.6s");
  await expect(page.locator(".theme-toggle")).toHaveAttribute("data-active", "dark");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  expect(slide.view || slide.fallback, JSON.stringify(slide)).toBe(true);
  await page.evaluate(() => window.VisioSettings?.set("appearance.theme", "light"));
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
});

test("manual light ignores the OS scheme and system switches the map with it", async ({ page }) => {
  await openHome(page);
  await page.emulateMedia({ colorScheme: "light" });
  await page.evaluate(() => window.VisioSettings?.set("appearance.theme", "light"));
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await page.getByTestId("layers-button").click();
  await expect(page.locator("#layer-panel")).toBeVisible();
  const lightSearch = await page.locator(".vx-search").evaluate((el) => getComputedStyle(el).backgroundColor);
  await page.emulateMedia({ colorScheme: "dark" });
  await page.waitForTimeout(400);
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await expect(page.locator("html")).toHaveAttribute("data-theme-source", "saved");
  const stillLight = await page.locator(".vx-search").evaluate((el) => getComputedStyle(el).backgroundColor);
  expect(stillLight).toBe(lightSearch);
  await expect(page.locator("html")).toHaveAttribute("style", /color-scheme:\s*light/);
  await page.evaluate(() => window.VisioSettings?.set("appearance.theme", "auto"));
  await expect.poll(async () => page.locator("html").getAttribute("data-theme")).toBe("dark");
  await expect(page.locator("html")).toHaveAttribute("data-theme-source", "system");
  await expect(page.locator("#layer-panel")).toBeVisible();
});

test("closing settings with the X returns to the profile on a transform fade", async ({ page }) => {
  await openHome(page);
  await page.getByTestId("nav-YOU").click();
  await page.getByTestId("open-settings").click();
  await expect(page.locator(".settings-view")).toBeVisible();
  await page.locator("#section-close").click();
  await expect(page.locator(".settings-view")).toHaveClass(/is-exit/);
  const motion = await page.locator(".settings-view").evaluate((el) => {
    const style = getComputedStyle(el);
    return { name: style.animationName, duration: style.animationDuration };
  });
  expect(motion.name).toContain("settings-close-sheet");
  expect(motion.duration).toContain("0.48s");
  await expect(page.getByTestId("you")).toBeVisible();
  await expect(page.getByTestId("open-settings")).toBeVisible();
  await expect(page.locator(".settings-view")).toBeHidden();
});
