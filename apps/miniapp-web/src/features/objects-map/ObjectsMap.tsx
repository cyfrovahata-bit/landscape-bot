import { WeatherPanel } from "../weather/WeatherPanel";
import { todayISO } from "../../lib/date";
import { useEffect, useMemo, useRef, useState } from "react";
import { api } from "../../lib/api";
import { confirmDialog, useTelegramBackButton } from "../../lib/telegram";
import { CompactSelect } from "../../components/CompactSelect";
import { RoadIcon } from "../../components/RoadIcon";
import { MapCanvas } from "./MapCanvas";
import { directionsUrl, filterObjects, groupName, hasPoint, parseCoordinates, type MapResponse, type Coordinates, type MapObject } from "./model";
import "./objects-map.css";

type Mode = "manual" | "map" | "details";
const emptyObjects: MapObject[] = [];

export function ObjectsMap({ onBack }: {onBack: () => void}) {
  const [data, setData] = useState<MapResponse | null>(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [search, setSearch] = useState("");
  const [group, setGroup] = useState("");
  const [status, setStatus] = useState("all");
  const [selected, setSelected] = useState<string | null>(null);
  const [focus, setFocus] = useState<string | null>(null);
  const [focusToken, setFocusToken] = useState(0);
  const [mode, setMode] = useState<Mode | null>(null);
  const [lat, setLat] = useState("");
  const [lng, setLng] = useState("");
  const [address, setAddress] = useState("");
  const [notes, setNotes] = useState("");
  const [query, setQuery] = useState("");
  const [searchAddress, setSearchAddress] = useState("");
  const [searchToken, setSearchToken] = useState(0);
  const [saving, setSaving] = useState(false);
  const [actionError, setActionError] = useState("");
  const mapTop = useRef<HTMLDivElement>(null);
  const cards = useRef<Record<string, HTMLDivElement | null>>({});
  function back() { if (saving) return; if (mode) { setMode(null); return; } onBack(); }
  useTelegramBackButton(back);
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
  const editObjects = useMemo(() => object && hasPoint(object) ? [object] : emptyObjects, [object]);
  const draft = useMemo(() => parseCoordinates(lat, lng), [lat,lng]);
  const located = (objects ?? []).filter(hasPoint).length;
  function choose(id: string, scroll = false) {
    if (saving || mode) return;
    setSelected(previous=> scroll || previous!==id ? id : null); setActionError("");
    if (scroll) requestAnimationFrame(()=>cards.current[id]?.scrollIntoView({behavior:"smooth",block:"center"}));
  }
  function point(p: Coordinates) { if (saving) return; setLat(String(p.latitude)); setLng(String(p.longitude)); }
  function startEdit(next: Mode) {
    if (!object) return;
    setLat(object.latitude?.toString() ?? ""); setLng(object.longitude?.toString() ?? "");
    setAddress(object.streetAddress ?? ""); setNotes(object.notes ?? "");
    setQuery(object.streetAddress || object.name + " " + groupName(object)); setSearchAddress("");
    setMode(next); setActionError("");
  }
  function showPoint(id:string) {
    setFocus(id); setFocusToken(n=>n+1);
    mapTop.current?.scrollIntoView({behavior:"smooth",block:"start"});
  }
  function changedFilter(callback: () => void) { if (!mode && !saving) { callback(); setSelected(null); setFocus(null); } }
  async function save(remove = false) {
    if (!object || saving || (!remove && mode !== "details" && !draft)) return;
    setSaving(true); setActionError("");
    try {
      if (remove && !(await confirmDialog("Видалити координати? Адреса, примітки та сам об’єкт залишаться."))) return;
      const url = "/api/objects-map/" + encodeURIComponent(object.id);
      const coords = mode === "details" ? {latitude: object.latitude, longitude: object.longitude} : draft;
      const value = remove ? await api.del<{latitude:null;longitude:null}>(url)
        : await api.put<Partial<MapObject>>(url, {...coords, streetAddress:address, notes});
      setData(prev => prev && ({...prev, objects: prev.objects.map(o => o.id === object.id ? {...o,...value} : o)}));
      setMode(null);
    } catch (e) { setActionError((e as Error).message); }
    finally { setSaving(false); }
  }
  return <section className="trip-calendar design-controls objects-map">
    <header className="calendar-heading"><h1><RoadIcon name="pin" legacy="📍"/> Карта об’єктів</h1><button className="chip design-action" disabled={saving} onClick={back}>До меню</button></header>
    {error && <div className="empty-state" role="alert">{error} <button className="chip design-action" onClick={() => setAttempt(n=>n+1)}>Повторити</button></div>}
    {!data && !error && <p className="hint" role="status">Завантаження об’єктів…</p>}
    {data && <>
      <div className="objects-map-summary"><span>На карті <strong>{located}</strong> із {data.objects.length}</span><span className="badge warn">Без точки: {data.objects.length-located}</span></div>
      <div ref={mapTop} className="objects-map-top">
        {data.config ? <MapCanvas config={data.config} objects={visible} selected={focus} focusToken={focusToken} draft={null} editing={false} onSelect={id=>choose(id,true)} onPoint={()=>{}}/>
          : <p className="hint objects-map-notice"><RoadIcon name="pin" legacy="📍"/> Карта ще не підключена · координати можна додати вручну.</p>}
      </div>
      <input className="search-box" aria-label="Пошук об’єкта" placeholder="Знайти об’єкт або адресу" value={search} disabled={!!mode || saving} onChange={e=>changedFilter(()=>setSearch(e.target.value))}/>
      <div className="field"><label htmlFor="map-group">Група об’єктів</label><CompactSelect id="map-group" title="Група об’єктів" value={group} onChange={v=>changedFilter(()=>setGroup(v))} options={[{value:"",label:"Усі групи"},...groups.map(g=>({value:g,label:g}))]}/></div>
      <div className="calendar-views" role="group" aria-label="Фільтр розташування">
        {[["all","Усі"],["located","На карті"],["missing","Без точки"]].map(([key,label])=><button key={key} disabled={!!mode || saving} className={`chip design-action ${status===key?"selected":""}`} aria-pressed={status===key} onClick={()=>changedFilter(()=>setStatus(key))}>{label}</button>)}
      </div>
      <p className="hint">Об’єктів за фільтром: {visible.length}</p>
      {visible.length ? <div className="objects-map-list">{visible.map(o=><div className="list objects-map-card" key={o.id} ref={el=>{cards.current[o.id]=el;}}>
        <button className="cell" aria-expanded={selected===o.id} disabled={saving || (!!mode && selected!==o.id)} onClick={()=>choose(o.id)}>
          <span className="cell-title objects-map-title"><RoadIcon name="pin" legacy="📍"/><span className="objects-map-title-text">{o.name}<span className="cell-sub">{groupName(o)}</span></span></span>
          <span className={`badge badge-sm ${hasPoint(o)?"ok":"warn"}`}>{hasPoint(o)?"Є точка":"Без точки"}</span><RoadIcon name={selected===o.id?"up":"down"} legacy={selected===o.id?"▴":"▾"}/>
        </button>
        {selected===o.id && <div className="objects-map-form">
          {mode ? <>
            {mode === "map" && data.config && <>
              <div className="field"><label htmlFor="map-query">Пошук місця або адреси</label><input id="map-query" value={query} onChange={e=>setQuery(e.target.value)}/></div>
              <div className="objects-map-actions"><button className="chip design-action" disabled={!query.trim()||saving} onClick={()=>{setSearchAddress(query.trim());setSearchToken(n=>n+1);}}>Знайти</button><button className="chip design-action" disabled={!query.trim()||saving} onClick={()=>setAddress(query.trim())}>Використати введену адресу</button></div>
              <p className="hint">Оберіть точну точку на карті. Вкажіть перевірену адресу нижче.</p>
              <MapCanvas config={data.config} objects={editObjects} selected={null} focusToken={searchToken} searchAddress={searchAddress} draft={draft} editing={!saving} onSelect={()=>{}} onPoint={point}/>
            </>}
            {mode !== "details" && <div className="grid-2"><div className="field"><label htmlFor="map-lat">Широта</label><input id="map-lat" inputMode="decimal" value={lat} onChange={e=>setLat(e.target.value)}/></div><div className="field"><label htmlFor="map-lng">Довгота</label><input id="map-lng" inputMode="decimal" value={lng} onChange={e=>setLng(e.target.value)}/></div></div>}
            <div className="field"><label htmlFor="map-address">Точна адреса</label><input id="map-address" value={address} maxLength={500} placeholder="Вкажіть перевірену адресу" onChange={e=>setAddress(e.target.value)}/></div>
            <div className="field"><label htmlFor="map-notes">Примітки</label><textarea id="map-notes" rows={2} value={notes} maxLength={2000} onChange={e=>setNotes(e.target.value)}/></div>
            <div className="objects-map-actions"><button className="chip design-action" disabled={saving} onClick={()=>setMode(null)}>Скасувати</button><button className="chip design-action selected" disabled={(mode!=="details"&&!draft)||saving} onClick={()=>void save()}>{saving?"Зберігаємо…":"Зберегти"}</button></div>
          </> : <>
            <div className="objects-map-info"><span className="hint">Адреса</span><strong>{o.streetAddress || "Не вказана"}</strong>
              {hasPoint(o) && <><span className="hint">Координати</span><span>{o.latitude.toFixed(6)}, {o.longitude.toFixed(6)}</span></>}
              {o.notes && <><span className="hint">Примітки</span><span>{o.notes}</span></>}
            </div>
            {hasPoint(o) && <WeatherPanel key={o.id} objectId={o.id} date={todayISO()} preview />}
            <div className="objects-map-actions">
              {hasPoint(o) && <button className="chip design-action selected" disabled={!data.config} onClick={()=>showPoint(o.id)}><RoadIcon name="pin" legacy="📍"/> Показати на карті</button>}
              {hasPoint(o) && <a className="chip design-action" href={directionsUrl(o)} target="_blank" rel="noopener noreferrer"><RoadIcon name="car" legacy="🚗"/> Маршрут</a>}
              <button className="chip design-action" onClick={()=>startEdit("manual")}><RoadIcon name="edit" legacy="✏️"/> {hasPoint(o)?"Змінити координати":"Додати координати"}</button>
              <button className="chip design-action" disabled={!data.config} onClick={()=>startEdit("map")}><RoadIcon name="pin" legacy="📍"/> Знайти на карті</button>
              <button className="chip design-action" onClick={()=>startEdit("details")}><RoadIcon name="edit" legacy="✏️"/> Адреса та примітки</button>
              {hasPoint(o) && <button className="chip design-action calendar-delete" disabled={saving} onClick={()=>void save(true)}><RoadIcon name="trash" legacy="🗑"/> Видалити точку</button>}
            </div>
          </>}
          {actionError && <p role="alert" className="hint">{actionError}</p>}
        </div>}
      </div>)}</div> : <div className="empty-state">Об’єкти не знайдено.</div>}
    </>}
  </section>;
}
