export type Section = "MAP" | "MARKETPLACE" | "SERVICES" | "YOU";
export type SheetPosition = "COLLAPSED" | "HALF" | "EXPANDED";
export type LocationPermission = "UNKNOWN" | "GRANTED" | "DENIED" | "RESTRICTED";
export type MapMode = "USER_LOCATION" | "GLOBAL" | "MANUAL";
export type SearchUiState = "IDLE" | "FOCUSED" | "TYPING" | "RESULTS" | "SELECTED";
export type DiscoveryContext = "LOCAL" | "GLOBAL" | "SEARCH" | "SELECTED_LOCATION";
export type StatusKind = "idle" | "loading" | "empty" | "error" | "offline";

export interface GeoPoint {
  lat: number;
  lon: number;
}

export interface MapView {
  center: [number, number];
  zoom: number;
}

export interface CameraCommand {
  id: number;
  center: [number, number];
  zoom: number;
}

export interface SelectedEntity {
  id: string;
  title: string;
  subtitle?: string;
  location: GeoPoint;
  summary?: string;
  isMock: boolean;
}

export interface SearchHitView {
  id: string;
  title: string;
  subtitle?: string;
  location?: GeoPoint;
  isMock: boolean;
}

export interface DiscoveryCardView {
  id: string;
  title: string;
  summary: string;
  placeId?: string;
  location?: GeoPoint;
  isMock: boolean;
}

export interface AppState {
  activeSection: Section;
  bottomSheetPosition: SheetPosition;
  locationPermission: LocationPermission;
  locationPromptDismissed: boolean;
  userLocation: GeoPoint | null;
  mapMode: MapMode;
  mapView: MapView;
  camera: CameraCommand | null;
  searchState: SearchUiState;
  searchQuery: string;
  searchResults: SearchHitView[];
  selectedEntity: SelectedEntity | null;
  activeLayers: string[];
  discoveryContext: DiscoveryContext;
  discoveryCards: DiscoveryCardView[];
  status: StatusKind;
  statusMessage: string | null;
}

export const GLOBAL_VIEW: MapView = { center: [0, 20], zoom: 1.5 };
export const USER_ZOOM = 12;
export const PLACE_ZOOM = 8;
export const BASEMAP_LAYER_ID = "basemap";
export const EARTHQUAKE_LAYER_ID = "usgs-earthquakes";

export const initialState: AppState = {
  activeSection: "MAP",
  bottomSheetPosition: "COLLAPSED",
  locationPermission: "UNKNOWN",
  locationPromptDismissed: false,
  userLocation: null,
  mapMode: "GLOBAL",
  mapView: GLOBAL_VIEW,
  camera: null,
  searchState: "IDLE",
  searchQuery: "",
  searchResults: [],
  selectedEntity: null,
  activeLayers: [BASEMAP_LAYER_ID],
  discoveryContext: "GLOBAL",
  discoveryCards: [],
  status: "loading",
  statusMessage: null,
};

export type Action =
  | { type: "section"; section: Section }
  | { type: "sheet"; position: SheetPosition }
  | { type: "permission"; permission: LocationPermission; location?: GeoPoint }
  | { type: "dismiss-prompt" }
  | { type: "search-focus" }
  | { type: "search-query"; query: string }
  | { type: "search-results"; query: string; results: SearchHitView[] }
  | { type: "search-clear" }
  | { type: "select"; entity: SelectedEntity }
  | { type: "map-user-move"; center: [number, number]; zoom: number }
  | { type: "program-camera"; center: [number, number]; zoom: number; mode: MapMode }
  | { type: "toggle-layer"; id: string }
  | { type: "discovery"; cards: DiscoveryCardView[] }
  | { type: "status"; status: StatusKind; message?: string | null };

function nextCamera(state: AppState, center: [number, number], zoom: number): CameraCommand {
  return { id: (state.camera?.id ?? 0) + 1, center, zoom };
}

function discoveryForPermission(permission: LocationPermission): DiscoveryContext {
  return permission === "GRANTED" ? "LOCAL" : "GLOBAL";
}

export function reduce(state: AppState, action: Action): AppState {
  switch (action.type) {
    case "section":
      return { ...state, activeSection: action.section };
    case "sheet":
      return { ...state, bottomSheetPosition: action.position };
    case "permission": {
      if (action.permission === "GRANTED" && action.location) {
        const center: [number, number] = [action.location.lon, action.location.lat];
        const keepSearch = state.searchState === "RESULTS" || state.searchState === "SELECTED";
        return {
          ...state,
          locationPermission: "GRANTED",
          userLocation: action.location,
          locationPromptDismissed: true,
          mapMode: keepSearch ? state.mapMode : "USER_LOCATION",
          mapView: keepSearch ? state.mapView : { center, zoom: USER_ZOOM },
          camera: keepSearch ? state.camera : nextCamera(state, center, USER_ZOOM),
          discoveryContext: keepSearch ? state.discoveryContext : "LOCAL",
        };
      }
      const restricted = action.permission === "DENIED" || action.permission === "RESTRICTED";
      if (!restricted && action.permission !== "UNKNOWN") return state;
      const keepSearch = state.searchState === "RESULTS" || state.searchState === "SELECTED";
      return {
        ...state,
        locationPermission: action.permission,
        userLocation: null,
        mapMode: keepSearch ? state.mapMode : "GLOBAL",
        mapView: keepSearch ? state.mapView : GLOBAL_VIEW,
        camera: keepSearch ? state.camera : nextCamera(state, GLOBAL_VIEW.center, GLOBAL_VIEW.zoom),
        discoveryContext: keepSearch ? state.discoveryContext : "GLOBAL",
      };
    }
    case "dismiss-prompt":
      return {
        ...state,
        locationPromptDismissed: true,
        mapMode: state.mapMode === "USER_LOCATION" ? state.mapMode : "GLOBAL",
        discoveryContext:
          state.searchState === "RESULTS" || state.searchState === "SELECTED"
            ? state.discoveryContext
            : "GLOBAL",
      };
    case "search-focus":
      return { ...state, searchState: state.searchQuery ? state.searchState : "FOCUSED" };
    case "search-query":
      return {
        ...state,
        searchQuery: action.query,
        searchState: action.query.trim() ? "TYPING" : "FOCUSED",
      };
    case "search-results":
      return {
        ...state,
        searchQuery: action.query,
        searchResults: action.results,
        searchState: "RESULTS",
        discoveryContext: "SEARCH",
        selectedEntity: null,
        bottomSheetPosition: state.bottomSheetPosition === "COLLAPSED" ? "HALF" : state.bottomSheetPosition,
        status: action.results.length === 0 ? "empty" : "idle",
        statusMessage: action.results.length === 0 ? "No matching places in the development catalog." : null,
      };
    case "search-clear":
      return {
        ...state,
        searchQuery: "",
        searchResults: [],
        searchState: "IDLE",
        selectedEntity: null,
        discoveryContext: discoveryForPermission(state.locationPermission),
        status: "idle",
        statusMessage: null,
      };
    case "select": {
      const center: [number, number] = [action.entity.location.lon, action.entity.location.lat];
      return {
        ...state,
        selectedEntity: action.entity,
        searchState: "SELECTED",
        discoveryContext: "SELECTED_LOCATION",
        mapMode: "MANUAL",
        mapView: { center, zoom: Math.max(state.mapView.zoom, PLACE_ZOOM) },
        camera: nextCamera(state, center, Math.max(state.mapView.zoom, PLACE_ZOOM)),
        bottomSheetPosition: state.bottomSheetPosition === "COLLAPSED" ? "HALF" : state.bottomSheetPosition,
        status: "idle",
        statusMessage: null,
      };
    }
    case "map-user-move":
      return {
        ...state,
        mapMode: "MANUAL",
        mapView: { center: action.center, zoom: action.zoom },
      };
    case "program-camera":
      return {
        ...state,
        mapMode: action.mode,
        mapView: { center: action.center, zoom: action.zoom },
        camera: nextCamera(state, action.center, action.zoom),
      };
    case "toggle-layer": {
      if (action.id === BASEMAP_LAYER_ID) return state;
      const on = state.activeLayers.includes(action.id);
      return {
        ...state,
        activeLayers: on
          ? state.activeLayers.filter((id) => id !== action.id)
          : [...state.activeLayers, action.id],
      };
    }
    case "discovery":
      return {
        ...state,
        discoveryCards: action.cards,
        status: action.cards.length === 0 ? "empty" : "idle",
        statusMessage: action.cards.length === 0 ? "Nothing to show for this context." : null,
      };
    case "status":
      return { ...state, status: action.status, statusMessage: action.message ?? null };
    default:
      return state;
  }
}

export interface AppStore {
  getState: () => AppState;
  subscribe: (listener: () => void) => () => void;
  dispatch: (action: Action) => void;
}

export function createStore(seed: AppState = initialState): AppStore {
  let state = seed;
  const listeners = new Set<() => void>();
  return {
    getState: () => state,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    dispatch: (action) => {
      const next = reduce(state, action);
      if (next === state) return;
      state = next;
      for (const listener of listeners) listener();
    },
  };
}
