import { MockDataLabel } from "./MockDataLabel.js";
import { useAppState, useDispatch } from "../state/store.js";

export function DiscoveryFeed() {
  const state = useAppState();
  const dispatch = useDispatch();
  const contextLabel =
    state.discoveryContext === "LOCAL"
      ? "Near you"
      : state.discoveryContext === "GLOBAL"
        ? "Around the world"
        : state.discoveryContext === "SELECTED_LOCATION"
          ? "This place"
          : "Related to search";
  return (
    <section className="feed" aria-label="Discovery" data-testid="discovery-feed" data-context={state.discoveryContext}>
      <header className="feed-head">
        <h2>{contextLabel}</h2>
        {state.discoveryCards.some((card) => card.isMock) ? <MockDataLabel /> : null}
      </header>
      <ul>
        {state.discoveryCards.map((card) => (
          <li key={card.id}>
            <button
              type="button"
              onClick={() => {
                if (!card.location || !card.placeId) return;
                dispatch({
                  type: "select",
                  entity: {
                    id: card.placeId,
                    title: card.title,
                    summary: card.summary,
                    location: card.location,
                    isMock: card.isMock,
                  },
                });
              }}
            >
              <span>{card.title}</span>
              <small>{card.summary}</small>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
