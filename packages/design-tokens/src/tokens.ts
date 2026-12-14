export const direction = {
  disclosure: "adaptive",
  cartography: "intelligent-hybrid",
} as const;

export const brand = {
  name: "VISIO-X",
  wordmark: "VISIO-X",
  wordmarkStatus: "placeholder",
  wordmarkLabel: "Wordmark placeholder",
  slogan: "UNDERSTAND THE WORLD",
} as const;

/** Approved palette. Electric Blue is the dark-mode accent only. */
export const palette = {
  obsidian: "#090D12",
  graphite: "#141B24",
  slate: "#202B38",
  cloud: "#F4F6F8",
  electricBlue: "#39A9FF",
  accentLight: "#0A6FD1",
  textMutedDark: "#A8B6C4",
  textMutedLight: "#3A4654",
} as const;

/**
 * Map features. These are not UI chrome and must not reuse brand blue.
 * Dark values sit on the dark development basemap; light values on the light one.
 */
export const mapSemantic = {
  dark: {
    water: "#0E1A22",
    land: "#243028",
    coastline: "#8AA399",
    earthquakeMinor: "#E0A045",
    earthquakeModerate: "#D4652F",
    earthquakeMajor: "#E15B5B",
    userLocation: "#3DDC97",
    selected: "#E6C35C",
    route: "#C4A6E8",
  },
  light: {
    water: "#D7E4EA",
    land: "#E6E1D4",
    coastline: "#4E646E",
    earthquakeMinor: "#A15C00",
    earthquakeModerate: "#B84312",
    earthquakeMajor: "#A32020",
    userLocation: "#0E7A45",
    selected: "#8A5A00",
    route: "#6A3E9E",
  },
} as const;

export const type = {
  fontSans: 'ui-sans-serif, system-ui, "Segoe UI", sans-serif',
  caption: { size: "0.75rem", lineHeight: "1.35", tracking: "0.01em" },
  bodySm: { size: "0.875rem", lineHeight: "1.45", tracking: "0" },
  body: { size: "1rem", lineHeight: "1.5", tracking: "0" },
  title: { size: "1.25rem", lineHeight: "1.3", tracking: "0" },
  headline: { size: "1.5rem", lineHeight: "1.25", tracking: "0" },
  display: { size: "2rem", lineHeight: "1.15", tracking: "-0.02em" },
  wordmark: { size: "1.75rem", lineHeight: "1.1", tracking: "0.08em" },
  slogan: { size: "0.75rem", lineHeight: "1.4", tracking: "0.22em" },
} as const;

export const space = {
  1: "4px",
  2: "8px",
  3: "12px",
  4: "16px",
  5: "20px",
  6: "24px",
  8: "32px",
  10: "40px",
  12: "48px",
} as const;

export const radius = {
  sm: "4px",
  md: "8px",
  lg: "12px",
  xl: "16px",
  sheet: "20px",
  pill: "999px",
} as const;

export const glass = {
  blur: "24px",
  /** Decorative translucency. Text over the map sits on the opaque contrast guard. */
  alpha: 0.72,
  fallbackDark: palette.graphite,
  fallbackLight: palette.cloud,
  contrastGuardDark: palette.graphite,
  contrastGuardLight: palette.cloud,
  borderDark: "#314052",
  borderLight: "#D5DDE4",
} as const;

export interface Spring {
  stiffness: number;
  damping: number;
  mass: number;
}

export const motion = {
  interruptible: true,
  targetFps: 60,
  highRefreshFps: 120,
  frameBudgetMs: { standard: 16.7, highRefresh: 8.3 },
  sheetDetent: { stiffness: 420, damping: 34, mass: 1 } satisfies Spring,
  cameraFlyTo: { stiffness: 170, damping: 26, mass: 1 } satisfies Spring,
  press: { stiffness: 680, damping: 48, mass: 1 } satisfies Spring,
  reducedMotion: { durationMs: 0 },
} as const;

export interface SpringState {
  position: number;
  velocity: number;
}

/** Semi-implicit Euler. Callers change `target` between frames to interrupt. */
export function stepSpring(state: SpringState, target: number, dtSeconds: number, spring: Spring): SpringState {
  const dt = Math.min(Math.max(dtSeconds, 0), 1 / 30);
  const acceleration = (-spring.stiffness * (state.position - target) - spring.damping * state.velocity) / spring.mass;
  const velocity = state.velocity + acceleration * dt;
  return { position: state.position + velocity * dt, velocity };
}

export function stepMotion(
  state: SpringState,
  target: number,
  dtSeconds: number,
  spring: Spring,
  reducedMotion: boolean,
): SpringState {
  if (reducedMotion) return { position: target, velocity: 0 };
  return stepSpring(state, target, dtSeconds, spring);
}

export interface TextPair {
  id: string;
  foreground: string;
  background: string;
  minimum: number;
}

const AA = 4.5;

/** Every pair is normal-size text and must clear WCAG AA (4.5:1). */
export const textOnSurface: readonly TextPair[] = [
  { id: "text-on-obsidian", foreground: palette.cloud, background: palette.obsidian, minimum: AA },
  { id: "muted-on-obsidian", foreground: palette.textMutedDark, background: palette.obsidian, minimum: AA },
  { id: "accent-on-obsidian", foreground: palette.electricBlue, background: palette.obsidian, minimum: AA },
  { id: "text-on-graphite", foreground: palette.cloud, background: palette.graphite, minimum: AA },
  { id: "muted-on-graphite", foreground: palette.textMutedDark, background: palette.graphite, minimum: AA },
  { id: "accent-on-graphite", foreground: palette.electricBlue, background: palette.graphite, minimum: AA },
  { id: "text-on-slate", foreground: palette.cloud, background: palette.slate, minimum: AA },
  { id: "muted-on-slate", foreground: palette.textMutedDark, background: palette.slate, minimum: AA },
  { id: "accent-on-slate", foreground: palette.electricBlue, background: palette.slate, minimum: AA },
  { id: "text-on-cloud", foreground: palette.obsidian, background: palette.cloud, minimum: AA },
  { id: "muted-on-cloud", foreground: palette.textMutedLight, background: palette.cloud, minimum: AA },
  { id: "accent-on-cloud", foreground: palette.accentLight, background: palette.cloud, minimum: AA },
  { id: "text-on-glass-fallback-dark", foreground: palette.cloud, background: glass.fallbackDark, minimum: AA },
  { id: "muted-on-glass-fallback-dark", foreground: palette.textMutedDark, background: glass.fallbackDark, minimum: AA },
  { id: "accent-on-glass-fallback-dark", foreground: palette.electricBlue, background: glass.fallbackDark, minimum: AA },
  { id: "text-on-glass-fallback-light", foreground: palette.obsidian, background: glass.fallbackLight, minimum: AA },
  { id: "muted-on-glass-fallback-light", foreground: palette.textMutedLight, background: glass.fallbackLight, minimum: AA },
  { id: "accent-on-glass-fallback-light", foreground: palette.accentLight, background: glass.fallbackLight, minimum: AA },
  { id: "text-on-contrast-guard-dark", foreground: palette.cloud, background: glass.contrastGuardDark, minimum: AA },
  { id: "muted-on-contrast-guard-dark", foreground: palette.textMutedDark, background: glass.contrastGuardDark, minimum: AA },
  { id: "accent-on-contrast-guard-dark", foreground: palette.electricBlue, background: glass.contrastGuardDark, minimum: AA },
  { id: "text-on-contrast-guard-light", foreground: palette.obsidian, background: glass.contrastGuardLight, minimum: AA },
  { id: "muted-on-contrast-guard-light", foreground: palette.textMutedLight, background: glass.contrastGuardLight, minimum: AA },
  { id: "accent-on-contrast-guard-light", foreground: palette.accentLight, background: glass.contrastGuardLight, minimum: AA },
  { id: "label-on-accent-dark", foreground: palette.obsidian, background: palette.electricBlue, minimum: AA },
  { id: "label-on-accent-light", foreground: palette.cloud, background: palette.accentLight, minimum: AA },
];

export function rgba(hex: string, alpha: number): string {
  const normalized = hex.replace("#", "");
  const r = Number.parseInt(normalized.slice(0, 2), 16);
  const g = Number.parseInt(normalized.slice(2, 4), 16);
  const b = Number.parseInt(normalized.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export type ColorScheme = "light" | "dark";

export function schemeVariables(scheme: ColorScheme): Record<string, string> {
  const dark = scheme === "dark";
  return {
    "--vx-color-surface": dark ? palette.obsidian : palette.cloud,
    "--vx-color-surface-raised": dark ? palette.graphite : palette.cloud,
    "--vx-color-text": dark ? palette.cloud : palette.obsidian,
    "--vx-color-text-muted": dark ? palette.textMutedDark : palette.textMutedLight,
    "--vx-color-accent": dark ? palette.electricBlue : palette.accentLight,
    "--vx-color-on-accent": dark ? palette.obsidian : palette.cloud,
    "--vx-glass-bg": rgba(dark ? glass.fallbackDark : glass.fallbackLight, glass.alpha),
    "--vx-glass-fallback": dark ? glass.fallbackDark : glass.fallbackLight,
    "--vx-contrast-guard": dark ? glass.contrastGuardDark : glass.contrastGuardLight,
    "--vx-color-border": dark ? glass.borderDark : glass.borderLight,
    "--vx-map-water": mapSemantic[scheme].water,
    "--vx-map-land": mapSemantic[scheme].land,
    "--vx-map-coastline": mapSemantic[scheme].coastline,
    "--vx-map-earthquake-minor": mapSemantic[scheme].earthquakeMinor,
    "--vx-map-earthquake-moderate": mapSemantic[scheme].earthquakeModerate,
    "--vx-map-earthquake-major": mapSemantic[scheme].earthquakeMajor,
    "--vx-map-user-location": mapSemantic[scheme].userLocation,
    "--vx-map-selected": mapSemantic[scheme].selected,
    "--vx-map-route": mapSemantic[scheme].route,
  };
}
