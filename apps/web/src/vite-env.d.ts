/// <reference types="vite/client" />

interface VisioxMapHandle {
  flyTo: (options: { center: [number, number]; zoom: number; essential?: boolean; duration?: number }) => void;
  zoomIn: (options?: { duration?: number }) => void;
  zoomOut: (options?: { duration?: number }) => void;
  getCenter: () => { lng: number; lat: number };
  getZoom: () => number;
  remove: () => void;
}

interface Window {
  __visioxMap?: VisioxMapHandle;
  __visioxSheetFrames?: number[];
}
