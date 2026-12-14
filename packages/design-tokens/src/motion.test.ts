import { describe, expect, it } from "vitest";
import { motion, stepMotion, stepSpring } from "./tokens.js";

describe("motion", () => {
  it("publishes a spring for each interaction and a reduced-motion fallback", () => {
    expect(motion.sheetDetent.stiffness).toBeGreaterThan(0);
    expect(motion.sheetDetent.damping).toBeGreaterThan(0);
    expect(motion.cameraFlyTo.damping).toBeGreaterThan(0);
    expect(motion.press.stiffness).toBeGreaterThan(motion.sheetDetent.stiffness);
    expect(motion.targetFps).toBe(60);
    expect(motion.highRefreshFps).toBe(120);
    expect(motion.frameBudgetMs.highRefresh).toBeLessThan(motion.frameBudgetMs.standard);
    expect(motion.interruptible).toBe(true);
    expect(motion.reducedMotion.durationMs).toBe(0);
  });

  it("settles a detent spring across 60fps frames and can be interrupted", () => {
    const dt = 1 / motion.targetFps;
    let state = { position: 0, velocity: 0 };
    for (let frame = 0; frame < 12; frame += 1) {
      state = stepSpring(state, 1, dt, motion.sheetDetent);
    }
    expect(state.position).toBeGreaterThan(0.4);
    expect(state.position).toBeLessThan(1.2);
    const interrupted = stepSpring(state, 0, dt, motion.sheetDetent);
    expect(interrupted.velocity).toBeLessThan(state.velocity);
  });

  it("snaps to the target when reduced motion is requested", () => {
    const next = stepMotion({ position: 0.2, velocity: 40 }, 1, 1 / 120, motion.cameraFlyTo, true);
    expect(next).toEqual({ position: 1, velocity: 0 });
  });
});
