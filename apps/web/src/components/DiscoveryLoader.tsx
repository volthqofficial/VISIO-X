import { useEffect } from "react";
import { ApiError, fetchDiscovery } from "../api/client.js";
import { useAppState, useDispatch } from "../state/store.js";

export function DiscoveryLoader() {
  const state = useAppState();
  const dispatch = useDispatch();
  const placeId = state.selectedEntity?.id ?? "";
  const lat = state.userLocation?.lat;
  const lon = state.userLocation?.lon;

  useEffect(() => {
    if (state.searchState === "TYPING" || state.searchState === "RESULTS") return;
    if (state.searchState === "SELECTED") return;
    if (state.discoveryContext === "LOCAL" && (lat === undefined || lon === undefined)) return;
    const params = new URLSearchParams({ context: state.discoveryContext });
    if (state.discoveryContext === "LOCAL" && lat !== undefined && lon !== undefined) {
      params.set("lat", String(lat));
      params.set("lon", String(lon));
    }
    if (state.discoveryContext === "SELECTED_LOCATION" && placeId) params.set("place_id", placeId);
    let cancelled = false;
    dispatch({ type: "status", status: "loading", message: "Loading discovery." });
    fetchDiscovery(params)
      .then((body) => {
        if (cancelled) return;
        dispatch({
          type: "discovery",
          cards: body.cards.map((card) => ({
            id: card.id,
            title: card.title,
            summary: card.summary,
            placeId: card.place_id,
            location: card.location,
            isMock: card.provenance.is_mock,
          })),
        });
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        const offline = error instanceof ApiError && error.status === 0;
        dispatch({
          type: "status",
          status: offline ? "offline" : "error",
          message: error instanceof Error ? error.message : "Discovery unavailable.",
        });
      });
    return () => {
      cancelled = true;
    };
  }, [dispatch, lat, lon, placeId, state.discoveryContext, state.searchState]);

  return null;
}
