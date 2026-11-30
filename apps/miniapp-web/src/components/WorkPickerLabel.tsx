import type { Work } from "../lib/api";

export function WorkPickerLabel({ work, checked }: { work: Work; checked: boolean }) {
  return (
    <span className="work-picker-label">
      <span className={`checkbox ${checked ? "checked" : ""}`} aria-hidden="true">{checked ? "✓" : ""}</span>
      <span className="work-picker-text">
        {work.name}
        {work.description && <span className="work-picker-description">{work.description}</span>}
      </span>
    </span>
  );
}
