import type { ComponentType } from "react";
import { USER_ZOOM } from "../state/model.js";
import { useAppState, useDispatch } from "../state/store.js";
import { useLocationRequest } from "./LocationManager.js";

export function MapControls({ LayerSelector }: { LayerSelector: ComponentType }) {
  const state = useAppState();
  const dispatch = useDispatch();
  const request = useLocationRequest();
  return (
    <div className="map-controls" data-testid="map-controls">
      <LayerSelector />
      <button type="button" aria-label="Zoom in" onClick={() => window.__visioxMap?.zoomIn()}>
        +
      </button>
      <button type="button" aria-label="Zoom out" onClick={() => window.__visioxMap?.zoomOut()}>
        −
      </button>
      <button
        type="button"
        data-testid="locate"
        aria-label="Center on your location"
        onClick={() => {
          if (state.locationPermission === "GRANTED" && state.userLocation) {
            dispatch({
              type: "program-camera",
              center: [state.userLocation.lon, state.userLocation.lat],
              zoom: USER_ZOOM,
              mode: "USER_LOCATION",
            });
            return;
          }
          request();
        }}
      >
        Locate
      </button>
    </div>
  );
}
