import {useEffect,useRef,useState} from "react";
import {api} from "../lib/api";
import {BackRow} from "../components/BackRow";
import {MainButton} from "../components/MainButton";
import {CompactSelect} from "../components/CompactSelect";
import {useTelegramBackButton} from "../lib/telegram";
type User={tgId:string;pib:string;username:string|null;role:string;active:boolean;comment:string|null};
export function AdminUsers({onBack,myId}:{onBack:()=>void;myId:string}){
 const [users,setUsers]=useState<User[]>([]),[roles,setRoles]=useState<string[]>([]);
 const [query,setQuery]=useState(""),[selected,setSelected]=useState<User|null>(null),[role,setRole]=useState("");
 const [loading,setLoading]=useState(true),[saving,setSaving]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState("");
 const pending=useRef(false);
 function load(){setLoading(true);setError("");api.get<{users:User[];roles:string[]}>("/api/admin/users").then(r=>{setUsers(r.users);setRoles(r.roles);}).catch(e=>setError(e.message)).finally(()=>setLoading(false));}
 useEffect(load,[]);
 function back(){if(pending.current)return;if(selected){setSelected(null);setError("");}else onBack();}
 useTelegramBackButton(back);
 function edit(u:User){setSelected(u);setRole(u.role.trim());setError("");setNotice("");}
 async function save(){if(!selected||pending.current||!role||role===selected.role.trim())return;
  pending.current=true;setSaving(true);setError("");
  try{const u=await api.put<User>("/api/admin/users/"+encodeURIComponent(selected.tgId)+"/role",{role});setUsers(prev=>prev.map(x=>x.tgId===u.tgId?u:x));setSelected(null);setNotice("Роль збережено: "+u.pib);}
  catch(e){setError((e as Error).message);}
  finally{pending.current=false;setSaving(false);}
 }
 async function remove(){
  if(!selected||pending.current||selected.tgId===myId)return;
  if(!window.confirm("Видалити користувача «"+selected.pib+"»? Доступ буде закрито, історія звітів залишиться."))return;
  pending.current=true;setSaving(true);setError("");
  try{await api.del("/api/admin/users/"+encodeURIComponent(selected.tgId));setUsers(prev=>prev.filter(x=>x.tgId!==selected.tgId));setNotice("Користувача видалено: "+selected.pib);setSelected(null);}
  catch(e){setError((e as Error).message);}
  finally{pending.current=false;setSaving(false);}
 }
 const filtered=users.filter(u=>(u.pib+" "+u.tgId+" "+(u.username??"")+" "+u.role).toLocaleLowerCase("uk-UA").includes(query.trim().toLocaleLowerCase("uk-UA")));
 return <div className="design-controls"><BackRow onBack={back}/><div className="header"><h1>{selected?"Редагування ролі":"Користувачі"}</h1><div className="hint">{selected?"Зміни зберігаються в таблиці та базі":"Довідник «КОРИСТУВАЧІ» · "+users.length+" осіб"}</div></div>
 {error&&<div className="empty-state" role="alert">{error}{!selected&&<button onClick={load}>Повторити</button>}</div>}
 {notice&&<div className="hint" role="status" style={{padding:"0 12px"}}>{notice}</div>}
 {loading?<div className="empty-state">Завантаження…</div>:selected?<><div className="list"><div className="cell"><span className="cell-title"><strong>{selected.pib||selected.tgId}</strong><span className="hint" style={{display:"block"}}>{selected.username?"@"+selected.username.replace(/^@/,"")+" · ":""}{selected.tgId}</span></span><span className={"badge "+(selected.active?"ok":"")}>{selected.active?"Активний":"Неактивний"}</span></div>
 <div className="field"><label htmlFor="user-role">Роль</label><CompactSelect id="user-role" title="Оберіть роль" value={role} options={[...new Set([role,...roles])].map(r=>({value:r,label:r||"Не задано"}))} onChange={v=>{if(!saving)setRole(v);}}/><div className="hint">Активність користувача не змінюється.{selected.tgId===myId?" Не можна забрати власні права адміністратора.":""}</div></div></div>
 {selected.tgId!==myId&&<div className="field"><button type="button" className="back-btn danger-text" onClick={()=>void remove()} disabled={saving}>Видалити користувача</button><div className="hint">Доступ буде закрито. Історія та звіти залишаться.</div></div>}
 <MainButton text={saving?"Зберігаємо…":"Зберегти роль"} disabled={saving||!role||role===selected.role.trim()} onClick={save}/></>:<>
 <div className="field"><input aria-label="Пошук користувача" placeholder="Пошук за ПІБ, роллю або Telegram ID" value={query} onChange={e=>setQuery(e.target.value)}/></div>
 <div className="list">{filtered.map(u=><button key={u.tgId} className="cell" onClick={()=>edit(u)}><span className="cell-title"><strong>{u.pib||u.tgId}</strong><span className="hint" style={{display:"block"}}>{u.role||"Роль не задана"} · {u.active?"Активний":"Неактивний"}</span></span><span className="cell-sub">›</span></button>)}</div>
 {!filtered.length&&<div className="empty-state">Користувачів не знайдено</div>}</>}
 </div>;
}
