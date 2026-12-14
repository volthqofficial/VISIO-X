import { useEffect, useId, useRef } from "react";
import { ApiError, searchPlaces } from "../api/client.js";
import type { SearchHitView } from "../state/model.js";
import { useAppState, useDispatch } from "../state/store.js";

function toHit(hit: {
  id: string;
  title: string;
  subtitle?: string;
  location?: { lat: number; lon: number };
  provenance: { is_mock: boolean };
}): SearchHitView {
  return {
    id: hit.id,
    title: hit.title,
    subtitle: hit.subtitle,
    location: hit.location,
    isMock: hit.provenance.is_mock,
  };
}

export function GlobalSearchBar() {
  const state = useAppState();
  const dispatch = useDispatch();
  const listId = useId();
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (state.searchState !== "TYPING") return;
    const query = state.searchQuery.trim();
    if (!query) return;
    const timer = window.setTimeout(() => {
      dispatch({ type: "status", status: "loading", message: "Searching." });
      searchPlaces(query)
        .then((body) => {
          dispatch({
            type: "search-results",
            query,
            results: body.results.map(toHit),
          });
        })
        .catch((error: unknown) => {
          const offline = error instanceof ApiError && error.status === 0;
          dispatch({
            type: "status",
            status: offline ? "offline" : "error",
            message: error instanceof Error ? error.message : "Search failed.",
          });
        });
    }, 200);
    return () => window.clearTimeout(timer);
  }, [dispatch, state.searchQuery, state.searchState]);

  return (
    <form
      className="search"
      role="search"
      onSubmit={(event) => {
        event.preventDefault();
        inputRef.current?.focus();
      }}
    >
      <label className="sr-only" htmlFor="global-search">
        Search anywhere in the world
      </label>
      <input
        id="global-search"
        ref={inputRef}
        data-testid="search-input"
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={state.searchState === "RESULTS"}
        aria-controls={listId}
        placeholder="Search anywhere in the world"
        value={state.searchQuery}
        onFocus={() => dispatch({ type: "search-focus" })}
        onChange={(event) => dispatch({ type: "search-query", query: event.target.value })}
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            dispatch({ type: "search-clear" });
            event.currentTarget.blur();
          }
        }}
      />
      {state.searchQuery ? (
        <button type="button" onClick={() => dispatch({ type: "search-clear" })}>
          Clear
        </button>
      ) : null}
      <span id={listId} className="sr-only">
        Search results
      </span>
    </form>
  );
}
