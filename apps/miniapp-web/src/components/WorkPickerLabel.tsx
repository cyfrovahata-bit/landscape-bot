import type { Work } from "../lib/api";

export function WorkPickerText({ name, description, unit }: { name: string; description?: string | null; unit?: string | null }) {
  const detail = description?.trim();
  const unitLabel = unit?.trim();

  return (
    <>
      {unitLabel ? `${name}, ${unitLabel}` : name}
      {detail && <span className="work-picker-description">({detail})</span>}
    </>
  );
}

export function WorkPickerLabel({ work, checked }: { work: Work; checked: boolean }) {
  return (
    <span className="work-picker-label">
      <span className={`checkbox ${checked ? "checked" : ""}`} aria-hidden="true">{checked ? "✓" : ""}</span>
      <span className="work-picker-text">
        <WorkPickerText name={work.name} description={work.description} unit={work.unit} />
      </span>
    </span>
  );
}
