import { useEffect } from "react";
import { useLayout } from "../layout/useLayout.js";
import { useDispatch } from "../state/store.js";
import { useColorScheme } from "../theme/useColorScheme.js";
import { ContextualContent } from "./ContextualContent.js";
import { DiscoveryLoader } from "./DiscoveryLoader.js";
import { GlobalMapView } from "./GlobalMapView.js";
import { GlobalSearchBar } from "./GlobalSearchBar.js";
import { LiquidGlassBottomSheet } from "./LiquidGlassBottomSheet.js";
import { LocationManager } from "./LocationManager.js";
import { LocationPermissionPrompt } from "./LocationPermissionPrompt.js";
import { MapControls } from "./MapControls.js";
import { PrimaryNavigation } from "./PrimaryNavigation.js";
import { Wordmark } from "./Wordmark.js";

export function MapScreen() {
  const layout = useLayout();
  const scheme = useColorScheme();
  const dispatch = useDispatch();

  useEffect(() => {
    const onOffline = () => dispatch({ type: "status", status: "offline", message: "You appear to be offline." });
    window.addEventListener("offline", onOffline);
    return () => window.removeEventListener("offline", onOffline);
  }, [dispatch]);

  const desktop = layout === "desktop";

  return (
    <LocationManager>
      <DiscoveryLoader />
      <div className={`shell layout-${layout}`} data-layout={layout} data-color-scheme={scheme}>
        <a className="skip" href="#map">
          Skip to map
        </a>
        <a className="skip" href="#content">
          Skip to content
        </a>
        {desktop ? (
          <aside className="panel glass" aria-label="Context">
            <Wordmark />
            <GlobalSearchBar />
            <PrimaryNavigation />
            <ContextualContent />
          </aside>
        ) : (
          <div className="top-search glass">
            <Wordmark />
            <GlobalSearchBar />
          </div>
        )}
        <div className="stage">
          <GlobalMapView />
          <MapControls />
          {desktop ? null : <LiquidGlassBottomSheet><ContextualContent /></LiquidGlassBottomSheet>}
          {desktop ? null : <PrimaryNavigation />}
        </div>
        <LocationPermissionPrompt />
      </div>
    </LocationManager>
  );
}
