import type { Work } from "../lib/api";

export function WorkPickerText({ name, description }: { name: string; description?: string | null }) {
  const suffix = name.match(/\s+(\((?:[^()]|\([^()]*\))+\))$/);
  const title = suffix ? name.slice(0, suffix.index) : name;

  return (
    <>
      {title}
      {suffix && <span className="work-picker-description">{suffix[1]}</span>}
      {description && <span className="work-picker-description">{description}</span>}
    </>
  );
}

export function WorkPickerLabel({ work, checked }: { work: Work; checked: boolean }) {
  return (
    <span className="work-picker-label">
      <span className={`checkbox ${checked ? "checked" : ""}`} aria-hidden="true">{checked ? "✓" : ""}</span>
      <span className="work-picker-text">
        <WorkPickerText name={work.name} description={work.description} />
      </span>
    </span>
  );
}
