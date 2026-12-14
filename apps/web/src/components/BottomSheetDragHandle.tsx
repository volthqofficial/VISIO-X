import type { PointerEvent as ReactPointerEvent } from "react";
import type { SheetPosition } from "../state/model.js";

const ORDER: SheetPosition[] = ["COLLAPSED", "HALF", "EXPANDED"];

export function BottomSheetDragHandle({
  position,
  onKeyStep,
  onPointerDown,
}: {
  position: SheetPosition;
  onKeyStep: (next: SheetPosition) => void;
  onPointerDown: (event: ReactPointerEvent<HTMLButtonElement>) => void;
}) {
  const index = ORDER.indexOf(position);
  return (
    <button
      type="button"
      className="sheet-handle"
      data-testid="sheet-handle"
      aria-label="Drag place sheet"
      role="slider"
      aria-valuemin={0}
      aria-valuemax={2}
      aria-valuenow={index}
      aria-valuetext={position}
      onPointerDown={onPointerDown}
      onKeyDown={(event) => {
        if (event.key === "ArrowUp" || event.key === "ArrowRight") {
          event.preventDefault();
          onKeyStep(ORDER[Math.min(ORDER.length - 1, index + 1)] ?? "EXPANDED");
        }
        if (event.key === "ArrowDown" || event.key === "ArrowLeft") {
          event.preventDefault();
          onKeyStep(ORDER[Math.max(0, index - 1)] ?? "COLLAPSED");
        }
      }}
    >
      <span className="handle-bar" />
    </button>
  );
}
