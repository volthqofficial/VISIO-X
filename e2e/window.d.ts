export {};

declare global {
  interface Window {
    VisioX?: {
      discoveryDelayMs?: number;
      failSearch?: boolean;
      map?: { raw?: { getLayer: (id: string) => unknown; getSource?: (id: string) => unknown; isStyleLoaded?: () => boolean; querySourceFeatures: (id: string) => unknown[] }; quakeCount?: () => number };
    };
    __visioxSheetFrames?: { t: number; dt: number; h: number }[];
  }
}
