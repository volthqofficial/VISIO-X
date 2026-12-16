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
}

test("bearing stays continuous after a rotate and does not snap to north", async ({ page }) => {
  await openHome(page);
  await expect(page.getByTestId("map")).toHaveAttribute("data-projection", "globe");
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
    await new Promise<void>((resolve) => { window.setTimeout(resolve, 800); });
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
  expect(result.uniq.length, JSON.stringify(result)).toBeGreaterThan(4);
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
    window.setTimeout(() => window.clearInterval(timer), 1000);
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
