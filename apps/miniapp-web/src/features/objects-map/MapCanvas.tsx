import { brandMarkerContent } from "./brandMarker";
import { useEffect, useRef, useState } from "react";
import { loadMaps, toLatLng, type MapInstance, type Maps } from "./google";
import { hasPoint, type Coordinates, type MapConfig, type MapObject } from "./model";

export function MapCanvas({ config, objects, selected, draft, editing, onSelect, onPoint, searchAddress, focusToken }: {
  config: MapConfig; objects: MapObject[]; selected: string | null; draft: Coordinates | null; editing: boolean;
  searchAddress?: string; focusToken?: number;
  onSelect: (id: string) => void; onPoint: (point: Coordinates) => void;
}) {
  const host = useRef<HTMLDivElement>(null);
  const instance = useRef<MapInstance | null>(null);
  const lib = useRef<Maps | null>(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");
  const [searchError, setSearchError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const callbacks = useRef({ onSelect, onPoint }); callbacks.current = { onSelect, onPoint };
  useEffect(() => {
    let active = true;
    setReady(false); setError("");
    const authFailed = () => { if (active) { setReady(false); setError("Перевірте ключ Google Maps та його обмеження."); } };
    window.addEventListener("greenhand-maps-auth-failure", authFailed);
    loadMaps(config).then(maps => {
      if (!active || !host.current) return;
      lib.current = maps;
      instance.current = new maps.Map(host.current, {
        center: { lat: 49, lng: 31 }, zoom: 6, mapId: config.mapId,
        streetViewControl: false, mapTypeControl: false, fullscreenControl: false,
        gestureHandling: "cooperative",
      });
      setReady(true);
    }).catch(e => { if (active) setError(e.message); });
    return () => { active = false; window.removeEventListener("greenhand-maps-auth-failure", authFailed); instance.current = null; lib.current = null; };
  }, [config.apiKey, config.mapId, attempt]);
  useEffect(() => {
    const maps = lib.current, map = instance.current;
    if (!ready || !maps || !map) return;
    const points = objects.filter(hasPoint);
    const markers = points.map(o => {
      const marker = new maps.marker.AdvancedMarkerElement({ map, position: toLatLng(o), title: o.name, content: brandMarkerContent(), gmpClickable: true });
      const listener = () => callbacks.current.onSelect(o.id);
      marker.addEventListener("gmp-click", listener);
      return { marker, listener };
    });
    if (points.length === 1) { map.setCenter(toLatLng(points[0])); map.setZoom(15); }
    else if (points.length > 1) {
      const bounds = new maps.LatLngBounds(); points.forEach(o => bounds.extend(toLatLng(o))); map.fitBounds(bounds);
    }
    return () => markers.forEach(({marker, listener}) => { marker.removeEventListener("gmp-click", listener); marker.map = null; });
  }, [ready, objects]);
  useEffect(() => {
    const map = instance.current;
    if (!ready || !map) return;
    const object = objects.find(o => o.id === selected);
    if (object && hasPoint(object)) { map.setCenter(toLatLng(object)); map.setZoom(16); }
  }, [ready, selected, objects, focusToken]);
  useEffect(() => {
    const map = instance.current, maps = lib.current;
    if (!ready || !map || !maps || !searchAddress?.trim()) return;
    let active = true; setSearchError("");
    new maps.Geocoder().geocode({address: searchAddress, region: "ua"}).then(({results}) => {
      if (!active) return;
      if (!results.length) { setSearchError("Адресу не знайдено. Оберіть точку вручну."); return; }
      const loc = results[0].geometry.location; map.setCenter({lat:loc.lat(),lng:loc.lng()}); map.setZoom(16);
    }).catch(() => { if (active) setSearchError("Не вдалося знайти адресу. Перевірте Geocoding API або оберіть точку вручну."); });
    return () => { active = false; };
  }, [ready, searchAddress, focusToken]);
  useEffect(() => {
    const map = instance.current, maps = lib.current;
    if (!ready || !map || !maps || !editing) return;
    const marker = draft ? new maps.marker.AdvancedMarkerElement({ map, position: toLatLng(draft), title: "Нова точка", content: brandMarkerContent(true) }) : null;
    const listener = map.addListener("click", e => {
      if (e.latLng) callbacks.current.onPoint({ latitude: e.latLng.lat(), longitude: e.latLng.lng() });
    });
    return () => { listener.remove(); if (marker) marker.map = null; };
  }, [ready, editing, draft]);
  return <div className="design-surface objects-map-surface">
    {searchError && <p className="hint" role="alert">{searchError}</p>}
    {error ? <div className="empty-state" role="alert">{error}<button className="chip design-action" onClick={() => setAttempt(n => n + 1)}>Повторити</button></div>
      : <>{!ready && <p className="hint" role="status">Завантаження карти…</p>}<div ref={host} className="objects-map-canvas" aria-label="Карта об’єктів" /></>}
  </div>;
}
