import { brand, glass, motion, palette, radius, schemeVariables, space, type } from "./tokens.js";

function block(selector: string, variables: Record<string, string>): string {
  const lines = Object.entries(variables).map(([name, value]) => `  ${name}: ${value};`);
  return `${selector} {\n${lines.join("\n")}\n}`;
}

const shared: Record<string, string> = {
  "--vx-color-obsidian": palette.obsidian,
  "--vx-color-graphite": palette.graphite,
  "--vx-color-slate": palette.slate,
  "--vx-color-cloud": palette.cloud,
  "--vx-color-electric-blue": palette.electricBlue,
  "--vx-color-accent-light": palette.accentLight,
  "--vx-font-sans": type.fontSans,
  "--vx-type-caption-size": type.caption.size,
  "--vx-type-body-sm-size": type.bodySm.size,
  "--vx-type-body-size": type.body.size,
  "--vx-type-title-size": type.title.size,
  "--vx-type-headline-size": type.headline.size,
  "--vx-type-display-size": type.display.size,
  "--vx-type-wordmark-size": type.wordmark.size,
  "--vx-type-wordmark-tracking": type.wordmark.tracking,
  "--vx-type-slogan-size": type.slogan.size,
  "--vx-type-slogan-tracking": type.slogan.tracking,
  "--vx-space-1": space[1],
  "--vx-space-2": space[2],
  "--vx-space-3": space[3],
  "--vx-space-4": space[4],
  "--vx-space-5": space[5],
  "--vx-space-6": space[6],
  "--vx-space-8": space[8],
  "--vx-space-10": space[10],
  "--vx-space-12": space[12],
  "--vx-radius-sm": radius.sm,
  "--vx-radius-md": radius.md,
  "--vx-radius-lg": radius.lg,
  "--vx-radius-xl": radius.xl,
  "--vx-radius-sheet": radius.sheet,
  "--vx-radius-pill": radius.pill,
  "--vx-glass-blur": glass.blur,
  "--vx-motion-sheet-stiffness": String(motion.sheetDetent.stiffness),
  "--vx-motion-sheet-damping": String(motion.sheetDetent.damping),
  "--vx-motion-camera-stiffness": String(motion.cameraFlyTo.stiffness),
  "--vx-motion-camera-damping": String(motion.cameraFlyTo.damping),
  "--vx-motion-press-stiffness": String(motion.press.stiffness),
  "--vx-motion-press-damping": String(motion.press.damping),
  "--vx-motion-frame-ms": String(motion.frameBudgetMs.standard),
  "--vx-motion-frame-high-ms": String(motion.frameBudgetMs.highRefresh),
  "--vx-motion-duration-scale": "1",
  "--vx-wordmark": `"${brand.wordmark}"`,
  "--vx-wordmark-label": `"${brand.wordmarkLabel}"`,
  "--vx-slogan": `"${brand.slogan}"`,
};

export function renderCss(): string {
  const light = { ...shared, ...schemeVariables("light"), "color-scheme": "light dark" };
  const dark = schemeVariables("dark");
  return [
    "/* Generated from packages/design-tokens/src/tokens.ts. Do not edit by hand. */",
    block(":root", light),
    `@media (prefers-color-scheme: dark) {\n${block(":root", dark)}\n}`,
    block(':root[data-theme="light"]', schemeVariables("light")),
    block(':root[data-theme="dark"]', schemeVariables("dark")),
    `@media (prefers-reduced-transparency: reduce) {\n${block(":root", {
      "--vx-glass-bg": "var(--vx-glass-fallback)",
      "--vx-glass-blur": "0px",
    })}\n}`,
    `@media (prefers-reduced-motion: reduce) {\n${block(":root", {
      "--vx-motion-duration-scale": "0",
    })}\n}`,
    "",
  ].join("\n\n");
}
