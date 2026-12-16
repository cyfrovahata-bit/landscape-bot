import {useEffect,useRef,useState} from "react";
import {api} from "../lib/api";
import {BackRow} from "../components/BackRow";
import {CompactSelect} from "../components/CompactSelect";
import {MainButton} from "../components/MainButton";
import {useTelegramBackButton} from "../lib/telegram";
type Stock={warehouse:string;materialId:string;name:string;unit:string;quantity:number;available:number};
type Preview={token:string;source:string;duplicate:null|{actor:string;filename:string;createdAt:string};warnings:string[];inactive:{id:string;name:string}[];items:{warehouse:string;name:string;unit:string;quantity:number;current:number;isNew:boolean;conflict:boolean}[]};
const fmt=(n:number)=>n.toLocaleString("uk-UA",{maximumFractionDigits:3});
export function MaterialStock({mode,onBack,admin}:{mode:"stock"|"import";onBack:()=>void;admin:boolean}){
 const [ownWarehouse,setOwnWarehouse]=useState<string|null>(null);
 const [rows,setRows]=useState<Stock[]>([]),[query,setQuery]=useState(""),[warehouse,setWarehouse]=useState(""),[filter,setFilter]=useState("all"),[page,setPage]=useState(1);
 const [preview,setPreview]=useState<Preview|null>(null),[file,setFile]=useState<File|null>(null),[error,setError]=useState(""),[notice,setNotice]=useState(""),[busy,setBusy]=useState(false),[force,setForce]=useState(false);
 const [history,setHistory]=useState<{id:string;filename:string;createdAt:string;actor:string;count:number;mode:string}[]|null>(null);
 const lock=useRef(false);
 function back(){if(!lock.current)onBack();}
 useTelegramBackButton(back);
 useEffect(()=>{if(mode==="stock"){api.get<Stock[]>("/api/material-stock").then(setRows).catch(e=>setError(e.message));api.get<{ownWarehouse:string|null}>("/api/material-stock/role").then(r=>setOwnWarehouse(r.ownWarehouse)).catch(()=>{});}},[mode]);
 useEffect(()=>setPage(1),[query,warehouse,filter,preview]);
 async function inspect(){if(!file||lock.current)return;lock.current=true;setBusy(true);setError("");setPreview(null);setNotice("");setForce(false);
 try{setPreview(await api.upload<Preview>("/api/material-stock/preview?mode=inventory",file,"file"));}catch(e){setError((e as Error).message);}finally{lock.current=false;setBusy(false);}}
 async function commit(){if(!preview||lock.current)return;lock.current=true;setBusy(true);setError("");
 try{const r=await api.post<{count:number;deactivated?:number}>("/api/material-stock/commit",{token:preview.token,force,confirmSnapshot:true});setNotice("Імпортовано "+r.count+" позицій · Деактивовано: "+(r.deactivated??0));setPreview(null);setFile(null);}catch(e){setError((e as Error).message);}finally{lock.current=false;setBusy(false);}}
 const stock=rows.filter(r=>r.quantity!==0&&(!warehouse||r.warehouse===warehouse)&&r.name.toLocaleLowerCase("uk-UA").includes(query.toLocaleLowerCase("uk-UA"))&&(filter==="all"||filter==="available"&&r.quantity>0||filter==="empty"&&r.quantity<0)).sort((a,b)=>a.name.localeCompare(b.name,"uk"));
 const previewRows=preview?.items.filter(r=>r.name.toLocaleLowerCase("uk-UA").includes(query.toLocaleLowerCase("uk-UA")))??[];
 return <div className="design-controls"><BackRow onBack={back} onHome={back}/><div className="header"><h1>{mode==="stock"?"Залишки матеріалів":"Імпорт з Excel"}</h1></div>
 {error&&<div className="empty-state" role="alert">{error}</div>}{notice&&<div className="hint" role="status">{notice}</div>}
 {mode==="stock"?<><div className="field"><input placeholder="Пошук матеріалу" value={query} onChange={e=>setQuery(e.target.value)}/><CompactSelect id="material-stock-warehouse" title="Оберіть склад" value={warehouse} onChange={setWarehouse} options={[{value:"",label:"Усі склади"},...[...new Set(["Основний склад",...(ownWarehouse?[ownWarehouse]:[]),...rows.map(r=>r.warehouse)])].sort().map(w=>({value:w,label:w}))]}/><CompactSelect id="material-stock-filter" title="Наявність матеріалів" value={filter} onChange={setFilter} options={[{value:"all",label:"Усі залишки"},{value:"available",label:"В наявності"},{value:"empty",label:"Від’ємні залишки"}]}/></div>
 <div className="section-title">Позицій: {stock.length}</div><div className="list">{stock.slice(0,page*50).map(r=><div key={r.warehouse+r.materialId} className="cell" style={{padding:"8px 12px",gap:8,minHeight:44,flexWrap:"nowrap",alignItems:"center"}}><span className="cell-title" style={{fontSize:14,minWidth:0,flex:"1 1 0%",whiteSpace:"normal",overflowWrap:"anywhere"}}>{r.name}{!warehouse&&<span className="hint" style={{display:"block",fontSize:11}}>{r.warehouse}</span>}</span><span className="badge" style={{whiteSpace:"nowrap",flex:"0 0 auto",textAlign:"right"}}>{fmt(r.quantity)} {r.unit}{r.available!==r.quantity&&<span className="hint" style={{display:"block",fontSize:11}}>Доступно {fmt(r.available)}</span>}</span></div>)}</div>{stock.length>page*50&&<MainButton text="Показати ще 50" onClick={()=>setPage(x=>x+1)}/>}</>:<>
 <div className="field"><label>Інвентарна відомість</label><div className="hint">Повна відомість усіх складів. Колонка «На кінець» замінює залишки. Відсутні матеріали стануть неактивними.</div><input type="file" accept=".xlsx" disabled={busy} onChange={e=>{setFile(e.target.files?.[0]??null);setPreview(null);setNotice("");}}/></div>
 <MainButton text={busy?"Обробка…":"Перевірити файл"} disabled={!file||busy} onClick={inspect}/>
 {preview&&<><div className="section-title">Перевірка · {preview.items.length} поз. · {preview.source}</div><div className="hint" style={{padding:12}}>Нових: {preview.items.filter(i=>i.isNew).length} · Неактивних: {preview.inactive.length} · Конфліктів: {preview.items.filter(i=>i.conflict).length}</div>
 {preview.duplicate&&<div className="list"><div className="cell" style={{display:"block"}}><strong>Цей файл або його вміст уже імпортовано</strong><div className="hint">{preview.duplicate.filename} · {new Date(preview.duplicate.createdAt).toLocaleString("uk-UA")}</div>{admin&&<label><input type="checkbox" checked={force} onChange={e=>setForce(e.target.checked)}/> Підтверджую повторне встановлення залишків</label>}</div></div>}
 {preview.warnings.length>0&&<div className="field"><details><summary>Пропущені рядки ({preview.warnings.length})</summary>{preview.warnings.map((w,i)=><div key={i}>{w}</div>)}</details><div className="hint">Виправте файл перед імпортом.</div></div>}
 <div className="field"><input placeholder="Пошук у файлі" value={query} onChange={e=>setQuery(e.target.value)}/></div><div className="list">{previewRows.slice(0,page*50).map((r,i)=><div className="cell" key={i} style={{padding:"8px 12px",gap:8,flexWrap:"nowrap",alignItems:"center"}}><span className="cell-title" style={{fontSize:14,minWidth:0,flex:"1 1 0%",whiteSpace:"normal",overflowWrap:"anywhere"}}>{r.name}<span className="hint" style={{display:"block",fontSize:11}}>{r.warehouse}{r.isNew?" · Новий":""}{r.conflict?" · Конфлікт":""}</span></span><span className="badge" style={{whiteSpace:"nowrap",flex:"0 0 auto",textAlign:"right"}}>{fmt(r.current)} → {fmt(r.quantity)}</span></div>)}</div>{previewRows.length>page*50&&<MainButton text="Показати ще 50" onClick={()=>setPage(p=>p+1)}/>}
 {preview.inactive.length>0&&<details className="field"><summary>Стануть неактивними ({preview.inactive.length})</summary>{preview.inactive.map(i=><div key={i.id}>{i.name}</div>)}</details>}
 <MainButton text="Підтвердити імпорт" disabled={busy||preview.items.some(i=>i.conflict)||!!preview.duplicate&&!force||!!preview.warnings.length} onClick={()=>{if(window.confirm("Підтвердити повну інвентаризацію? Відсутні матеріали стануть неактивними."))void commit();}}/></>}
 <div className="field"><button className="chip" disabled={busy} onClick={()=>api.get<NonNullable<typeof history>>("/api/material-stock/history").then(setHistory).catch(e=>setError(e.message))}>Історія імпорту</button></div>
 {history&&<div className="list">{history.map(h=><div className="cell" key={h.id}><span className="cell-title">{h.filename}<span className="hint" style={{display:"block"}}>{new Date(h.createdAt).toLocaleString("uk-UA")} · TG {h.actor} · {h.mode==="add"?"Поповнення":"Інвентаризація"}</span></span><span className="badge">{h.count}</span></div>)}</div>}</>}
 </div>;
}
