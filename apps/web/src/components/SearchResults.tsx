import { MockDataLabel } from "./MockDataLabel.js";
import { useAppState, useDispatch } from "../state/store.js";

export function SearchResults() {
  const state = useAppState();
  const dispatch = useDispatch();
  return (
    <section aria-label="Search results" data-testid="search-results">
      <header className="feed-head">
        <h2>Results</h2>
        {state.searchResults.some((hit) => hit.isMock) || state.searchResults.length === 0 ? <MockDataLabel /> : null}
      </header>
      <ul role="listbox" aria-label="Matching places">
        {state.searchResults.map((hit) => {
          const selected = state.selectedEntity?.id === hit.id;
          return (
            <li key={hit.id}>
              <button
                type="button"
                role="option"
                data-testid="search-result"
                aria-selected={selected}
                onClick={() => {
                  if (!hit.location) return;
                  dispatch({
                    type: "select",
                    entity: {
                      id: hit.id,
                      title: hit.title,
                      subtitle: hit.subtitle,
                      location: hit.location,
                      isMock: hit.isMock,
                    },
                  });
                }}
              >
                <span>{hit.title}</span>
                {hit.subtitle ? <small>{hit.subtitle}</small> : null}
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
