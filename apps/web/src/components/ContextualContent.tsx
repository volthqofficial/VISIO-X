import type { ComponentType } from "react";
import type { Section } from "../state/model.js";
import { useAppState, useDispatch } from "../state/store.js";
import { useLocationRequest } from "./LocationManager.js";

const VIEWS: { id: Section; label: string }[] = [
  { id: "MAP", label: "Map" },
  { id: "MARKETPLACE", label: "Marketplace" },
  { id: "SERVICES", label: "Services" },
  { id: "YOU", label: "You" },
];

export function ContextualContent({
  DiscoveryFeed,
  SearchResults,
  PlaceDetail,
  StatusNotice,
}: {
  DiscoveryFeed: ComponentType;
  SearchResults: ComponentType;
  PlaceDetail: ComponentType;
  StatusNotice: ComponentType;
}) {
  const state = useAppState();
  const dispatch = useDispatch();
  const request = useLocationRequest();
  const showPlace = state.searchState === "SELECTED" && state.selectedEntity && state.activeSection === "MAP";
  const showResults =
    state.activeSection === "MAP" &&
    (state.searchState === "RESULTS" || (state.searchState === "SELECTED" && state.searchResults.length > 0));

  return (
    <div className="context" id="content" data-testid="context" data-section={state.activeSection}>
      <StatusNotice />
      <section className="view" data-view-section="MAP" hidden={state.activeSection !== "MAP"} aria-label={VIEWS.find((view) => view.id === "MAP")?.label}>
        {showPlace ? <PlaceDetail /> : null}
        {showResults ? <SearchResults /> : null}
        {!showResults && !showPlace ? <DiscoveryFeed /> : null}
      </section>
      <section className="view" data-view-section="MARKETPLACE" hidden={state.activeSection !== "MARKETPLACE"} aria-label="Marketplace" data-testid="marketplace">
        <h2>Marketplace</h2>
        <p>No marketplace is connected. Listings are not invented here.</p>
      </section>
      <section className="view" data-view-section="SERVICES" hidden={state.activeSection !== "SERVICES"} aria-label="Services" data-testid="services">
        <h2>Services</h2>
        <p>No service provider is connected.</p>
      </section>
      <section className="view" data-view-section="YOU" hidden={state.activeSection !== "YOU"} aria-label="You" data-testid="you">
          <h2>You</h2>
          <p>
            Location access: <strong data-testid="permission-state">{state.locationPermission}</strong>
          </p>
          <button type="button" data-testid="location-rerequest" onClick={() => request()}>
            Request location access
          </button>
          <button type="button" onClick={() => dispatch({ type: "sheet", position: "COLLAPSED" })}>
            Reset sheet
          </button>
          <p>This development session is not signed in. Account records are not served yet.</p>
      </section>
    </div>
  );
}
