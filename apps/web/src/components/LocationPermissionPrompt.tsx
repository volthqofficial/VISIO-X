import { useAppState } from "../state/store.js";
import { useLocationRequest } from "./LocationManager.js";

export function LocationPermissionPrompt() {
  const state = useAppState();
  const request = useLocationRequest();
  if (state.locationPermission !== "UNKNOWN" || state.locationPromptDismissed) return null;
  return (
    <div className="permission-prompt glass" role="dialog" aria-labelledby="location-title" data-testid="location-prompt">
      <h2 id="location-title">Location</h2>
      <p>Local discovery uses this device. Search still works if you skip it.</p>
      <div className="prompt-actions">
        <button type="button" data-testid="location-allow" onClick={() => request()}>
          Enable location
        </button>
        <button type="button" data-testid="location-skip" onClick={() => request(true)}>
          Continue without location
        </button>
      </div>
    </div>
  );
}
