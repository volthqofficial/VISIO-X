import { useAppState } from "../state/store.js";

export function StatusNotice() {
  const state = useAppState();
  if (state.status === "idle") return null;
  const label =
    state.status === "loading"
      ? "Loading"
      : state.status === "empty"
        ? "Empty"
        : state.status === "offline"
          ? "Offline"
          : "Unavailable";
  return (
    <p className={`status status-${state.status}`} data-testid="status" role="status">
      <span className="status-label">{label}</span>
      {state.statusMessage ? <span>{state.statusMessage}</span> : null}
    </p>
  );
}
