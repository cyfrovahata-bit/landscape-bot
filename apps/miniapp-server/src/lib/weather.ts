export const kyivDate = (date: Date) => date.toLocaleDateString("sv-SE", { timeZone: "Europe/Kyiv" });
export const kyivTime = (date: Date) => date.toLocaleTimeString("uk-UA", { timeZone: "Europe/Kyiv", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
export function dateOffset(date: string, now: Date): number {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return NaN;
  const parsed = new Date(date + "T00:00:00Z");
  if (!Number.isFinite(+parsed) || parsed.toISOString().slice(0,10) !== date) return NaN;
  return (+parsed - Date.parse(kyivDate(now) + "T00:00:00Z")) / 86400000;
}
type ForecastHour = {
  interval?: { startTime?: string };
  weatherCondition?: { description?: { text?: string }; type?: string };
  temperature?: { degrees?: number };
  feelsLikeTemperature?: { degrees?: number };
  precipitation?: { probability?: { percent?: number }; qpf?: { quantity?: number } };
  wind?: { speed?: { value?: number }; gust?: { value?: number } };
  relativeHumidity?: number;
  thunderstormProbability?: number;
};
const numeric = (v: unknown) => typeof v === "number" && Number.isFinite(v) ? v : null;
export function normalizeHour(raw: ForecastHour, date: string) {
  const instant = new Date(raw.interval?.startTime ?? "");
  if (!Number.isFinite(+instant) || kyivDate(instant) !== date) return null;
  return {
    instant: instant.toISOString(), time: kyivTime(instant),
    condition: raw.weatherCondition?.description?.text || "",
    type: raw.weatherCondition?.type || "",
    temperature: numeric(raw.temperature?.degrees), feelsLike: numeric(raw.feelsLikeTemperature?.degrees),
    rainProbability: numeric(raw.precipitation?.probability?.percent),
    precipitation: numeric(raw.precipitation?.qpf?.quantity),
    wind: numeric(raw.wind?.speed?.value), gust: numeric(raw.wind?.gust?.value),
    humidity: numeric(raw.relativeHumidity), thunderstorm: numeric(raw.thunderstormProbability),
  };
}
export async function hourlyForecast(key: string, latitude: number, longitude: number, date: string, now = new Date(), request = fetch, allowRequest = () => true) {
  const offset = dateOffset(date, now);
  if (!Number.isInteger(offset) || offset < 0 || offset > 9) return [];
  const hours = Math.min(240, (offset + 1) * 24 + 2);
  const result: NonNullable<ReturnType<typeof normalizeHour>>[] = [];
  let token = "";
  const signal = AbortSignal.timeout(12000);
  // API returns at most 24 hours per page. Stop once we reach the requested date.
  for (let page = 0; page < 10; page++) {
    const url = new URL("https://weather.googleapis.com/v1/forecast/hours:lookup");
    url.search = new URLSearchParams({key, "location.latitude": String(latitude), "location.longitude": String(longitude), hours: String(hours), pageSize:"24", unitsSystem:"METRIC", languageCode:"uk", ...(token ? {pageToken:token} : {})}).toString();
    if (!allowRequest()) throw new Error("Weather quota reached");
    const response = await request(url, {signal});
    if (!response.ok) throw new Error("Weather provider unavailable");
    const data = await response.json() as {forecastHours?: ForecastHour[]; nextPageToken?: string};
    if (!Array.isArray(data.forecastHours)) throw new Error("Invalid forecast");
    let pastDate = false;
    for (const raw of data.forecastHours) {
      const instant = new Date(raw.interval?.startTime ?? "");
      if (Number.isFinite(+instant) && kyivDate(instant) > date) pastDate = true;
      const hour = normalizeHour(raw, date);
      if (hour) result.push(hour);
    }
    if (pastDate || !data.nextPageToken || data.nextPageToken === token) break;
    token = data.nextPageToken;
  }
  return [...new Map(result.map(h => [h.instant,h])).values()].sort((a,b)=>a.instant.localeCompare(b.instant));
}
