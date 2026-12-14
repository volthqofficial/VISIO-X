export const THEME_STORAGE_KEY = "visiox-theme";

export type ColorScheme = "light" | "dark";

export function systemTheme(): ColorScheme {
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

export function readSavedTheme(): ColorScheme | null {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === "light" || saved === "dark") return saved;
  } catch {
    /* Storage can be blocked. The system scheme still applies. */
  }
  return null;
}

/** Apply the saved theme, or the system scheme when nothing is saved. */
export function applyDocumentTheme(): ColorScheme {
  const saved = readSavedTheme();
  const theme = saved ?? systemTheme();
  document.documentElement.dataset.theme = theme;
  document.documentElement.dataset.themeSource = saved ? "saved" : "system";
  document.documentElement.style.colorScheme = theme;
  return theme;
}
