import { useEffect, useState } from "react";
import { MainButton } from "../components/MainButton";
import { BackRow } from "../components/BackRow";
import { RoadIcon } from "../components/RoadIcon";
import { api, type Car } from "../lib/api";
import { useTelegramBackButton } from "../lib/telegram";

type AdminCar = Car & { fuelLitersPer100Km: number | null };

export function Cars({ onBack }: { onBack: () => void }) {
  const [cars, setCars] = useState<AdminCar[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [rate, setRate] = useState("");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState("");
  const car = cars.find(c => c.id === selected);
  function load() {
    setLoading(true); setError("");
    api.get<AdminCar[]>("/api/admin/cars").then(setCars).catch(e => setError(e.message)).finally(() => setLoading(false));
  }
  useEffect(load, []);
  function back() { if (saving) return; if (selected) { setSelected(null); setError(""); } else onBack(); }
  useTelegramBackButton(back);
  function edit(c: AdminCar) { setSelected(c.id); setRate(c.fuelLitersPer100Km == null ? "" : String(Math.round(c.fuelLitersPer100Km * 100) / 100)); setError(""); setSaved(""); }
  async function save() {
    if (saving || !car) return;
    const raw = rate.trim().replace(",", ".");
    const number = raw === "" ? null : Number(raw);
    if (number !== null && (!/^\d+(\.\d{1,2})?$/.test(raw) || number <= 0 || number > 1000)) { setError("Введіть додатне число, до двох знаків після коми."); return; }
    setSaving(true); setError("");
    try {
      const updated = await api.put<AdminCar>("/api/admin/cars/" + encodeURIComponent(car.id) + "/fuel-rate", { fuelLitersPer100Km: number });
      setCars(rows => rows.map(c => c.id === updated.id ? updated : c)); setSaved(updated.name); setSelected(null);
    } catch (e) { setError((e as Error).message); }
    finally { setSaving(false); }
  }
  const visible = cars.filter(c => (c.name + " " + (c.plate ?? "")).toLocaleLowerCase("uk-UA").includes(search.trim().toLocaleLowerCase("uk-UA")));
  return <div>
    <BackRow onBack={back} />
    <div className="header"><h1>{car ? "Налаштування автомобіля" : "Автомобілі"}</h1></div>
    {error && <div className="empty-state" role="alert">{error}{!car && <button onClick={load}>Повторити</button>}</div>}
    {car ? <div className="list design-surface">
      <div className="cell"><span className="cell-icon"><RoadIcon name="car" legacy="🚙" /></span><span className="cell-title"><strong>{car.name}</strong>{car.plate && <span className="hint" style={{display:"block"}}>{car.plate}</span>}</span></div>
      <div className="field">
        <label htmlFor="fuel-rate">Середня витрата пального, л/100 км</label>
        <input id="fuel-rate" inputMode="decimal" placeholder="Наприклад, 8,5" value={rate} onChange={e => setRate(e.target.value)} disabled={saving} />
        <div className="hint">Залиште порожнім, якщо норму ще не визначено.</div>
      </div>
      <MainButton disabled={saving} onClick={save} text={saving ? "Зберігаємо…" : "Зберегти"} />
    </div> : <>
      <div className="hint" style={{padding:"0 12px"}}>Автомобілі з довідника «АВТО». {cars.length} авто</div>
      <div className="field"><input aria-label="Пошук автомобіля" placeholder="Пошук за назвою або номером" value={search} onChange={e => setSearch(e.target.value)} /></div>
      {saved && <div className="hint" role="status">✓ Збережено: {saved}</div>}
      {loading ? <div className="empty-state">Завантаження…</div> : !visible.length && !error ? <div className="empty-state">Автомобілів не знайдено</div> : <div className="list">{visible.map(c => <button type="button" key={c.id} className="cell" onClick={() => edit(c)}>
        <span className="cell-title"><strong>{c.name}</strong><span className="hint" style={{display:"block"}}>{[c.plate, !c.active ? "Неактивний" : ""].filter(Boolean).join(" · ")}</span></span>
        <span style={{textAlign:"right", flexShrink:0}}><strong>{c.fuelLitersPer100Km == null ? "—" : new Intl.NumberFormat("uk-UA", {maximumFractionDigits:2}).format(c.fuelLitersPer100Km)}</strong><span className="hint" style={{display:"block"}}>{c.fuelLitersPer100Km == null ? "Не задано" : "л/100 км"} ›</span></span>
      </button>)}</div>}
    </>}
  </div>;
}
