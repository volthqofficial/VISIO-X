import { useEffect, useState } from "react";
import { ApiError, fetchPlace, type Place } from "../api/client.js";
import { useAppState } from "../state/store.js";
import { MockDataLabel } from "./MockDataLabel.js";
import { RoutePreview } from "./RoutePreview.js";

export function PlaceDetailPanel() {
  const state = useAppState();
  const selected = state.selectedEntity;
  const [place, setPlace] = useState<Place | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!selected) return;
    let cancelled = false;
    fetchPlace(selected.id)
      .then((body) => {
        if (!cancelled) {
          setPlace(body);
          setMessage(null);
        }
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        setPlace(null);
        setMessage(error instanceof ApiError || error instanceof Error ? error.message : "Place unavailable.");
      });
    return () => {
      cancelled = true;
    };
  }, [selected]);

  if (!selected) return null;
  const mock = place?.provenance.is_mock ?? selected.isMock;
  return (
    <article className="place-detail" data-testid="place-detail" aria-label={selected.title}>
      <header className="feed-head">
        <h2>{place?.name ?? selected.title}</h2>
        {mock ? <MockDataLabel /> : null}
      </header>
      <p>{place?.summary ?? selected.summary ?? selected.subtitle}</p>
      {place?.address ? <p>{place.address}</p> : null}
      {message ? <p role="status">{message}</p> : null}
      <RoutePreview />
    </article>
  );
}
