import { useEffect, useRef, useState } from "react";
import { BackRow } from "../components/BackRow";
import { MainButton } from "../components/MainButton";
import { CompactSelect } from "../components/CompactSelect";
import { useTelegramBackButton } from "../lib/telegram";
import { api, type Car } from "../lib/api";
import { todayISO } from "../lib/date";

type Entry = {id:string;carId:string;date:string;kmHundredths:number};
type FuelCar = Car & {fuelLitersPer100Km:number|null};
const fmt=(n:number)=>new Intl.NumberFormat("uk-UA",{maximumFractionDigits:2}).format(n);
export function AdditionalMileage({onBack}:{onBack:()=>void}) {
  const [cars,setCars]=useState<FuelCar[]>([]);
  const [entries,setEntries]=useState<Entry[]>([]);
  const [date,setDate]=useState(todayISO);
  const [carId,setCarId]=useState("");
  const [km,setKm]=useState("");
  const [loading,setLoading]=useState(true);
  const [saving,setSaving]=useState(false);
  const [error,setError]=useState("");
  const [saved,setSaved]=useState(false);
  const request=useRef<{key:string;id:string}|null>(null);
  const inFlight=useRef(false);
  function load() {
    setLoading(true);setError("");
    Promise.all([api.get<FuelCar[]>("/api/admin/cars"),api.get<Entry[]>("/api/admin/additional-mileage")])
      .then(([c,e])=>{setCars(c);setEntries(e);}).catch(e=>setError(e.message)).finally(()=>setLoading(false));
  }
  useEffect(load,[]);
  const back=()=>{if(!inFlight.current)onBack();};
  useTelegramBackButton(back);
  const raw=km.trim().replace(",",".");
  const amount=Number(raw);
  const valid=/^\d+(\.\d{1,2})?$/.test(raw)&&amount>=0.01&&amount<=10000;
  const car=cars.find(c=>c.id===carId);
  async function save() {
    if(inFlight.current||!valid||!carId||!date)return;
    inFlight.current=true;setSaving(true);setError("");setSaved(false);
    const key=JSON.stringify([date,carId,amount]);
    if(request.current?.key!==key)request.current={key,id:crypto.randomUUID()};
    try {
      const e=await api.post<Entry>("/api/admin/additional-mileage",{id:request.current.id,date,carId,km:amount});
      setEntries(prev=>[e,...prev.filter(x=>x.id!==e.id)].slice(0,30));setKm("");request.current=null;setSaved(true);
    }catch(e){setError((e as Error).message);}
    finally{inFlight.current=false;setSaving(false);}
  }
  return <div>
    <BackRow onBack={back}/><div className="header"><h1>Додатковий пробіг</h1><div className="hint">Без створення поїздки. Враховується у статистиці машин.</div></div>
    {error&&<div className="empty-state" role="alert">{error}{!cars.length&&<button onClick={load}>Повторити</button>}</div>}
    {saved&&<div className="hint" role="status" style={{padding:"0 12px"}}>✓ Пробіг збережено</div>}
    {loading?<div className="empty-state">Завантаження…</div>:<>
      <div className="list">
        <div className="field"><label htmlFor="extra-date">Дата</label><input id="extra-date" type="date" max={todayISO()} value={date} disabled={saving} onChange={e=>{setDate(e.target.value);setSaved(false);}}/></div>
        <div className="field"><label htmlFor="extra-car">Автомобіль</label><CompactSelect id="extra-car" title="Оберіть автомобіль" value={carId} options={[{value:"",label:"Оберіть автомобіль"},...cars.filter(c=>c.active).map(c=>({value:c.id,label:c.plate?c.name+" · "+c.plate:c.name}))]} onChange={v=>{if(!saving){setCarId(v);setSaved(false);}}}/></div>
        <div className="field"><label htmlFor="extra-km">Пройдена відстань, км</label><input id="extra-km" value={km} inputMode="decimal" placeholder="Наприклад, 45" disabled={saving} onChange={e=>{setKm(e.target.value);setSaved(false);}}/>
          {valid&&car&&<div className="hint">Розрахункова витрата: {car.fuelLitersPer100Km==null?"норму не задано":fmt(Math.round(amount*car.fuelLitersPer100Km)/100)+" л"}</div>}
        </div>
      </div>
      {entries.length>0&&<><div className="header"><h2>Останні записи</h2></div><div className="list">{entries.map(e=><div className="cell" key={e.id}><span className="cell-title">{cars.find(c=>c.id===e.carId)?.name??e.carId}<span className="hint" style={{display:"block"}}>{e.date}</span></span><span className="badge">{fmt(e.kmHundredths/100)} км</span></div>)}</div></>}
      <MainButton text={saving?"Зберігаємо…":"Зберегти"} disabled={saving||!valid||!carId||!date||date>todayISO()} onClick={save}/>
    </>}
  </div>;
}
