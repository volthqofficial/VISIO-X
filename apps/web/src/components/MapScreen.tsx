import { useEffect, type ComponentType, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import type { LayoutMode } from "../layout/useLayout.js";
import type { SheetPosition } from "../state/model.js";
import { useAppState, useDispatch } from "../state/store.js";
import type { ColorScheme } from "../theme/theme.js";

type DragHandleProps = {
  position: SheetPosition;
  onKeyStep: (next: SheetPosition) => void;
  onPointerDown: (event: ReactPointerEvent<HTMLButtonElement>) => void;
};

export type ShellParts = {
  DiscoveryLoader: ComponentType;
  GlobalMapView: ComponentType;
  GlobalSearchBar: ComponentType;
  LiquidGlassBottomSheet: ComponentType<{ children: ReactNode; DragHandle: ComponentType<DragHandleProps> }>;
  LocationManager: ComponentType<{ children: ReactNode }>;
  LocationPermissionPrompt: ComponentType;
  MapControls: ComponentType<{ LayerSelector: ComponentType }>;
  MapLayerSelector: ComponentType;
  PrimaryNavigation: ComponentType;
  ContextualContent: ComponentType<{
    DiscoveryFeed: ComponentType;
    SearchResults: ComponentType;
    PlaceDetail: ComponentType;
    StatusNotice: ComponentType;
  }>;
  Wordmark: ComponentType;
  BottomSheetDragHandle: ComponentType<DragHandleProps>;
  DiscoveryFeed: ComponentType;
  SearchResults: ComponentType;
  PlaceDetailPanel: ComponentType;
  StatusNotice: ComponentType;
};

export function MapScreen({
  parts,
  layout,
  scheme,
}: {
  parts: ShellParts;
  layout: LayoutMode;
  scheme: ColorScheme;
}) {
  const state = useAppState();
  const dispatch = useDispatch();
  const {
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
  } = parts;

  useEffect(() => {
    document.body.dataset.view = state.activeSection;
  }, [state.activeSection]);

  useEffect(() => {
    const onOffline = () => dispatch({ type: "status", status: "offline", message: "You appear to be offline." });
    window.addEventListener("offline", onOffline);
    return () => window.removeEventListener("offline", onOffline);
  }, [dispatch]);

  const desktop = layout === "desktop";
  const views = (
    <ContextualContent
      DiscoveryFeed={DiscoveryFeed}
      SearchResults={SearchResults}
      PlaceDetail={PlaceDetailPanel}
      StatusNotice={StatusNotice}
    />
  );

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
            {views}
          </aside>
        ) : (
          <div className="top-search glass">
            <Wordmark />
            <GlobalSearchBar />
          </div>
        )}
        <div className="stage">
          <GlobalMapView />
          <MapControls LayerSelector={MapLayerSelector} />
          {desktop ? null : (
            <LiquidGlassBottomSheet DragHandle={BottomSheetDragHandle}>{views}</LiquidGlassBottomSheet>
          )}
          {desktop ? null : <PrimaryNavigation />}
        </div>
        <LocationPermissionPrompt />
      </div>
    </LocationManager>
  );
}
