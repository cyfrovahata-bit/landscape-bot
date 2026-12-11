import type { Coordinates, MapConfig } from "./model";

type LatLng = { lat: number; lng: number };
type Listener = { remove(): void };
type MapInstance = {
  fitBounds(bounds: Bounds): void; setCenter(point: LatLng): void; setZoom(n: number): void;
  addListener(name: string, callback: (event: {latLng?: {lat():number;lng():number}}) => void): Listener;
};
type Bounds = { extend(point: LatLng): void };
type Marker = HTMLElement & { map: MapInstance | null };
type Geocoder = { geocode(request: { address?: string; location?: LatLng; region?: string }): Promise<{ results: Array<{ formatted_address: string; geometry: { location: {lat(): number;lng(): number} } }> }> };
type Maps = {
  Geocoder: new () => Geocoder;
  Map: new (el: HTMLElement, options: Record<string, unknown>) => MapInstance;
  LatLngBounds: new () => Bounds;
  marker: { AdvancedMarkerElement: new (options: Record<string, unknown>) => Marker };
};
type MapsWindow = Window & { google?: { maps?: Maps }; gm_authFailure?: () => void; greenhandMapsReady?: () => void };

let pending: Promise<Maps> | undefined;
export function loadMaps(config: MapConfig): Promise<Maps> {
  const w = window as MapsWindow;
  if (w.google?.maps?.marker?.AdvancedMarkerElement) return Promise.resolve(w.google.maps);
  if (pending) return pending;
  pending = new Promise<Maps>((resolve, reject) => {
    const script = document.createElement("script");
    const previous = w.gm_authFailure;
    let finished = false;
    const done = (error?: Error) => {
      if (finished) return;
      finished = true; clearTimeout(timer);
      delete w.greenhandMapsReady;
      if (error) w.gm_authFailure = previous;
      if (error) { script.remove(); pending = undefined; reject(error); }
      else if (w.google?.maps?.marker?.AdvancedMarkerElement) resolve(w.google.maps);
      else { pending = undefined; reject(new Error("Бібліотека карти недоступна.")); }
    };
    const timer = window.setTimeout(() => done(new Error("Не вдалося завантажити карту.")), 20000);
    w.gm_authFailure = () => {
      previous?.();
      if (finished) window.dispatchEvent(new Event("greenhand-maps-auth-failure"));
      else done(new Error("Перевірте ключ Google Maps та його обмеження."));
    };
    w.greenhandMapsReady = () => done();
    script.onerror = () => done(new Error("Не вдалося завантажити Google Maps."));
    script.async = true;
    script.src = "https://maps.googleapis.com/maps/api/js?" + new URLSearchParams({
      key: config.apiKey, v: "quarterly", libraries: "marker,geocoding", language: "uk", region: "UA",
      loading: "async", callback: "greenhandMapsReady",
    });
    document.head.append(script);
  });
  return pending;
}
export const toLatLng = (point: Coordinates): LatLng => ({ lat: point.latitude, lng: point.longitude });
export type { Maps, MapInstance, Marker };
