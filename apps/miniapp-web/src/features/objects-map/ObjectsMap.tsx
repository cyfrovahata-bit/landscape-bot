import { useEffect, useMemo, useState } from "react";
import { api } from "../../lib/api";
import { confirmDialog, useTelegramBackButton } from "../../lib/telegram";
import { CompactSelect } from "../../components/CompactSelect";
import { RoadIcon } from "../../components/RoadIcon";
import { MapCanvas } from "./MapCanvas";
import { directionsUrl, filterObjects, groupName, hasPoint, parseCoordinates, type MapResponse, type Coordinates } from "./model";
import "./objects-map.css";

export function ObjectsMap({ onBack }: {onBack: () => void}) {
  useTelegramBackButton(onBack);
  const [data, setData] = useState<MapResponse | null>(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [search, setSearch] = useState("");
  const [group, setGroup] = useState("");
  const [status, setStatus] = useState("all");
  const [selected, setSelected] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [lat, setLat] = useState("");
  const [lng, setLng] = useState("");
  const [saving, setSaving] = useState(false);
  const [actionError, setActionError] = useState("");
  useEffect(() => {
    let active = true; setError("");
    api.get<MapResponse>("/api/objects-map").then(r => { if (active) setData(r); })
      .catch(e => { if (active) setError(e.message); });
    return () => { active = false; };
  }, [attempt]);
  const objects = data?.objects;
  const groups = useMemo(() => [...new Set((objects ?? []).map(groupName))].sort((a,b) => a.localeCompare(b,"uk")), [objects]);
  const visible = useMemo(() => filterObjects(objects ?? [], search, group, status), [objects, search, group, status]);
  const object = visible.find(o => o.id === selected);
  const draft = useMemo(() => parseCoordinates(lat, lng), [lat,lng]);
  const located = (objects ?? []).filter(hasPoint).length;
  function choose(id: string) {
    if (saving || editing) return;
    setSelected(id); setActionError("");
  }
  function point(p: Coordinates) { if (saving) return; setLat(String(p.latitude)); setLng(String(p.longitude)); }
  function startEdit() {
    if (!object) return;
    setLat(object.latitude?.toString() ?? ""); setLng(object.longitude?.toString() ?? "");
    setEditing(true); setActionError("");
  }
  function changedFilter(callback: () => void) { if (!editing && !saving) { callback(); setSelected(null); } }
  async function save(remove = false) {
    if (!object || saving || (!remove && !draft)) return;
    setSaving(true); setActionError("");
    try {
      if (remove && !(await confirmDialog("Видалити точку з карти? Сам об’єкт залишиться в довіднику."))) return;
      const url = "/api/objects-map/" + encodeURIComponent(object.id);
      const value = remove ? await api.del<{latitude:null;longitude:null}>(url) : await api.put<Coordinates>(url, draft);
      setData(prev => prev && ({...prev, objects: prev.objects.map(o => o.id === object.id ? {...o,...value} : o)}));
      setEditing(false);
    } catch (e) { setActionError((e as Error).message); }
    finally { setSaving(false); }
  }
  return <section className="trip-calendar design-controls objects-map">
    <header className="calendar-heading"><h1><RoadIcon name="pin" legacy="📍"/> Карта об’єктів</h1><button className="chip design-action" disabled={saving} onClick={onBack}>До меню</button></header>
    {error && <div className="empty-state" role="alert">{error} <button className="chip design-action" onClick={() => setAttempt(n=>n+1)}>Повторити</button></div>}
    {!data && !error && <p className="hint" role="status">Завантаження об’єктів…</p>}
    {data && <>
      <div className="calendar-period"><span>На карті <strong>{located}</strong> із {data.objects.length}</span><span className="badge warn">Без точки: {data.objects.length-located}</span></div>
      <input className="search-box" aria-label="Пошук об’єкта" placeholder="Знайти об’єкт або групу" value={search} disabled={editing || saving} onChange={e=>changedFilter(()=>setSearch(e.target.value))}/>
      <div className="field"><label htmlFor="map-group">Група об’єктів</label><CompactSelect id="map-group" title="Група об’єктів" value={group} onChange={v=>changedFilter(()=>setGroup(v))} options={[{value:"",label:"Усі групи"},...groups.map(g=>({value:g,label:g}))]}/></div>
      <div className="calendar-views" role="group" aria-label="Фільтр розташування">
        {[["all","Усі"],["located","На карті"],["missing","Без точки"]].map(([key,label])=><button key={key} disabled={editing || saving} className={`chip design-action ${status===key?"selected":""}`} aria-pressed={status===key} onClick={()=>changedFilter(()=>setStatus(key))}>{label}</button>)}
      </div>
      {data.config ? <MapCanvas config={data.config} objects={visible} selected={selected} draft={draft} editing={editing} onSelect={choose} onPoint={point}/>
        : <div className="empty-state design-surface"><RoadIcon name="pin" legacy="📍"/> Google Maps ще не підключено. Список і координати доступні.</div>}
      {object && <div className="list objects-map-detail">
        <div className="cell"><span className="cell-title"><strong>{object.name}</strong><span className="cell-sub">{groupName(object)}</span></span><span className={`badge ${hasPoint(object)?"ok":"warn"}`}>{hasPoint(object)?"Є точка":"Без точки"}</span></div>
        {editing ? <div className="objects-map-form">
          <p className="hint">{data.config?"Натисніть на карту або введіть координати вручну.":"Введіть координати вручну."}</p>
          <div className="grid-2"><div className="field"><label htmlFor="map-lat">Широта</label><input id="map-lat" inputMode="decimal" value={lat} onChange={e=>setLat(e.target.value)}/></div><div className="field"><label htmlFor="map-lng">Довгота</label><input id="map-lng" inputMode="decimal" value={lng} onChange={e=>setLng(e.target.value)}/></div></div>
          <div className="objects-map-actions"><button className="chip design-action" disabled={saving} onClick={()=>setEditing(false)}>Скасувати</button><button className="chip design-action selected" disabled={!draft||saving} onClick={()=>void save()}>{saving?"Зберігаємо…":"Зберегти точку"}</button></div>
        </div> : <div className="objects-map-form">
          {hasPoint(object) && <p className="hint">{object.latitude.toFixed(6)}, {object.longitude.toFixed(6)}</p>}
          <div className="objects-map-actions">
            {hasPoint(object) && <a className="chip design-action selected" href={directionsUrl(object)} target="_blank" rel="noopener noreferrer"><RoadIcon name="car" legacy="🚗"/> Маршрут</a>}
            <button className="chip design-action" disabled={saving} onClick={startEdit}><RoadIcon name="edit" legacy="✏️"/> {hasPoint(object)?"Змінити точку":"Додати точку"}</button>
            {hasPoint(object) && <button className="chip design-action calendar-delete" disabled={saving} onClick={()=>void save(true)}><RoadIcon name="trash" legacy="🗑"/> Видалити точку</button>}
          </div>
        </div>}
        {actionError && <p role="alert" className="hint">{actionError}</p>}
      </div>}
      <p className="hint">Об’єктів за фільтром: {visible.length}</p>
      {visible.length ? <div className="list">{visible.map(o=><button className={`cell ${selected===o.id?"selected":""}`} aria-pressed={selected===o.id} key={o.id} disabled={editing||saving} onClick={()=>choose(o.id)}>
        <span className="cell-title"><RoadIcon name="pin" legacy="📍"/> {o.name}<span className="cell-sub">{groupName(o)}</span></span><span className={`badge ${hasPoint(o)?"ok":"warn"}`}>{hasPoint(o)?"Є точка":"Без точки"}</span></button>)}</div> : <div className="empty-state">Об’єкти не знайдено.</div>}
    </>}
  </section>;
}
