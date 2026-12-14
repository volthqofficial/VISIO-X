import { useEffect, useState } from "react";
import { applyDocumentTheme, readSavedTheme, systemTheme, type ColorScheme } from "./theme.js";

export type { ColorScheme };

export function useColorScheme(): ColorScheme {
  const [scheme, setScheme] = useState<ColorScheme>(() => readSavedTheme() ?? systemTheme());

  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const update = () => {
      if (document.documentElement.dataset.themeSource === "saved") {
        setScheme(readSavedTheme() ?? systemTheme());
        return;
      }
      const next = systemTheme();
      document.documentElement.dataset.theme = next;
      document.documentElement.dataset.themeSource = "system";
      document.documentElement.style.colorScheme = next;
      setScheme(next);
    };
    applyDocumentTheme();
    media.addEventListener("change", update);
    const observer = new MutationObserver(() => {
      const current = document.documentElement.dataset.theme;
      if (current === "light" || current === "dark") setScheme(current);
    });
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    return () => {
      media.removeEventListener("change", update);
      observer.disconnect();
    };
  }, []);

  return scheme;
}
