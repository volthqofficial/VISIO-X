import { useEffect, useState } from "react";

export type LayoutMode = "phone" | "tablet" | "desktop";

export function layoutForWidth(width: number): LayoutMode {
  if (width >= 1100) return "desktop";
  if (width >= 768) return "tablet";
  return "phone";
}

export function useLayout(): LayoutMode {
  const [layout, setLayout] = useState<LayoutMode>(() => layoutForWidth(window.innerWidth));
  useEffect(() => {
    const onResize = () => setLayout(layoutForWidth(window.innerWidth));
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);
  return layout;
}
