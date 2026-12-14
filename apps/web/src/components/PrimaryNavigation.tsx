import type { Section } from "../state/model.js";
import { useAppState, useDispatch } from "../state/store.js";

const SECTIONS: { id: Section; label: string }[] = [
  { id: "MAP", label: "MAP" },
  { id: "MARKETPLACE", label: "MARKETPLACE" },
  { id: "SERVICES", label: "SERVICES" },
  { id: "YOU", label: "YOU" },
];

export function PrimaryNavigation() {
  const state = useAppState();
  const dispatch = useDispatch();
  return (
    <nav className="primary-nav" aria-label="Primary" data-testid="primary-nav">
      {SECTIONS.map((section) => (
        <button
          key={section.id}
          type="button"
          data-testid={`nav-${section.id}`}
          aria-current={state.activeSection === section.id ? "page" : undefined}
          onClick={() => dispatch({ type: "section", section: section.id })}
        >
          {section.label}
        </button>
      ))}
    </nav>
  );
}
