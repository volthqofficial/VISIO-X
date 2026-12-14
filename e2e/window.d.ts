export {};

declare global {
  interface Window {
    VisioX?: {
      discoveryDelayMs?: number;
      failSearch?: boolean;
    };
    __visioxSheetFrames?: { t: number; dt: number; h: number }[];
  }
}
