import { useAppState, useDispatch } from "../state/store.js";
import { DiscoveryFeed } from "./DiscoveryFeed.js";
import { PlaceDetailPanel } from "./PlaceDetailPanel.js";
import { RoutePreview } from "./RoutePreview.js";
import { SearchResults } from "./SearchResults.js";
import { StatusNotice } from "./StatusNotice.js";
import { useLocationRequest } from "./LocationManager.js";

export function ContextualContent() {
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
      {state.activeSection === "MAP" && showPlace ? <PlaceDetailPanel /> : null}
      {state.activeSection === "MAP" && showResults ? <SearchResults /> : null}
      {state.activeSection === "MAP" && !showResults && !showPlace ? <DiscoveryFeed /> : null}
      {state.activeSection === "MARKETPLACE" ? (
        <section aria-label="Marketplace" data-testid="marketplace">
          <h2>Marketplace</h2>
          <p>No marketplace is connected. Listings are not invented here.</p>
        </section>
      ) : null}
      {state.activeSection === "SERVICES" ? (
        <section aria-label="Services" data-testid="services">
          <h2>Services</h2>
          <p>No service provider is connected.</p>
          <RoutePreview />
        </section>
      ) : null}
      {state.activeSection === "YOU" ? (
        <section aria-label="You" data-testid="you">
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
      ) : null}
    </div>
  );
}
