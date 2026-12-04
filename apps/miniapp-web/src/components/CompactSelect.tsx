import { showCompactDialog } from "../lib/compactDialog";

export function CompactSelect({ id, title, value, options, onChange }: {
  id: string;
  title: string;
  value: string;
  options: { value: string; label: string }[];
  onChange: (value: string) => void;
}) {
  if (typeof HTMLDialogElement === "undefined" || !HTMLDialogElement.prototype.showModal) {
    return <select id={id} value={value} onChange={(event) => onChange(event.target.value)}>
      {options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
    </select>;
  }
  return (
    <button id={id} type="button" className="compact-select design-action" aria-haspopup="dialog"
      onClick={async () => {
        const choice = await showCompactDialog(title, options.map((option, index) => ({
          id: String(index), label: option.label, selected: option.value === value,
        })), { list: true, cancelLabel: "Скасувати" });
        if (choice != null) onChange(options[Number(choice)].value);
      }}>
      <span>{options.find((option) => option.value === value)?.label}</span>
      <span aria-hidden="true">⌄</span>
    </button>
  );
}
