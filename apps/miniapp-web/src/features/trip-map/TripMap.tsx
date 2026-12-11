import { Component, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { normalizeRoutePoint, type RoutePoint } from "./routeGeometry";
import { api } from "../../lib/api";
import { loadMaps, toLatLng, type Maps, type MapInstance, type Marker } from "../objects-map/google";
import { directionsUrl, hasPoint, type Coordinates, type MapConfig, type MapObject } from "../objects-map/model";
import "./trip-map.css";

type Entry = { objectId: string; objectName: string };
type NavigationData = { objects: MapObject[]; base: MapObject | null; config: MapConfig | null };
type Line = { setMap(map: MapInstance | null): void };
type Route = { distanceMeters?: number; durationMillis?: number; path?: RoutePoint[]; createPolylines(): Line[] };
type RouteMaps = Maps & { importLibrary(name: "routes"): Promise<{Route: {computeRoutes(request: Record<string, unknown>): Promise<{routes: Route[]}>}}> };
const activeRoutes = new Map<string, Promise<Route>>();
function routeFor(maps: Maps, origin: Coordinates, destination: Coordinates, key: string) {
  const old = activeRoutes.get(key);
  if (old) return old;
  const request = Promise.resolve().then(() => (maps as RouteMaps).importLibrary("routes")).then(async ({Route}) => {
    const {routes} = await Route.computeRoutes({origin: toLatLng(origin), destination: toLatLng(destination),
      travelMode: "DRIVING", fields: ["path", "distanceMeters", "durationMillis"]});
    if (!routes[0]) throw new Error("Маршрут не знайдено");
    return routes[0];
  });
  activeRoutes.set(key, request);
  request.catch(() => { if (activeRoutes.get(key) === request) activeRoutes.delete(key); });
  if (activeRoutes.size > 12) activeRoutes.delete(activeRoutes.keys().next().value!);
  return request;
}

export function TripMapPreview({ objects, base = false }: {objects: Entry[]; base?: boolean}) {
  const [open, setOpen] = useState(false);
  if (!objects.length && !base) return null;
  return <div className="trip-map-preview">
    <button type="button" className="chip chip-sm design-action" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? "Сховати карту" : base ? "📍 Маршрут до бази" : "📍 Карта виїзду"}</button>
    {open && <TripMap objects={objects} destinationId={base ? "__base" : undefined} />}
  </div>;
}

type TripMapProps = { objects: Entry[]; destinationId?: string; legKey?: string; active?: boolean };
class MapFailureBoundary extends Component<{children: ReactNode}, {failed: boolean}> {
  state = {failed: false};
  static getDerivedStateFromError() { return {failed: true}; }
  render() {
    if (this.state.failed) return <div className="trip-map design-surface" role="alert">
      <p className="hint">Карта недоступна. Поїздка та облік часу продовжуються.</p>
      <button type="button" className="chip chip-sm" onClick={() => this.setState({failed:false})}>Повторити карту</button>
    </div>;
    return this.props.children;
  }
}
export function TripMap(props: TripMapProps) {
  return <MapFailureBoundary><TripMapContent {...props} /></MapFailureBoundary>;
}
function TripMapContent({ objects, destinationId, legKey, active = false }: TripMapProps) {
  const ids = objects.map(o => o.objectId).join(",");
  const [data, setData] = useState<NavigationData | null>(null);
  const [error, setError] = useState("");
  const [gps, setGps] = useState("");
  const [position, setPosition] = useState<Coordinates | null>(null);
  const [origin, setOrigin] = useState<Coordinates | null>(null);
  const [selected, setSelected] = useState(destinationId || "");
  const [collapsed, setCollapsed] = useState(false);
  const [large, setLarge] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [gpsAttempt, setGpsAttempt] = useState(0);
  const [routeAttempt, setRouteAttempt] = useState(0);
  const [route, setRoute] = useState<Route | null>(null);
  const [routeError, setRouteError] = useState("");
  const host = useRef<HTMLDivElement>(null);
  const instance = useRef<MapInstance | null>(null);
  const library = useRef<Maps | null>(null);
  const [ready, setReady] = useState(false);
  const points = useMemo(() => (data?.objects ?? []).filter(hasPoint), [data]);
  const target = destinationId === "__base" ? data?.base : points.find(p => p.id === (destinationId || selected));
  useEffect(() => { let live = true; setData(null); setError("");
    api.get<NavigationData>("/api/objects-map/navigation?ids=" + encodeURIComponent(ids)).then(d => { if (live) setData(d); })
      .catch(() => { if (live) setError("Не вдалося отримати координати."); });
    return () => { live = false; };
  }, [ids, attempt]);
  const requestGps = active || gpsAttempt > 0;
  useEffect(() => {
    if (!requestGps) return;
    if (!navigator.geolocation) { setGps("GPS недоступний. Поїздка не зупиняється."); return; }
    let live = true; setGps("Отримуємо місцезнаходження…");
    let watch: number;
    try { watch = navigator.geolocation.watchPosition(p => {
      if (!live) return;
      const point = {latitude: p.coords.latitude, longitude: p.coords.longitude};
      if (!normalizeRoutePoint({lat:point.latitude,lng:point.longitude})) return;
      setPosition(point); setOrigin(prev => prev ?? point); setGps("");
    }, () => { if (live) setGps("GPS недоступний. Увімкніть геолокацію та надайте дозвіл у налаштуваннях."); },
    {enableHighAccuracy: true, timeout: 12000, maximumAge: 15000}); } catch { setGps("GPS недоступний. Поїздка продовжується."); return; }
    return () => { live = false; navigator.geolocation.clearWatch(watch); };
  }, [requestGps, gpsAttempt]);
  useEffect(() => {
    if (!data?.config || !host.current) return;
    let live = true; setReady(false);
    const failed = () => { if (live) { setError("Google Maps недоступні."); setReady(false); } };
    window.addEventListener("greenhand-maps-auth-failure", failed);
    loadMaps(data.config).then(maps => {
      if (!live || !host.current) return;
      library.current = maps;
      instance.current = new maps.Map(host.current, {center: {lat:49,lng:31}, zoom:6, mapId:data.config!.mapId,
        streetViewControl:false, mapTypeControl:false, fullscreenControl:false, gestureHandling:"cooperative"});
      setReady(true);
    }).catch(failed);
    return () => { live = false; window.removeEventListener("greenhand-maps-auth-failure", failed); instance.current = null; library.current = null; };
  }, [data, attempt]);
  useEffect(() => {
    const map = instance.current, maps = library.current; if (!ready || !maps || !map) return;
    const visible = active ? (target && hasPoint(target) ? [target] : []) : points;
    const markers = visible.map(p => new maps.marker.AdvancedMarkerElement({map, position:toLatLng(p), title:p.name}));
    if (visible.length === 1) {map.setCenter(toLatLng(visible[0])); map.setZoom(15);}
    else if (visible.length > 1) { const bounds = new maps.LatLngBounds(); visible.forEach(p => bounds.extend(toLatLng(p))); map.fitBounds(bounds); }
    return () => markers.forEach(m => {m.map = null;});
  }, [ready, points, target, active]);
  const userMarker = useRef<Marker | null>(null);
  useEffect(() => {
    if (!ready || !instance.current || !library.current || !position) return;
    const dot = document.createElement("div"); dot.className = "trip-map-position";
    const marker = new library.current.marker.AdvancedMarkerElement({map:instance.current, position:toLatLng(position), title:"Ваше місцезнаходження", content:dot});
    userMarker.current = marker;
    return () => {marker.map = null; userMarker.current = null;};
  }, [ready, position]);
  useEffect(() => {
    setRoute(null); setRouteError("");
    if (!ready || !library.current || !origin || !target || !hasPoint(target)) return;
    let live = true;
    const key = legKey ? [legKey,target.id,target.latitude,target.longitude,routeAttempt].join(":") : [origin.latitude,origin.longitude,target.id,target.latitude,target.longitude,routeAttempt].join(":");
    routeFor(library.current, origin, target, key).then(r => { if (live) setRoute(r); })
      .catch(() => { if (live) setRouteError("Не вдалося прокласти маршрут. Поїздка продовжується."); });
    return () => {live = false;};
  }, [ready, origin, target, legKey, routeAttempt]);
  useEffect(() => {
    const map = instance.current, maps = library.current; if (!ready || !map || !maps || !route) return;
    let lines: Line[] = [];
    try {
      lines = route.createPolylines(); lines.forEach(l => l.setMap(map));
      const path = (route.path ?? []).map(normalizeRoutePoint).filter(p => p !== null);
      if (path.length) { const bounds = new maps.LatLngBounds(); path.forEach(p => bounds.extend(p)); map.fitBounds(bounds); }
    } catch {
      setRouteError("Не вдалося відобразити маршрут. Поїздка продовжується.");
    }
    return () => lines.forEach(l => { try { l.setMap(null); } catch { /* navigation cleanup must not affect the trip */ } });
  }, [ready, route]);
  return <div className={"trip-map design-surface"+(large?" trip-map-large":"")}>
    <div className="trip-map-toolbar">
      <strong>{active ? "Маршрут" : "Карта виїзду"}</strong>
      <button type="button" className="trip-map-icon-button" aria-label={collapsed?"Розгорнути карту":"Згорнути карту"} title={collapsed?"Розгорнути карту":"Згорнути карту"} aria-expanded={!collapsed} onClick={() => {setCollapsed(!collapsed); setLarge(false);}}><svg viewBox="0 0 24 24" aria-hidden="true"><path d={collapsed?"m6 9 6 6 6-6":"m6 15 6-6 6 6"}/></svg></button>
      {!collapsed && <button type="button" className="trip-map-icon-button" aria-label={large?"Закрити повноекранний режим":"На весь екран"} title={large?"Закрити":"На весь екран"} onClick={() => setLarge(!large)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d={large?"M9 3v6H3m12-6v6h6M3 15h6v6m12-6h-6v6":"M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5"}/></svg></button>}
    </div>
    {route && <div className="trip-map-estimate">{route.distanceMeters != null && <b>{(route.distanceMeters/1000).toFixed(1)} км</b>}{route.durationMillis != null && <span>≈ {Math.ceil(route.durationMillis/60000)} хв</span>}</div>}
    <div hidden={collapsed}>
      {error && <p className="hint" role="alert">{error} <button type="button" className="chip chip-sm" onClick={() => setAttempt(n=>n+1)}>Повторити</button></p>}
      {!data && !error && <p className="hint">Завантаження карти…</p>}
      {data && !data.config && <p className="hint">Google Maps не налаштовано.</p>}
      {destinationId === "__base" && data && !data.base && <p className="hint">Координати бази не задані.</p>}
      {destinationId && destinationId !== "__base" && data && !target && <p className="hint">Координати об’єкта не задані.</p>}
      {data?.config && <div ref={host} className="trip-map-canvas" aria-label="Карта маршруту" />}
      {!active && destinationId === "__base" && target && <button type="button" className="chip chip-sm" onClick={()=>setGpsAttempt(n=>n+1)}>Прокласти маршрут</button>}
      {!active && data && objects.map(o => {const p=points.find(p=>p.id===o.objectId);return <div key={o.objectId} className="trip-map-object"><span>{o.objectName}</span>{p ? <button type="button" className="chip chip-sm" onClick={()=>{setSelected(p.id);setGpsAttempt(n=>n+1);}}>Маршрут</button> : <small>Без точки</small>}</div>;})}
      {gps && <p className="hint" role="status">{gps} <button type="button" className="chip chip-sm" onClick={()=>setGpsAttempt(n=>n+1)}>Повторити GPS</button></p>}
      {routeError && <p className="hint">{routeError} <button type="button" className="chip chip-sm" onClick={()=>setRouteAttempt(n=>n+1)}>Повторити</button></p>}
      {target && hasPoint(target) && <a className="trip-map-navigation" href={directionsUrl(target)} target="_blank" rel="noopener noreferrer"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m3 11 18-8-8 18-2-8-8-2Z"/></svg><span>Google Maps</span><span aria-hidden="true">↗</span></a>}
    </div>
  </div>;
}
