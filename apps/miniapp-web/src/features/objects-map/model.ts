export type Coordinates = { latitude: number; longitude: number };
export type MapObject = {
  id: string; name: string; address: string | null;
  latitude: number | null; longitude: number | null;
  streetAddress?: string | null; notes?: string | null;
};
export type MapConfig = { apiKey: string; mapId: string };
export type MapResponse = { objects: MapObject[]; config: MapConfig | null };

export function hasPoint(object: MapObject): object is MapObject & Coordinates {
  return object.latitude != null && object.longitude != null;
}
export function parseCoordinates(lat: string, lng: string): Coordinates | null {
  if (![lat,lng].every(v => /^[+-]?(?:\d+(?:[.,]\d*)?|[.,]\d+)$/.test(v.trim()))) return null;
  const latitude = Number(lat.trim().replace(",", "."));
  const longitude = Number(lng.trim().replace(",", "."));
  return Number.isFinite(latitude) && Number.isFinite(longitude) &&
    Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180 ? { latitude, longitude } : null;
}
export function groupName(object: MapObject) { return object.address?.trim() || "Без групи"; }
export function filterObjects(objects: MapObject[], search: string, group: string, status: string) {
  const terms = search.trim().toLocaleLowerCase("uk").split(/\s+/).filter(Boolean);
  return objects.filter(o =>
    (!group || groupName(o) === group) &&
    (status === "all" || (status === "located" ? hasPoint(o) : !hasPoint(o))) &&
    terms.every(t => (o.name + " " + groupName(o) + " " + (o.streetAddress ?? "") + " " + (o.notes ?? "")).toLocaleLowerCase("uk").includes(t))
  ).sort((a, b) => a.name.localeCompare(b.name, "uk"));
}
// Google Maps URLs are cross-platform and need no API key. No origin is sent;
// Google Maps can use the user's location after its own permission prompt.
export function directionsUrl(point: Coordinates) {
  return "https://www.google.com/maps/dir/?" + new URLSearchParams({
    api: "1", destination: `${point.latitude},${point.longitude}`, travelmode: "driving", dir_action: "navigate",
  }).toString();
}
