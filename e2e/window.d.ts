export {};

declare global {
  interface Window {
    VisioX?: {
      discoveryDelayMs?: number;
      failSearch?: boolean;
      map?: { raw?: { getLayer: (id: string) => unknown; querySourceFeatures: (id: string) => unknown[] }; quakeCount?: () => number };
    };
    __visioxSheetFrames?: { t: number; dt: number; h: number }[];
  }
}
