import type { TelegramLocationManager } from "../../lib/telegram";
import type { Coordinates } from "../objects-map/model";

export const GPS_REQUESTED_KEY = "greenhand-gps-requested-v1";
export function shouldRequestBrowserGps(permission: PermissionState | undefined, requested: boolean, explicit: boolean) {
  return permission === "granted" || (permission !== "denied" && (explicit || !requested));
}
export function nativeGpsDecision(manager: Pick<TelegramLocationManager, "isLocationAvailable" | "isAccessGranted" | "isAccessRequested">) {
  if (!manager.isLocationAvailable) return "unavailable";
  if (manager.isAccessGranted) return "request";
  return manager.isAccessRequested ? "settings" : "request";
}

export function watchTripLocation(manager: TelegramLocationManager | undefined, explicit: boolean,
  onPosition: (position: Coordinates) => void, onStatus: (status: string) => void) {
  let live = true;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let watchdog: ReturnType<typeof setTimeout> | undefined;
  let watch: number | undefined;
  const report = (status: string) => { if (live) onStatus(status); };
  const point = (latitude: number, longitude: number) => {
    if (live && Number.isFinite(latitude) && Number.isFinite(longitude) && Math.abs(latitude)<=90 && Math.abs(longitude)<=180) {
      onPosition({latitude, longitude}); report("");
    }
  };
  const unavailable = () => report("GPS недоступний. Поїздка продовжується.");
  const denied = () => report("Геолокація не дозволена. Увімкніть GPS у налаштуваннях.");
  report("Отримуємо місцезнаходження…");
  if (manager) {
    let requested = false;
    const schedule = (fn: () => void) => { if (live) timer = setTimeout(fn, 5000); };
    const poll = () => {
      if (!live) return;
      if (document.visibilityState === "hidden") {schedule(poll);return;}
      const decision = nativeGpsDecision(manager);
      if (decision === "unavailable") {unavailable();schedule(poll);return;}
      if (decision === "settings" || (!manager.isAccessGranted && requested)) {denied();schedule(poll);return;}
      requested = true;
      try {
        watchdog = setTimeout(unavailable, 15000);
        manager.getLocation(location => {
          clearTimeout(watchdog);
          if (!live) return;
          if (location) point(location.latitude, location.longitude);
          else if (!manager.isAccessGranted) denied();
          else unavailable();
          schedule(poll);
        });
      } catch {clearTimeout(watchdog);unavailable();}
    };
    try {
      if (manager.isInited) poll();
      else {
        watchdog = setTimeout(unavailable, 15000);
        manager.init(() => {clearTimeout(watchdog); if(live) poll();});
      }
    } catch {clearTimeout(watchdog);unavailable();}
  } else {
    // On WebViews that forget permission, do not trigger the dialog each time
    // a route component mounts. Only store whether a request was made, never GPS.
    void (async () => {
      if (!navigator.geolocation) {unavailable();return;}
      let permission: PermissionState | undefined;
      try {permission = (await navigator.permissions?.query({name:"geolocation"}))?.state;} catch { /* older WebView */ }
      if (!live) return;
      let requested = false;
      try {requested = localStorage.getItem(GPS_REQUESTED_KEY) === "1";} catch { /* storage unavailable */ }
      if (!shouldRequestBrowserGps(permission, requested, explicit)) {denied();return;}
      try {localStorage.setItem(GPS_REQUESTED_KEY,"1");} catch { /* storage unavailable */ }
      try {
        watch = navigator.geolocation.watchPosition(p=>point(p.coords.latitude,p.coords.longitude), e=>{
          if(e.code===1) {denied();if(watch!==undefined) navigator.geolocation.clearWatch(watch);}
          else unavailable();
        }, {enableHighAccuracy:true,timeout:12000,maximumAge:15000});
      } catch {unavailable();}
    })();
  }
  return () => {
    live = false; clearTimeout(timer); clearTimeout(watchdog);
    if (watch !== undefined) navigator.geolocation.clearWatch(watch);
  };
}
