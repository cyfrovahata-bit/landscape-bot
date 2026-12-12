import { useEffect, useRef, useState } from "react";
import { api } from "../../lib/api";
import { todayISO } from "../../lib/date";
import { RoadIcon } from "../../components/RoadIcon";
import "./weather.css";

type Hour = { instant:string; time:string; condition:string; type:string; temperature:number|null; feelsLike:number|null; rainProbability:number|null; precipitation:number|null; wind:number|null; gust:number|null; humidity:number|null; thunderstorm:number|null };
type Forecast = { status:"ok"|"disabled"|"outside"|"no-location"|"busy"|"unavailable"; hours:Hour[] };
const messages = {
  disabled:"Погода ще не підключена.",
  outside:"Погодинний прогноз доступний на найближчі 10 днів.",
  "no-location":"Додайте координати об’єкта в розділі «Карта об’єктів».",
  busy:"Забагато запитів. Спробуйте через хвилину.",
  unavailable:"Не вдалося отримати прогноз.",
};
const metric = (n:number|null, unit:string) => n == null ? "—" : Math.round(n)+unit;
function WeatherIcon({ type }: {type:string}) {
  const rain = /RAIN|DRIZZLE|THUNDER|SHOWER/.test(type);
  const snow = /SNOW|SLEET|ICE/.test(type);
  const clear = type === "CLEAR" || type === "MOSTLY_CLEAR";
  return <svg viewBox="0 0 24 24" className="weather-icon" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {clear ? <><circle cx="12" cy="12" r="4"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2"/></> : <><path d="M6 16a4 4 0 1 1 .5-8A6 6 0 0 1 18 10a3 3 0 1 1 1 6H6Z"/>{rain&&<path d="m8 19-1 2m6-2-1 2m6-2-1 2"/>}{snow&&<path d="M8 19h.01M12 21h.01M16 19h.01"/>}</>}
  </svg>;
}
export function WeatherPanel({ objectId, objectName, date, time, auto = false, preview = false }: {objectId:string; objectName?:string; date:string; time?:string|null; auto?:boolean; preview?:boolean}) {
  const [expanded,setExpanded] = useState(auto);
  const [attempt,setAttempt] = useState(0);
  const [state,setState] = useState<{key:string;data:Forecast;loadedAt:number}|null>(null);
  const hoursRef = useRef<HTMLDivElement>(null);
  const key = objectId + "|" + date + "|" + attempt;
  const data = state?.key === key ? state.data : null;
  useEffect(()=>{
    if ((!expanded && !preview) || !objectId || !date) return;
    let active=true;
    const load=()=>api.get<Forecast>("/api/weather/"+encodeURIComponent(objectId)+"?date="+encodeURIComponent(date))
      .then(data=>{if(active)setState({key,data,loadedAt:Date.now()});})
      .catch(()=>{if(active)setState({key,data:{status:"unavailable",hours:[]},loadedAt:Date.now()});});
    if (state?.key !== key || Date.now() - state.loadedAt > 30*60*1000) void load();
    // Refresh only while this forecast is visible; never poll closed cards.
    const timer=window.setInterval(()=>{if(expanded && document.visibilityState==="visible")void load();},30*60*1000);
    return ()=>{active=false; window.clearInterval(timer);};
  },[expanded,preview,objectId,date,key]);
  const hours=data?.hours ?? [];
  const currentHour=(time ? hours.find(h=>h.time===time.slice(0,2)+":00") : hours[0]);
  useEffect(() => {
    const rail = hoursRef.current;
    const selected = rail?.querySelector<HTMLElement>(".weather-highlight");
    if (rail && selected && expanded) rail.scrollLeft += selected.getBoundingClientRect().left - rail.getBoundingClientRect().left - (rail.clientWidth - selected.clientWidth)/2;
  }, [expanded, currentHour?.instant]);
  if (!objectId) return null;
  return <div className="weather-panel design-surface">
    <button type="button" className="weather-toggle" aria-expanded={expanded} onClick={()=>setExpanded(v=>!v)}>
      <WeatherIcon type={currentHour?.type??""}/>
      <span className="weather-title">Погода{objectName ? <small>{objectName}</small> : null}</span>
      {currentHour&&<><strong className="weather-temp" title={currentHour.time}>{metric(currentHour.temperature,"°")}</strong><span className="weather-brief">Опади {metric(currentHour.rainProbability,"%")}</span></>}
      <RoadIcon name={expanded?"up":"down"} legacy={expanded?"▴":"▾"}/>
    </button>
    {!expanded && currentHour && <div className="weather-credit" translate="no">Source: Includes weather data from Google.</div>}
    {expanded && <div className="weather-body">
      {!date?<span className="hint">Оберіть дату виїзду.</span>:!data?<span className="hint" role="status">Завантаження прогнозу…</span>:data.status!=="ok"?<>
        <span className="hint">{date<todayISO()&&data.status==="outside"?"Прогноз за минулу дату недоступний.":messages[data.status]}</span>
        {["unavailable","busy"].includes(data.status)&&<button type="button" className="chip chip-sm design-action" onClick={()=>setAttempt(v=>v+1)}>Повторити</button>}
      </>:<>
        <div className="weather-meta hint">{date.split("-").reverse().join(".")} · час Києва · прогноз</div>
        {currentHour&&<div className="weather-summary"><strong>{currentHour.time} · {currentHour.condition || "Прогноз"}</strong><span>Відчувається {metric(currentHour.feelsLike,"°")}</span><span>Вітер {metric(currentHour.wind," км/год")}</span><span>Пориви {metric(currentHour.gust," км/год")}</span><span>Опади {metric(currentHour.rainProbability,"%")}</span><span>Вологість {metric(currentHour.humidity,"%")}</span></div>}
        {time && !currentHour && <span className="hint">На обраний час прогнозу вже немає або ще немає.</span>}
        <div ref={hoursRef} className="weather-hours" tabIndex={0} aria-label="Погодинний прогноз, горизонтальне прокручування">
          {hours.map(h=><div key={h.instant} className={`weather-hour ${h===currentHour?"weather-highlight":""}`}>
            <time>{h.time}</time><span title={h.condition} aria-label={h.condition}><WeatherIcon type={h.type}/></span><strong>{metric(h.temperature,"°")}</strong><span>Опади {metric(h.rainProbability,"%")}</span><span>{metric(h.wind," км/год")}</span><span>{h.precipitation==null?"—":h.precipitation.toFixed(1)+" мм"}</span>
          </div>)}
        </div>
        <div className="weather-footer hint"><span>{hours[0]?.time}–{hours.at(-1)?.time}</span><span translate="no">Google Maps</span></div>
        <div className="weather-credit" translate="no">Source: Includes weather data from Google.</div>
      </>}
    </div>}
  </div>;
}
