import { expect, test } from "@playwright/test";
import path from "node:path";
import { pathToFileURL } from "node:url";

const HOME = pathToFileURL(path.resolve("apps/web/index.html")).href;

test("sheet drag records frame timing", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto(HOME);
  await page.getByTestId("location-skip").click();
  await expect(page.getByTestId("map")).toHaveAttribute("data-map-ready", "true");
  await expect(page.getByTestId("sheet")).toHaveClass(/is-settled/);
  await page.evaluate(() => {
    window.__visioxSheetFrames?.splice(0, window.__visioxSheetFrames.length);
  });
  const handle = page.getByTestId("sheet-handle");
  const box = await handle.boundingBox();
  if (!box) throw new Error("missing handle");
  await page.mouse.move(box.x + box.width / 2, box.y + 10);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2, box.y - 320, { steps: 18 });
  await page.mouse.up();
  await expect(page.getByTestId("sheet")).not.toHaveAttribute("data-position", "COLLAPSED");
  const frames = await page.evaluate(() => window.__visioxSheetFrames ?? []);
  expect(frames.length).toBeGreaterThanOrEqual(5);
  const sorted = [...frames].sort((a, b) => a - b);
  const median = sorted[Math.floor(sorted.length / 2)] ?? 0;
  expect(median).toBeLessThan(50);
});
