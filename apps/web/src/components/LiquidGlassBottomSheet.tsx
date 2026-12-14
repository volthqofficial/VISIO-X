import { useEffect, useRef, useState, type ComponentType, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import { motion, stepMotion } from "@visiox/design-tokens";
import type { SheetPosition } from "../state/model.js";
import { useAppState, useDispatch } from "../state/store.js";

type DragHandleProps = {
  position: SheetPosition;
  onKeyStep: (next: SheetPosition) => void;
  onPointerDown: (event: ReactPointerEvent<HTMLButtonElement>) => void;
};

const ORDER: SheetPosition[] = ["COLLAPSED", "HALF", "EXPANDED"];

function heightFor(position: SheetPosition, viewport: number): number {
  if (position === "COLLAPSED") return 132;
  if (position === "HALF") return Math.round(viewport * 0.46);
  return Math.round(viewport * 0.86);
}

function nearest(height: number, viewport: number): SheetPosition {
  let best: SheetPosition = "COLLAPSED";
  let distance = Number.POSITIVE_INFINITY;
  for (const position of ORDER) {
    const delta = Math.abs(heightFor(position, viewport) - height);
    if (delta < distance) {
      distance = delta;
      best = position;
    }
  }
  return best;
}

export function LiquidGlassBottomSheet({
  children,
  DragHandle,
}: {
  children: ReactNode;
  DragHandle: ComponentType<DragHandleProps>;
}) {
  const state = useAppState();
  const dispatch = useDispatch();
  const [height, setHeight] = useState(132);
  const heightRef = useRef(132);
  const velocityRef = useRef(0);
  const targetRef = useRef(132);
  const draggingRef = useRef(false);
  const framesRef = useRef<number[]>([]);
  const loopRef = useRef(false);
  const viewportRef = useRef(window.innerHeight);

  useEffect(() => {
    window.__visioxSheetFrames = framesRef.current;
  }, []);

  useEffect(() => {
    const onResize = () => {
      viewportRef.current = window.innerHeight;
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  useEffect(() => {
    viewportRef.current = window.innerHeight;
    targetRef.current = heightFor(state.bottomSheetPosition, viewportRef.current);
    startLoop();
  }, [state.bottomSheetPosition]);

  function startLoop() {
    if (loopRef.current) return;
    loopRef.current = true;
    let last = performance.now();
    const tick = (now: number) => {
      const elapsed = now - last;
      framesRef.current.push(elapsed);
      if (framesRef.current.length > 300) framesRef.current.splice(0, framesRef.current.length - 300);
      last = now;
      if (!draggingRef.current) {
        const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        const next = stepMotion(
          { position: heightRef.current, velocity: velocityRef.current },
          targetRef.current,
          elapsed / 1000,
          motion.sheetDetent,
          reduced,
        );
        heightRef.current = next.position;
        velocityRef.current = next.velocity;
        setHeight(next.position);
        const settled = Math.abs(next.position - targetRef.current) < 0.6 && Math.abs(next.velocity) < 8;
        if (settled) {
          heightRef.current = targetRef.current;
          velocityRef.current = 0;
          setHeight(targetRef.current);
          loopRef.current = false;
          return;
        }
      }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  function goTo(position: SheetPosition) {
    targetRef.current = heightFor(position, viewportRef.current);
    dispatch({ type: "sheet", position });
    startLoop();
  }

  function onPointerDown(event: ReactPointerEvent<HTMLButtonElement>) {
    if (event.button !== 0) return;
    draggingRef.current = true;
    const originY = event.clientY;
    const originHeight = heightRef.current;
    let lastTime = performance.now();
    const move = (pointer: MouseEvent) => {
      if (!draggingRef.current) return;
      const next = Math.min(
        heightFor("EXPANDED", viewportRef.current),
        Math.max(96, originHeight + (originY - pointer.clientY)),
      );
      const now = performance.now();
      const dt = Math.max(now - lastTime, 1);
      velocityRef.current = ((next - heightRef.current) / dt) * 1000;
      lastTime = now;
      heightRef.current = next;
      targetRef.current = next;
      setHeight(next);
    };
    const up = () => {
      if (!draggingRef.current) return;
      draggingRef.current = false;
      window.removeEventListener("pointermove", move);
      window.removeEventListener("mousemove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("mouseup", up);
      window.removeEventListener("pointercancel", up);
      const position = nearest(heightRef.current, viewportRef.current);
      targetRef.current = heightFor(position, viewportRef.current);
      dispatch({ type: "sheet", position });
      startLoop();
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("mousemove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("mouseup", up);
    window.addEventListener("pointercancel", up);
    startLoop();
  }

  return (
    <section
      className="sheet glass"
      data-testid="sheet"
      data-position={state.bottomSheetPosition}
      data-height={Math.round(height)}
      style={{ height }}
      aria-label="Place content"
    >
      <DragHandle position={state.bottomSheetPosition} onKeyStep={goTo} onPointerDown={onPointerDown} />
      <div className="sheet-detents" role="group" aria-label="Sheet position">
        {ORDER.map((position) => (
          <button
            key={position}
            type="button"
            data-testid={`detent-${position}`}
            aria-pressed={state.bottomSheetPosition === position}
            onClick={() => goTo(position)}
          >
            {position === "COLLAPSED" ? "Collapsed" : position === "HALF" ? "Half" : "Expanded"}
          </button>
        ))}
      </div>
      <div className="sheet-body">{children}</div>
    </section>
  );
}
