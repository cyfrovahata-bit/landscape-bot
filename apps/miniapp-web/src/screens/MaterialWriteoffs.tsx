import {useEffect,useState} from "react";
import {api} from "../lib/api";
import {BackRow} from "../components/BackRow";
import {useTelegramBackButton} from "../lib/telegram";
type Row={moveId:string;date:string;time:string;foremanName:string|null;foremanTgId:string;materialName:string;qty:number;unit:string;purpose:string|null;hasPhoto:boolean};
export function MaterialWriteoffs({onBack}:{onBack:()=>void}){
 const [rows,setRows]=useState<Row[]>([]),[loading,setLoading]=useState(true),[error,setError]=useState(""),[photos,setPhotos]=useState<Record<string,string>>({});
 useTelegramBackButton(onBack);
 useEffect(()=>{api.get<Row[]>("/api/materials/writeoffs").then(setRows).catch(e=>setError(e.message)).finally(()=>setLoading(false));},[]);
 const groups=new Map<string,Row[]>();
 for(const r of rows){const key=/^MMV_[0-9a-f-]{36}_\d+$/i.test(r.moveId)?r.moveId.replace(/_\d+$/,""):r.moveId;groups.set(key,[...(groups.get(key)??[]),r]);}
 return <div className="design-controls"><BackRow onBack={onBack} onHome={onBack}/><div className="header"><h1>Історія списань</h1><div className="hint">Останні операції</div></div>{error&&<div className="empty-state" role="alert">{error}</div>}{loading?<div className="empty-state">Завантаження…</div>:!rows.length?<div className="empty-state">Списань немає</div>:<div className="list">{[...groups.entries()].map(([key,items])=>{const first=items[0],photo=items.find(i=>i.hasPhoto);return <div className="cell" key={key} style={{display:"block",cursor:"default"}}><strong>{first.foremanName??"Бригадир"}</strong><div className="hint">{first.date} · {new Date(first.time).toLocaleTimeString("uk-UA",{timeZone:"Europe/Kyiv",hour:"2-digit",minute:"2-digit"})}</div><div style={{marginTop:6}}>Причина: {first.purpose||"Не вказано (старий запис)"}</div>{items.map(i=><div key={i.moveId} style={{display:"flex",gap:8,justifyContent:"space-between",marginTop:6}}><span style={{minWidth:0,overflowWrap:"anywhere"}}>{i.materialName}</span><span className="badge">{i.qty} {i.unit}</span></div>)}{photo&&(photos[photo.moveId]?<img src={photos[photo.moveId]} alt="Фото списаного матеріалу" style={{width:"100%",maxHeight:360,objectFit:"contain",marginTop:8,borderRadius:10}}/>:<button className="chip" style={{marginTop:8}} onClick={()=>api.get<{photo:string}>("/api/materials/writeoffs/"+encodeURIComponent(photo.moveId)+"/photo").then(r=>setPhotos(p=>({...p,[photo.moveId]:r.photo}))).catch(e=>setError(e.message))}>Переглянути фото</button>)}</div>;})}</div>}</div>;
}
