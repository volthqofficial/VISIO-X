import { useState } from "react";
import { ApiError, fetchRoutes } from "../api/client.js";

export function RoutePreview() {
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  return (
    <div className="route-preview" data-testid="route-preview">
      <button
        type="button"
        disabled={busy}
        onClick={() => {
          setBusy(true);
          fetchRoutes()
            .then(() => {
              setMessage("Routing returned an unexpected success body.");
            })
            .catch((error: unknown) => {
              setMessage(error instanceof ApiError || error instanceof Error ? error.message : "Routing unavailable.");
            })
            .finally(() => setBusy(false));
        }}
      >
        Preview route
      </button>
      {message ? (
        <p data-testid="route-message" role="status">
          {message}
        </p>
      ) : (
        <p>Routing is not connected. No line will be drawn.</p>
      )}
    </div>
  );
}
