import { useEffect, useState } from "react";
import { fetchLayers, type LayerCollection } from "../api/client.js";
import { EARTHQUAKE_LAYER_ID } from "../state/model.js";
import { useAppState, useDispatch } from "../state/store.js";

export function MapLayerSelector() {
  const state = useAppState();
  const dispatch = useDispatch();
  const [open, setOpen] = useState(false);
  const [layers, setLayers] = useState<LayerCollection["layers"]>([]);

  useEffect(() => {
    let cancelled = false;
    fetchLayers()
      .then((body) => {
        if (!cancelled) setLayers(body.layers);
      })
      .catch(() => {
        if (!cancelled) setLayers([]);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const quakesOn = state.activeLayers.includes(EARTHQUAKE_LAYER_ID);

  return (
    <div className="layer-selector">
      <button
        type="button"
        data-testid="layers-button"
        aria-expanded={open}
        aria-controls="layer-panel"
        onClick={() => setOpen((value) => !value)}
      >
        Layers
      </button>
      {open ? (
        <div id="layer-panel" className="layer-panel glass" role="group" aria-label="Map layers">
          <p data-testid="dev-basemap-note">
            Development basemap. Production uses self-hosted Protomaps PMTiles.
          </p>
          <ul>
            {layers.map((layer) => (
              <li key={layer.id}>
                {layer.kind === "geojson" ? (
                  <button
                    type="button"
                    data-testid={`layer-${layer.id}`}
                    aria-pressed={quakesOn}
                    onClick={() => dispatch({ type: "toggle-layer", id: layer.id })}
                  >
                    {layer.title}
                  </button>
                ) : (
                  <span>{layer.title}</span>
                )}
                <small>{layer.attribution}</small>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
