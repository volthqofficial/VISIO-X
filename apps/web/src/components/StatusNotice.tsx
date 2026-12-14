import { useEffect } from "react";
import { useAppState } from "../state/store.js";

export function StatusNotice() {
  const state = useAppState();
  const label =
    state.status === "loading"
      ? "Loading"
      : state.status === "empty"
        ? "Empty"
        : state.status === "offline"
          ? "Offline"
          : state.status === "error"
            ? "Unavailable"
            : "";

  useEffect(() => {
    const announcer = document.getElementById("shell-announcer");
    if (!announcer) return;
    announcer.textContent = label ? `${label}. ${state.statusMessage ?? ""}`.trim() : "";
  }, [label, state.statusMessage]);

  if (state.status === "idle") return null;
  return (
    <p className={`status status-${state.status}`} data-testid="status" role="status">
      <span className="status-label">{label}</span>
      {state.statusMessage ? <span>{state.statusMessage}</span> : null}
    </p>
  );
}
