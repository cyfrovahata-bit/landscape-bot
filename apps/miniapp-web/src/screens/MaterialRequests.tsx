import {useEffect,useRef,useState} from "react";
import {api,type Material} from "../lib/api";
import {BackRow} from "../components/BackRow";
import {MainButton} from "../components/MainButton";
import {useTelegramBackButton} from "../lib/telegram";
import {iconText} from "../components/RoadIcon";
type Status="SENT"|"PREPARED"|"COMPLETED";
type Item={materialId:string;materialName:string;unit:string;ordered:number;prepared:number|null};
type Request={id:string;foremanName:string;status:Status;items:Item[];createdAt:string;preparedAt:string|null;preparedBy:string|null;completedAt:string|null;completedBy:string|null};
const number=(s:string)=>Number(s.trim().replace(",","."));
const valid=(s:string,zero=false)=>/^\d+(\.\d{1,3})?$/.test(s.trim().replace(",","."))&&number(s)>=(zero?0:0.001)&&number(s)<=1e9;
const fmt=(n:number)=>new Intl.NumberFormat("uk-UA",{maximumFractionDigits:3}).format(n);
const date=(s:string)=>new Date(s).toLocaleString("uk-UA",{timeZone:"Europe/Kyiv"});
export function MaterialRequests({mode,onBack}:{mode:"create"|"list";onBack:()=>void}){
 const [view,setView]=useState<"create"|"list"|"detail">(mode);
 const [warehouse,setWarehouse]=useState<boolean|null>(null);
 const [requests,setRequests]=useState<Request[]>([]);
 const [stock,setStock]=useState<Record<string,number>>({});
 const [materials,setMaterials]=useState<Material[]>([]);
 const [picked,setPicked]=useState<Record<string,string>>({});
 const [prepared,setPrepared]=useState<Record<string,string>>({});
 const [query,setQuery]=useState("");
 const [status,setStatus]=useState<Status>("SENT");
 const [selected,setSelected]=useState<Request|null>(null);
 const [loading,setLoading]=useState(true);
 const [saving,setSaving]=useState(false);
 const [error,setError]=useState("");
 const [notice,setNotice]=useState("");
 const id=useRef<string|null>(null);
 const inFlight=useRef(false);
 function load(){api.get<{warehouse:string;materialId:string;quantity:number;available:number}[]>("/api/material-stock").then(rows=>setStock(Object.fromEntries(rows.filter(r=>r.warehouse==="Основний склад").map(r=>[r.materialId,r.available])))).catch(()=>{});setLoading(true);setError("");Promise.all([api.get<{isWarehouse:boolean;requests:Request[]}>("/api/material-requests"),api.get<Material[]>("/api/dictionaries/materials")]).then(([r,m])=>{setWarehouse(r.isWarehouse);setRequests(r.requests);setMaterials(m);if(r.isWarehouse&&view==="create")setView("list");}).catch(e=>setError(e.message)).finally(()=>setLoading(false));}
 useEffect(load,[]);
 function back(){if(inFlight.current)return;if(view==="detail"){setView("list");setSelected(null);setError("");}else if(view==="create"&&Object.keys(picked).length){if(window.confirm("Вийти без збереження заявки?"))onBack();}else onBack();}
 useTelegramBackButton(back);
 function toggle(m:Material){setPicked(p=>{const n={...p};if(m.id in n)delete n[m.id];else n[m.id]="1";return n;});}
 function open(r:Request){setSelected(r);setPrepared(Object.fromEntries(r.items.map(i=>[i.materialId,String(i.prepared??(i.materialId in stock?Math.max(0,Math.min(i.ordered,stock[i.materialId])):0))])));setError("");setNotice("");setView("detail");}
 function upsert(r:Request){setRequests(rows=>[r,...rows.filter(x=>x.id!==r.id)]);setSelected(r);}
 async function submit(){
  if(inFlight.current||!Object.keys(picked).length||!Object.values(picked).every(v=>valid(v)))return;
  inFlight.current=true;setSaving(true);setError("");
  try{id.current??=crypto.randomUUID();const r=await api.post<Request>("/api/material-requests",{id:id.current,items:Object.entries(picked).map(([materialId,v])=>({materialId,ordered:number(v)}))});upsert(r);setPicked({});id.current=null;setStatus("SENT");setNotice("Заявку направлено");setView("list");}
  catch(e){setError((e as Error).message);}
  finally{inFlight.current=false;setSaving(false);}
 }
 async function process(kind:"prepare"|"complete"){
  if(!selected||inFlight.current)return;
  if(kind==="prepare"&&!selected.items.every(i=>valid(prepared[i.materialId]??"",true)))return;
  if(kind==="complete"&&!window.confirm("Підтвердити видачу підготовлених матеріалів?"))return;
  inFlight.current=true;setSaving(true);setError("");
  try{const r=await api.put<Request>("/api/material-requests/"+encodeURIComponent(selected.id)+"/"+kind,kind==="prepare"?{items:selected.items.map(i=>({materialId:i.materialId,prepared:number(prepared[i.materialId])}))}:{});upsert(r);setStatus(r.status);setNotice(kind==="prepare"?"Заявку оброблено":"Заявку виконано");setView("list");}
  catch(e){setError((e as Error).message);}
  finally{inFlight.current=false;setSaving(false);}
 }
 const label=(s:Status)=>s==="SENT"?(warehouse?"Отримані":"Направлені"):s==="PREPARED"?"Оброблені":"Виконані";
 const filtered=materials.filter(m=>m.name.toLocaleLowerCase("uk-UA").includes(query.trim().toLocaleLowerCase("uk-UA")));
 return <div className="design-controls"><BackRow onBack={back} onHome={onBack}/><div className="header"><h1>{view==="create"?"Створити заявку":view==="detail"?"Заявка на матеріали":"Мої заявки"}</h1></div>
 {error&&<div className="empty-state" role="alert">{error}{warehouse===null&&<button onClick={load}>Повторити</button>}</div>}
 {notice&&<div className="hint" role="status" style={{padding:"0 12px"}}>{notice}</div>}
 {loading?<div className="empty-state">Завантаження…</div>:warehouse===null?null:view==="create"&&!warehouse?<><div className="field"><input aria-label="Пошук матеріалу" placeholder="Пошук матеріалу" value={query} onChange={e=>setQuery(e.target.value)}/></div><div className="section-title">Обрано {Object.keys(picked).length}</div><div className="list">{filtered.map(m=><div key={m.id} className="cell" style={{display:"block"}}>
 <label style={{display:"flex",alignItems:"center",gap:10}}><input type="checkbox" checked={m.id in picked} disabled={saving} onChange={()=>toggle(m)}/><span className="cell-title">{m.name}</span><span className="hint">{m.unit}</span>{m.id in stock&&<span className="badge" style={{whiteSpace:"nowrap"}}>{fmt(stock[m.id])}</span>}</label>
 {m.id in picked&&<div className="field" style={{margin:"8px 0 0"}}><label htmlFor={"qty-"+m.id}>Кількість, {m.unit}</label><input id={"qty-"+m.id} inputMode="decimal" value={picked[m.id]} disabled={saving} onChange={e=>setPicked(p=>({...p,[m.id]:e.target.value}))}/></div>}
 </div>)}</div>{!filtered.length&&<div className="empty-state">Матеріалів не знайдено</div>}<MainButton text={saving?"Відправляємо…":"Направити заявку"} disabled={saving||!Object.keys(picked).length||!Object.values(picked).every(v=>valid(v))} onClick={submit}/></>:view==="detail"&&selected?<><div className="list"><div className="cell"><span className="cell-title">{selected.foremanName}<span className="hint" style={{display:"block"}}>{date(selected.createdAt)}</span></span><span className="badge">{label(selected.status)}</span></div></div>
 <div className="section-title">Матеріали ({selected.items.length})</div><div className="list">{selected.items.map(i=><div key={i.materialId} className="cell" style={{display:"block"}}><strong>{i.materialName}</strong><div style={{display:"flex",justifyContent:"space-between",gap:8,marginTop:6}}><span className="hint">Замовлено: <strong>{fmt(i.ordered)} {i.unit}</strong></span><span className="hint">Підготовлено: <strong>{i.prepared===null?"—":fmt(i.prepared)+" "+i.unit}</strong></span></div>
 {warehouse&&selected.status==="SENT"&&<div className="field" style={{margin:"8px 0 0"}}><label style={{display:"flex",alignItems:"center",gap:8}}><input type="checkbox" checked={number(prepared[i.materialId]??"0")>0} disabled={saving} onChange={e=>setPrepared(p=>({...p,[i.materialId]:e.target.checked?String(i.materialId in stock?Math.max(0,Math.min(i.ordered,stock[i.materialId])):i.ordered):"0"}))}/>Є в наявності {i.materialId in stock?"· "+fmt(stock[i.materialId])+" "+i.unit:""}</label><label htmlFor={"prep-"+i.materialId}>Підготувати, {i.unit}</label><input id={"prep-"+i.materialId} inputMode="decimal" value={prepared[i.materialId]??"0"} disabled={saving} onChange={e=>setPrepared(p=>({...p,[i.materialId]:e.target.value}))}/></div>}
 </div>)}</div>{selected.preparedAt&&<div className="hint" style={{padding:12}}>Підготував: {selected.preparedBy} · {date(selected.preparedAt)}</div>}{selected.completedAt&&<div className="hint" style={{padding:12}}>Видав: {selected.completedBy} · {date(selected.completedAt)}</div>}
 {warehouse&&selected.status==="SENT"&&<MainButton text={saving?"Зберігаємо…":"Обробити та сповістити бригадира"} disabled={saving||!selected.items.every(i=>valid(prepared[i.materialId]??"",true))} onClick={()=>process("prepare")}/>}
 {warehouse&&selected.status==="PREPARED"&&<MainButton text={saving?"Зберігаємо…":"Підтвердити видачу"} disabled={saving} onClick={()=>process("complete")}/>}</>:<>
 <div className="tabs stats-tabs" style={{display:"flex",gap:6,padding:"0 12px 10px"}}>{(["SENT","PREPARED","COMPLETED"] as const).map(s=><button key={s} type="button" className={"unit-tab"+(status===s?" selected":"")} aria-pressed={status===s} style={{flex:1}} onClick={()=>setStatus(s)}>{label(s)} ({requests.filter(r=>r.status===s).length})</button>)}</div>
 <div className="field"><button className="chip" onClick={load}>Оновити</button></div>
 <div className="list">{requests.filter(r=>r.status===status).map(r=><button key={r.id} className="cell" onClick={()=>open(r)}><span className="cell-title"><strong>{warehouse?r.foremanName:"Заявка "+r.id.slice(0,8)}</strong><span className="hint" style={{display:"block"}}>{date(r.createdAt)} · {r.items.length} поз.</span></span><span className="cell-sub">›</span></button>)}</div>
 {!requests.some(r=>r.status===status)&&<div className="empty-state">Немає заявок</div>}
 {!warehouse&&<MainButton text={iconText("➕ Створити заявку")} onClick={()=>{setView("create");setNotice("");setError("");}}/>}
 </>}</div>;
}
