import { useEffect, useLayoutEffect, useRef, useState } from "react";
import maplibregl from "maplibre-gl";
import { mapSemantic, motion } from "@visiox/design-tokens";
import { fetchLayerData } from "../api/client.js";
import { EARTHQUAKE_LAYER_ID, type SearchHitView } from "../state/model.js";
import { useAppState, useDispatch } from "../state/store.js";
import { useColorScheme } from "../theme/useColorScheme.js";

interface MarkerModel {
  id: string;
  title: string;
  location: { lat: number; lon: number };
}

export function GlobalMapView() {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const markersRef = useRef<maplibregl.Marker[]>([]);
  const state = useAppState();
  const dispatch = useDispatch();
  const scheme = useColorScheme();
  const [styleEpoch, setStyleEpoch] = useState(0);
  const stateRef = useRef(state);
  const schemeRef = useRef(scheme);
  useLayoutEffect(() => {
    stateRef.current = state;
    schemeRef.current = scheme;
  });
  const appliedScheme = useRef<string | null>(null);
  const markers = markerModels(state);
  const markerKey = markers.map((item) => `${item.id}:${item.location.lat}:${item.location.lon}`).join("|");
  const selectedId = state.selectedEntity?.id ?? "";

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const map = new maplibregl.Map({
      container,
      style: `/v1/map/style?color_scheme=${schemeRef.current}`,
      center: stateRef.current.mapView.center,
      zoom: stateRef.current.mapView.zoom,
      attributionControl: { compact: false },
      maplibreLogo: false,
      canvasContextAttributes: {
        preserveDrawingBuffer: true,
        failIfMajorPerformanceCaveat: false,
      },
    });
    mapRef.current = map;
    window.__visioxMap = map;
    const onStyle = () => {
      map.setProjection({ type: "globe" });
      container.dataset.mapReady = "true";
      setStyleEpoch((value) => value + 1);
    };
    map.on("style.load", onStyle);
    map.on("error", () => {
      container.dataset.mapError = "true";
    });
    map.on("moveend", (event) => {
      if (!event.originalEvent) return;
      const center = map.getCenter();
      dispatch({
        type: "map-user-move",
        center: [center.lng, center.lat],
        zoom: map.getZoom(),
      });
    });
    return () => {
      markersRef.current.forEach((marker) => marker.remove());
      markersRef.current = [];
      map.remove();
      mapRef.current = null;
      if (window.__visioxMap === map) delete window.__visioxMap;
    };
  }, [dispatch]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (appliedScheme.current === null) {
      appliedScheme.current = scheme;
      return;
    }
    if (appliedScheme.current === scheme) return;
    appliedScheme.current = scheme;
    map.setStyle(`/v1/map/style?color_scheme=${scheme}`);
  }, [scheme]);

  useEffect(() => {
    const map = mapRef.current;
    const camera = state.camera;
    if (!map || !camera) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const duration = reduced ? 0 : Math.round(1000 / (motion.cameraFlyTo.stiffness / 180));
    const fly = () => {
      map.flyTo({ center: camera.center, zoom: camera.zoom, essential: true, duration });
    };
    if (map.isStyleLoaded()) fly();
    else map.once("style.load", fly);
  }, [state.camera]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || styleEpoch === 0) return;
    markersRef.current.forEach((marker) => marker.remove());
    markersRef.current = [];
    const models = markerModels(stateRef.current);
    const colors = mapSemantic[scheme];
    for (const model of models) {
      const selected = stateRef.current.selectedEntity?.id === model.id;
      const button = document.createElement("button");
      button.type = "button";
      button.className = "marker";
      button.dataset.testid = "place-marker";
      button.dataset.placeId = model.id;
      button.setAttribute("aria-label", model.title);
      button.style.background = selected ? colors.selected : colors.userLocation;
      button.addEventListener("click", () => {
        const current = stateRef.current;
        const hit =
          current.searchResults.find((item) => item.id === model.id) ??
          current.discoveryCards.find((item) => item.placeId === model.id);
        dispatch({
          type: "select",
          entity: {
            id: model.id,
            title: model.title,
            subtitle: hit && "subtitle" in hit ? hit.subtitle : undefined,
            summary: hit && "summary" in hit ? hit.summary : undefined,
            location: model.location,
            isMock: hit?.isMock ?? true,
          },
        });
      });
      const marker = new maplibregl.Marker({ element: button })
        .setLngLat([model.location.lon, model.location.lat])
        .addTo(map);
      markersRef.current.push(marker);
    }
  }, [dispatch, markerKey, scheme, selectedId, styleEpoch]);

  useEffect(() => {
    const map = mapRef.current;
    const container = containerRef.current;
    if (!map || !container || styleEpoch === 0) return;
    const enabled = state.activeLayers.includes(EARTHQUAKE_LAYER_ID);
    let cancelled = false;
    const clear = () => {
      if (map.getLayer("quakes")) map.removeLayer("quakes");
      if (map.getSource("quakes")) map.removeSource("quakes");
    };
    if (!enabled) {
      clear();
      container.dataset.earthquakes = "off";
      return;
    }
    container.dataset.earthquakes = "loading";
    fetchLayerData("/v1/layers/usgs-earthquakes/data")
      .then((data) => {
        if (cancelled || !mapRef.current) return;
        clear();
        map.addSource("quakes", {
          type: "geojson",
          data: {
            type: "FeatureCollection",
            features: data.features as never[],
          },
        });
        const colors = mapSemantic[scheme];
        map.addLayer({
          id: "quakes",
          type: "circle",
          source: "quakes",
          paint: {
            "circle-radius": 6,
            "circle-stroke-width": 1,
            "circle-stroke-color": "#090D12",
            "circle-color": [
              "step",
              ["coalesce", ["get", "mag"], 0],
              colors.earthquakeMinor,
              4,
              colors.earthquakeModerate,
              6,
              colors.earthquakeMajor,
            ],
          },
        });
        container.dataset.earthquakes = "ready";
      })
      .catch(() => {
        if (!cancelled) container.dataset.earthquakes = "error";
      });
    return () => {
      cancelled = true;
    };
  }, [scheme, state.activeLayers, styleEpoch]);

  const center = `${state.mapView.center[0].toFixed(4)},${state.mapView.center[1].toFixed(4)}`;
  return (
    <div
      ref={containerRef}
      id="map"
      className="map"
      data-testid="map"
      data-map-mode={state.mapMode}
      data-map-zoom={state.mapView.zoom.toFixed(2)}
      data-map-center={center}
      data-discovery={state.discoveryContext}
      data-permission={state.locationPermission}
      role="application"
      aria-label="World map"
    />
  );
}

function markerModels(state: ReturnType<typeof useAppState>): MarkerModel[] {
  const fromSearch = state.searchState === "RESULTS" || state.searchState === "SELECTED";
  if (fromSearch && state.searchResults.length > 0) {
    return state.searchResults.flatMap((hit: SearchHitView) =>
      hit.location ? [{ id: hit.id, title: hit.title, location: hit.location }] : [],
    );
  }
  return state.discoveryCards.flatMap((card) =>
    card.location && card.placeId ? [{ id: card.placeId, title: card.title, location: card.location }] : [],
  );
}
