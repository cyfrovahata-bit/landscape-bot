type CoordinateValue = number | (() => number);
export type RoutePoint = {lat: CoordinateValue; lng: CoordinateValue};

// Routes returns LatLngAltitude (numeric properties); legacy LatLng uses methods.
export function normalizeRoutePoint(point: RoutePoint) {
  const lat = typeof point.lat === "function" ? point.lat() : point.lat;
  const lng = typeof point.lng === "function" ? point.lng() : point.lng;
  return Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180
    ? {lat, lng} : null;
}
