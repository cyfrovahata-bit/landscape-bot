import {useEffect,useState} from "react";
import {api} from "../lib/api";
import {todayISO} from "../lib/date";
import {BackRow} from "../components/BackRow";
import {CompactSelect} from "../components/CompactSelect";
import {MainButton} from "../components/MainButton";
import {useTelegramBackButton} from "../lib/telegram";

type Row={moveId:string;date:string;time:string;foremanTgId:string;foremanName:string|null;objectId:string;objectName:string|null;materialName:string;qty:number|null;unit:string};
const format=new Intl.NumberFormat("uk-UA",{maximumFractionDigits:3});
const lower=(s:string)=>s.toLocaleLowerCase("uk-UA");
function options(rows:Row[],id:(r:Row)=>string,label:(r:Row)=>string){
 return [...new Map(rows.map(r=>[id(r),label(r)])).entries()].filter(([id])=>id).map(([value,label])=>({value,label})).sort((a,b)=>a.label.localeCompare(b.label,"uk"));
}
export function MaterialIssues({onBack}:{onBack:()=>void}){
 const [from,setFrom]=useState(()=>todayISO().slice(0,8)+"01"),[to,setTo]=useState(todayISO),[rows,setRows]=useState<Row[]>([]),[admin,setAdmin]=useState(false),[object,setObject]=useState(""),[foreman,setForeman]=useState(""),[query,setQuery]=useState(""),[page,setPage]=useState(1),[loading,setLoading]=useState(true),[error,setError]=useState(""),[refresh,setRefresh]=useState(0);
 useTelegramBackButton(onBack);
 useEffect(()=>{
  let active=true;setLoading(true);setError("");setRows([]);setObject("");setForeman("");
  if(!from||!to||from>to){setError("Оберіть коректний період");setLoading(false);return;}
  api.get<{isAdmin:boolean;rows:Row[]}>(`/api/materials/issues?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`).then(r=>{if(active){setRows(r.rows);setAdmin(r.isAdmin);}}).catch(e=>{if(active)setError(e.message);}).finally(()=>{if(active)setLoading(false);});
  return()=>{active=false;};
 },[from,to,refresh]);
 useEffect(()=>setPage(1),[from,to,object,foreman,query]);
 const groups=new Map<string,Row[]>();
 for(const r of rows){const key=/^MMV_[0-9a-f-]{36}_\d+$/i.test(r.moveId)?r.moveId.replace(/_\d+$/,""):r.moveId;groups.set(key,[...(groups.get(key)??[]),r]);}
 const q=lower(query.trim());
 const visible=[...groups.entries()].filter(([,items])=>{const r=items[0];return (!object||r.objectId===object)&&(!foreman||r.foremanTgId===foreman)&&(!q||items.some(i=>lower([i.materialName,i.objectName??i.objectId,i.foremanName??""].join(" ")).includes(q)));});
 return <div className="design-controls">
  <BackRow onBack={onBack} onHome={onBack}/><div className="header"><h1>Історія видачі</h1><div className="hint">{admin?"Усі бригадири":"Мої видачі"}</div></div>
  <div className="grid-2"><div className="field field-flush"><label>Від</label><input type="date" value={from} max={to} onChange={e=>setFrom(e.target.value)}/></div><div className="field field-flush"><label>До</label><input type="date" min={from} max={todayISO()} value={to} onChange={e=>setTo(e.target.value)}/></div></div>
  <div className="field"><CompactSelect id="issues-object" title="Об’єкт" value={object} onChange={setObject} options={[{value:"",label:"Усі об’єкти"},...options(rows,r=>r.objectId,r=>r.objectName??r.objectId)]}/>{admin&&<CompactSelect id="issues-foreman" title="Бригадир" value={foreman} onChange={setForeman} options={[{value:"",label:"Усі бригадири"},...options(rows,r=>r.foremanTgId,r=>r.foremanName??r.foremanTgId)]}/>}<input placeholder="Пошук матеріалу або об’єкта" value={query} onChange={e=>setQuery(e.target.value)}/></div>
  {loading?<div className="empty-state">Завантаження…</div>:error?<div className="empty-state" role="alert">{error}<button className="chip" onClick={()=>setRefresh(n=>n+1)}>Повторити</button></div>:<>
   <div className="section-title">Видач: {visible.length}</div>{!visible.length?<div className="empty-state">Видач за вибраними умовами немає</div>:<div className="list">{visible.slice(0,page*50).map(([key,items])=>{const first=items[0];return <div className="cell" key={key} style={{display:"block",cursor:"default"}}><strong style={{overflowWrap:"anywhere"}}>{first.objectName??first.objectId??"Об’єкт"}</strong><div className="hint">{first.date} · {new Date(first.time).toLocaleTimeString("uk-UA",{timeZone:"Europe/Kyiv",hour:"2-digit",minute:"2-digit"})}</div>{admin&&<div className="hint">{first.foremanName??"Бригадир "+first.foremanTgId}</div>}{items.map(i=><div key={i.moveId} style={{display:"flex",gap:8,alignItems:"center",justifyContent:"space-between",marginTop:8}}><span style={{minWidth:0,flex:"1 1 0%",overflowWrap:"anywhere"}}>{i.materialName}</span><span className="badge" style={{flexShrink:0,whiteSpace:"nowrap"}}>{i.qty==null?"—":format.format(i.qty)} {i.unit}</span></div>)}</div>;})}</div>}{visible.length>page*50&&<MainButton text="Показати ще 50" onClick={()=>setPage(p=>p+1)}/>}
  </>}
 </div>;
}
