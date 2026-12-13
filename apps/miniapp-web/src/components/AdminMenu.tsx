import { useEffect, useRef, useState } from "react";
import { BackdatedEntryToggle } from "./BackdatedEntryToggle";

type Props = {
  backdatedEntryEnabled: boolean;
  onBackdatedChange: (enabled: boolean) => Promise<void>;
  newDesign: boolean;
  onDesignChange: (enabled: boolean) => Promise<void>;
  onCalendar: () => void;
  onMap: () => void;
  onCars: () => void;
  onUsers: () => void;
  onMileage: () => void;
};

export function AdminMenu({ backdatedEntryEnabled, onBackdatedChange, newDesign, onDesignChange, onCalendar, onMap, onCars, onMileage, onUsers }: Props) {
  const [open, setOpen] = useState(false);
  const [maintenance, setMaintenance] = useState(false);
  const [savingDesign, setSavingDesign] = useState(false);
  const [designError, setDesignError] = useState("");
  const headingTaps = useRef({ count: 0, at: 0 });
  function revealMaintenance() {
    const now = Date.now();
    const taps = headingTaps.current;
    taps.count = now - taps.at > 1500 ? 1 : taps.count + 1;
    taps.at = now;
    if (taps.count >= 5) { setMaintenance(true); taps.count = 0; }
  }
  async function toggleDesign() {
    if (savingDesign) return;
    setSavingDesign(true);
    setDesignError("");
    try { await onDesignChange(!newDesign); }
    catch (error) { setDesignError((error as Error).message); }
    finally { setSavingDesign(false); }
  }
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) { setMaintenance(false); headingTaps.current.count = 0; return; }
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
      <div className="admin-menu-heading" onClick={revealMaintenance}>Меню адміністратора</div>
      <button className="theme-toggle admin-menu-row" type="button" onClick={() => navigate(onCalendar)}>
        <span className="admin-feature-icon" aria-hidden="true"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 11h18m-13 4h2m4 0h2"/></svg></span>
        <span>Календар</span><span className="admin-menu-chevron" aria-hidden="true">›</span>
      </button>
      <button className="theme-toggle admin-menu-row" type="button" onClick={() => navigate(onMap)}>
        <span className="admin-feature-icon" aria-hidden="true"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3V6Zm6-3v15m6-12v15"/></svg></span>
        <span>Карта об’єктів</span><span className="admin-menu-chevron" aria-hidden="true">›</span>
      </button>
      <button className="theme-toggle admin-menu-row" type="button" onClick={() => navigate(onCars)}>
        <span className="admin-feature-icon" aria-hidden="true"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M5 17h14v-6l-2-5H7l-2 5v6Zm0-6h14M7 17v2m10-2v2M7 14h2m6 0h2"/></svg></span>
        <span>Автомобілі</span><span className="admin-menu-chevron" aria-hidden="true">›</span>
      </button>
      <button className="theme-toggle admin-menu-row" type="button" onClick={() => navigate(onMileage)}>
        <span className="admin-feature-icon" aria-hidden="true"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M4 17a8 8 0 1 1 16 0H4Zm8 0 3-5M7 10l1 1m8-1-1 1M12 7v1"/></svg></span>
        <span>Додатковий пробіг</span><span className="admin-menu-chevron" aria-hidden="true">›</span>
      </button>
      <button className="theme-toggle admin-menu-row" type="button" onClick={() => navigate(onUsers)}>
        <span className="admin-feature-icon" aria-hidden="true"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="8" r="3.5"/><path d="M4 20v-2a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v2"/></svg></span>
        <span>Користувачі</span><span className="admin-menu-chevron" aria-hidden="true">›</span>
      </button>
      <div className="admin-menu-divider" />
      <BackdatedEntryToggle enabled={backdatedEntryEnabled} onChange={onBackdatedChange} />
      {maintenance && <><button className="theme-toggle admin-feature-toggle admin-menu-row" type="button" role="switch"
        aria-label="Новий стиль для всіх" aria-checked={newDesign} disabled={savingDesign} onClick={() => void toggleDesign()}>
        <span className="admin-feature-icon" aria-hidden="true"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="m12 3 2.5 6.5L21 12l-6.5 2.5L12 21l-2.5-6.5L3 12l6.5-2.5L12 3Z"/></svg></span>
        <span className="admin-feature-label"><span>Новий стиль для всіх</span><span className="admin-feature-status">{savingDesign ? "Зберігаємо…" : newDesign ? "Увімкнено" : "Старий стиль"}</span></span>
        <span className="theme-toggle-track" aria-hidden="true"><span /></span>
      </button>{designError && <div role="alert" className="hint">{designError}</div>}</>}
    </div>
  </div>;
}
