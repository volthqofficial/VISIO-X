import { StrictMode, createElement } from "react";
import { createRoot } from "react-dom/client";

// STATE
import { initialState } from "./state/model.js";
import { StoreProvider } from "./state/store.js";

// THEME / DESIGN TOKENS
import { applyDocumentTheme } from "./theme/theme.js";
import { useColorScheme } from "./theme/useColorScheme.js";

// MAP ENGINE
import { GlobalMapView } from "./components/GlobalMapView.js";
import { MapControls } from "./components/MapControls.js";
import { MapLayerSelector } from "./components/MapLayerSelector.js";

// LOCATION
import { LocationManager } from "./components/LocationManager.js";
import { LocationPermissionPrompt } from "./components/LocationPermissionPrompt.js";

// SEARCH & DISCOVERY
import { DiscoveryFeed } from "./components/DiscoveryFeed.js";
import { DiscoveryLoader } from "./components/DiscoveryLoader.js";
import { GlobalSearchBar } from "./components/GlobalSearchBar.js";
import { PlaceDetailPanel } from "./components/PlaceDetailPanel.js";
import { SearchResults } from "./components/SearchResults.js";
import { StatusNotice } from "./components/StatusNotice.js";
import { Wordmark } from "./components/Wordmark.js";

// BOTTOM SHEET
import { BottomSheetDragHandle } from "./components/BottomSheetDragHandle.js";
import { LiquidGlassBottomSheet } from "./components/LiquidGlassBottomSheet.js";

// NAVIGATION / VIEWS
import { ContextualContent } from "./components/ContextualContent.js";
import { PrimaryNavigation } from "./components/PrimaryNavigation.js";
import { useLayout } from "./layout/useLayout.js";
import { MapScreen, type ShellParts } from "./components/MapScreen.js";

// API CLIENT
import { ApiError, fetchDiscovery, fetchLayerData, fetchLayers, fetchPlace, mapStyleFor, searchPlaces } from "./api/client.js";

const shellParts: ShellParts = {
  DiscoveryLoader,
  GlobalMapView,
  GlobalSearchBar,
  LiquidGlassBottomSheet,
  LocationManager,
  LocationPermissionPrompt,
  MapControls,
  MapLayerSelector,
  PrimaryNavigation,
  ContextualContent,
  Wordmark,
  BottomSheetDragHandle,
  DiscoveryFeed,
  SearchResults,
  PlaceDetailPanel,
  StatusNotice,
};

function assertGeocoreClient(): void {
  const client = { ApiError, fetchDiscovery, fetchLayerData, fetchLayers, fetchPlace, mapStyleFor, searchPlaces };
  for (const [name, value] of Object.entries(client)) {
    if (typeof value !== "function") throw new Error(`GEO CORE client is missing ${name}.`);
  }
}

function HomeFrame() {
  const layout = useLayout();
  const scheme = useColorScheme();
  return createElement(MapScreen, { parts: shellParts, layout, scheme });
}

// APPLICATION ENTRY
applyDocumentTheme();
assertGeocoreClient();
document.body.dataset.view = initialState.activeSection;

const root = document.getElementById("root");
if (!root) throw new Error("Missing #root");

createRoot(root).render(createElement(StrictMode, null, createElement(StoreProvider, null, createElement(HomeFrame))));
