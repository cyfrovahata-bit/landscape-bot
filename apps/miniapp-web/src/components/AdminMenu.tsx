import { useEffect, useRef, useState } from "react";
import { BackdatedEntryToggle } from "./BackdatedEntryToggle";

type Props = {
  backdatedEntryEnabled: boolean;
  onBackdatedChange: (enabled: boolean) => Promise<void>;
  newDesign: boolean;
  onDesignChange: () => void;
  onCalendar: () => void;
  onMap: () => void;
};

export function AdminMenu({ backdatedEntryEnabled, onBackdatedChange, newDesign, onDesignChange, onCalendar, onMap }: Props) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    function outside(event: PointerEvent) {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    }
    function escape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
        trigger.current?.focus();
      }
    }
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);
  function navigate(action: () => void) {
    setOpen(false);
    action();
  }
  return <div className="admin-menu" ref={root}>
    <button ref={trigger} className="theme-toggle theme-icon-button" type="button"
      aria-label="Меню адміністратора" aria-expanded={open} aria-controls="admin-menu-panel" onClick={() => setOpen(!open)}>
      <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
        <path d="M4 6h16M4 12h16M4 18h16" />
      </svg>
    </button>
    <div id="admin-menu-panel" className="admin-menu-panel" hidden={!open}>
      <div className="admin-menu-heading">Меню адміністратора</div>
      <button className="theme-toggle admin-menu-row" type="button" onClick={() => navigate(onCalendar)}>
        <span className="admin-feature-icon" aria-hidden="true"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 11h18m-13 4h2m4 0h2"/></svg></span>
        <span>Календар</span><span className="admin-menu-chevron" aria-hidden="true">›</span>
      </button>
      <button className="theme-toggle admin-menu-row" type="button" onClick={() => navigate(onMap)}>
        <span className="admin-feature-icon" aria-hidden="true"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3V6Zm6-3v15m6-12v15"/></svg></span>
        <span>Карта об’єктів <small>Скоро</small></span><span className="admin-menu-chevron" aria-hidden="true">›</span>
      </button>
      <div className="admin-menu-divider" />
      <BackdatedEntryToggle enabled={backdatedEntryEnabled} onChange={onBackdatedChange} />
      <button className="theme-toggle admin-feature-toggle admin-menu-row" type="button" role="switch"
        aria-label="Новий стиль" aria-checked={newDesign} onClick={onDesignChange}>
        <span className="admin-feature-icon" aria-hidden="true"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="m12 3 2.5 6.5L21 12l-6.5 2.5L12 21l-2.5-6.5L3 12l6.5-2.5L12 3Z"/></svg></span>
        <span className="admin-feature-label"><span>Новий стиль</span><span className="admin-feature-status">{newDesign ? "Увімкнено" : "Вимкнено"}</span></span>
        <span className="theme-toggle-track" aria-hidden="true"><span /></span>
      </button>
    </div>
  </div>;
}
