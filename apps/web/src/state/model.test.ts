import { describe, expect, it } from "vitest";
import {
  EARTHQUAKE_LAYER_ID,
  GLOBAL_VIEW,
  createStore,
  initialState,
  reduce,
  type AppState,
} from "./model.js";

const paris = { lat: 48.8566, lon: 2.3522 };

function granted(state: AppState = initialState): AppState {
  return reduce(state, { type: "permission", permission: "GRANTED", location: paris });
}

describe("home state", () => {
  it("starts on a global Earth view without permission", () => {
    expect(initialState.locationPermission).toBe("UNKNOWN");
    expect(initialState.mapMode).toBe("GLOBAL");
    expect(initialState.discoveryContext).toBe("GLOBAL");
    expect(initialState.mapView).toEqual(GLOBAL_VIEW);
    expect(initialState.activeSection).toBe("MAP");
  });

  it("centers on the user and switches to local discovery when location is granted", () => {
    const next = granted();
    expect(next.locationPermission).toBe("GRANTED");
    expect(next.mapMode).toBe("USER_LOCATION");
    expect(next.discoveryContext).toBe("LOCAL");
    expect(next.mapView.center).toEqual([paris.lon, paris.lat]);
    expect(next.mapView.zoom).toBeGreaterThan(8);
    expect(next.camera?.center).toEqual([paris.lon, paris.lat]);
  });

  it("shows the global Earth view when location is denied or restricted", () => {
    for (const permission of ["DENIED", "RESTRICTED"] as const) {
      const next = reduce(initialState, { type: "permission", permission });
      expect(next.mapMode).toBe("GLOBAL");
      expect(next.discoveryContext).toBe("GLOBAL");
      expect(next.mapView).toEqual(GLOBAL_VIEW);
      expect(next.userLocation).toBeNull();
    }
  });

  it("keeps search working without location permission", () => {
    const typing = reduce(initialState, { type: "search-query", query: "Tokyo" });
    expect(typing.searchState).toBe("TYPING");
    expect(typing.mapMode).toBe("GLOBAL");
    const results = reduce(typing, {
      type: "search-results",
      query: "Tokyo",
      results: [{ id: "vx:place:mock:tokyo", title: "Tokyo", isMock: true, location: { lat: 35.6, lon: 139.6 } }],
    });
    expect(results.searchState).toBe("RESULTS");
    expect(results.discoveryContext).toBe("SEARCH");
    expect(results.locationPermission).toBe("UNKNOWN");
    expect(results.searchResults[0]?.isMock).toBe(true);
  });

  it("keeps the map view when the section changes", () => {
    const located = granted();
    const you = reduce(located, { type: "section", section: "YOU" });
    expect(you.activeSection).toBe("YOU");
    expect(you.mapView).toEqual(located.mapView);
    expect(you.mapMode).toBe(located.mapMode);
    expect(you.userLocation).toEqual(located.userLocation);
    const back = reduce(you, { type: "section", section: "MAP" });
    expect(back.mapView).toEqual(located.mapView);
  });

  it("moves the map and the content together when a place is selected", () => {
    const selected = reduce(initialState, {
      type: "select",
      entity: {
        id: "vx:place:mock:paris",
        title: "Paris",
        location: paris,
        isMock: true,
      },
    });
    expect(selected.selectedEntity?.id).toBe("vx:place:mock:paris");
    expect(selected.searchState).toBe("SELECTED");
    expect(selected.discoveryContext).toBe("SELECTED_LOCATION");
    expect(selected.mapView.center).toEqual([paris.lon, paris.lat]);
    expect(selected.mapMode).toBe("MANUAL");
  });

  it("syncs an empty search to the empty status and leaves markers clear", () => {
    const next = reduce(initialState, { type: "search-results", query: "zzzz", results: [] });
    expect(next.status).toBe("empty");
    expect(next.searchResults).toEqual([]);
  });

  it("does not drop the basemap and toggles the earthquake layer", () => {
    const on = reduce(initialState, { type: "toggle-layer", id: EARTHQUAKE_LAYER_ID });
    expect(on.activeLayers).toContain("basemap");
    expect(on.activeLayers).toContain(EARTHQUAKE_LAYER_ID);
    const off = reduce(on, { type: "toggle-layer", id: EARTHQUAKE_LAYER_ID });
    expect(off.activeLayers).not.toContain(EARTHQUAKE_LAYER_ID);
    const stuck = reduce(off, { type: "toggle-layer", id: "basemap" });
    expect(stuck.activeLayers).toContain("basemap");
  });

  it("records manual moves without resetting discovery", () => {
    const located = granted();
    const moved = reduce(located, { type: "map-user-move", center: [10, 10], zoom: 4 });
    expect(moved.mapMode).toBe("MANUAL");
    expect(moved.discoveryContext).toBe("LOCAL");
    expect(moved.mapView).toEqual({ center: [10, 10], zoom: 4 });
  });

  it("notifies subscribers", () => {
    const store = createStore();
    let seen = 0;
    store.subscribe(() => {
      seen += 1;
    });
    store.dispatch({ type: "sheet", position: "EXPANDED" });
    expect(store.getState().bottomSheetPosition).toBe("EXPANDED");
    expect(seen).toBe(1);
  });
});
