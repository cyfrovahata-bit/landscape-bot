import { iconText } from "../components/RoadIcon";
import { useEffect, useState, useRef } from "react";
import { api, type Material, type WorkObject } from "../lib/api";
import { useClearErrorOnSuccess } from "../lib/useClearErrorOnSuccess";
import { todayISO } from "../lib/date";
import { haptic, useTelegramBackButton } from "../lib/telegram";
import { BackRow } from "../components/BackRow";
import {MaterialStock} from "./MaterialStock";
import {PhotoButton} from "../components/PhotoButton";
import {MaterialIssues} from "./MaterialIssues";
import {MaterialWriteoffs} from "./MaterialWriteoffs";
import {parseMaterialQuantity,materialQuantityAllowed,stepMaterialQuantity} from "../lib/materialQuantity";
import { MainButton } from "../components/MainButton";

type MoveType = "ISSUE" | "RETURN" | "WRITEOFF" | "ADJUST";
const MOVE_TYPES: { value: MoveType; label: string; icon: string }[] = [
  { value: "ISSUE", label: "Видача", icon: "📤" },
  { value: "RETURN", label: "Повернення", icon: "📥" },
  { value: "WRITEOFF", label: "Списання", icon: "🗑" },
  { value: "ADJUST", label: "Коригування", icon: "🛠" },
];

type Item = { materialId: string; materialName: string; unit: string; qty: string };
type Stage = "type" | "object" | "materials" | "review";

export function Materials({ onBack, onSaved, onRequests }: { onBack: () => void; onSaved: () => void; onRequests: (mode:"create"|"list")=>void }) {
  const [stockAccess,setStockAccess]=useState({admin:false,allowed:false});
  const [issueHistory,setIssueHistory]=useState(false);
  const [writeoffHistory,setWriteoffHistory]=useState(false);
  const [reason,setReason]=useState("");
  const [photo,setPhoto]=useState<Blob|null>(null);
  const [photoPreview,setPhotoPreview]=useState("");
  const [photoBusy,setPhotoBusy]=useState(false);
  const [stockMode,setStockMode]=useState<"stock"|"import"|null>(null);
  const [isWarehouse,setIsWarehouse]=useState<boolean|null>(null);
  const [ownStock,setOwnStock]=useState<{materialId:string;quantity:number;own:boolean}[]>([]);
  const [stockError,setStockError]=useState("");
  const [stockLoading,setStockLoading]=useState(true);
  const operationId=useRef<string|null>(null);
  const [objects, setObjects] = useState<WorkObject[]>([]);
  const [materials, setMaterials] = useState<Material[]>([]);
  const [objectId, setObjectId] = useState("");
  const [moveType, setMoveType] = useState<MoveType | null>(null);
  const [items, setItems] = useState<Item[]>([]);
  const [selectedExpanded, setSelectedExpanded] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useClearErrorOnSuccess(setError);

  const [stage, setStage] = useState<Stage>("type");
  const [history, setHistory] = useState<Stage[]>([]);

  useEffect(() => {
    api.get<{admin:boolean;allowed:boolean}>("/api/material-stock/role").then(setStockAccess).catch(()=>{});
    api.get<{isWarehouse:boolean}>("/api/material-requests/role").then(r=>setIsWarehouse(r.isWarehouse)).catch(()=>{});
    api.get<{materialId:string;quantity:number;own:boolean}[]>("/api/material-stock").then(r=>setOwnStock(r.filter(i=>i.own))).catch(e=>setStockError(e.message)).finally(()=>setStockLoading(false));
    api.get<WorkObject[]>("/api/dictionaries/objects").then(setObjects).catch((e) => setError(e.message));
    api.get<Material[]>("/api/dictionaries/materials").then(setMaterials).catch((e) => setError(e.message));
  }, []);

  function goTo(next: Stage) {
    setHistory((h) => [...h, stage]);
    setStage(next);
  }

  function goBack() {
    if(issueHistory){setIssueHistory(false);return;}
    if(writeoffHistory){setWriteoffHistory(false);return;}
    if(stockMode){setStockMode(null);return;}
    if (!history.length) {
      onBack();
      return;
    }
    setStage(history[history.length - 1]);
    setHistory((h) => h.slice(0, -1));
  }

  // Otherwise Telegram's native back gesture/button exits the whole mini app
  // instead of stepping back one stage, same as the in-app "‹ Назад" row.
  useTelegramBackButton(goBack);

  function pickMoveType(mt: MoveType) {
    if(mt!==moveType){setItems([]);setObjectId("");operationId.current=null;setReason("");setPhoto(null);setPhotoPreview("");}
    setMoveType(mt);
    setError(null);
    haptic("selection");
    goTo(mt==="RETURN"||mt==="WRITEOFF"?"materials":"object");
  }

  function pickObject(o: WorkObject) {
    setObjectId(o.id);
    setError(null);
    haptic("selection");
    goTo("materials");
  }

  function toggleMaterial(m: Material) {
    const exists = items.some((it) => it.materialId === m.id);
    if (exists) {
      setItems((prev) => prev.filter((it) => it.materialId !== m.id));
    } else {
      setItems((prev) => [...prev, { materialId: m.id, materialName: m.name, unit: m.unit, qty: String(Math.min(1,available(m.id))) }]);
    }
    haptic("selection");
  }

  function available(materialId:string){
    return moveType==="ADJUST"?1e9:Math.max(0,ownStock.find(i=>i.materialId===materialId)?.quantity??0);
  }
  const quantitiesValid=items.length>0&&items.every(it=>materialQuantityAllowed(it.qty,available(it.materialId)));
  function setQty(materialId: string, qty: string) {
    setItems((prev) => prev.map((it) => (it.materialId === materialId ? { ...it, qty } : it)));
  }

  function removeItem(materialId: string) {
    setItems((prev) => prev.filter((it) => it.materialId !== materialId));
  }

  async function pickPhoto(file:File){
    setPhotoBusy(true);setError(null);
    const url=URL.createObjectURL(file);
    try{
      const image=new Image();image.src=url;await image.decode();
      const canvas=document.createElement("canvas"),scale=Math.min(1,1280/Math.max(image.naturalWidth,image.naturalHeight));canvas.width=Math.max(1,Math.round(image.naturalWidth*scale));canvas.height=Math.max(1,Math.round(image.naturalHeight*scale));
      const ctx=canvas.getContext("2d");if(!ctx)throw Error("Не вдалося підготувати фото");ctx.fillStyle="#fff";ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(image,0,0,canvas.width,canvas.height);
      const blob=await new Promise<Blob|null>(r=>canvas.toBlob(r,"image/jpeg",0.78));if(!blob||blob.size>1024*1024)throw Error("Фото завелике. Оберіть менше фото");
      setPhoto(blob);setPhotoPreview(canvas.toDataURL("image/jpeg",0.5));
    }catch(e){setError("Не вдалося відкрити фото. Оберіть інше зображення.");}finally{URL.revokeObjectURL(url);setPhotoBusy(false);}
  }

  async function save() {
    if(!quantitiesValid||saving||photoBusy||moveType==="WRITEOFF"&&!reason.trim())return;
    setSaving(true);
    setError(null);
    try {
      operationId.current??=crypto.randomUUID();
      const payload={date:todayISO(),objectId,moveType,items:items.map(it=>({...it,qty:parseMaterialQuantity(it.qty)})),requestId:operationId.current,...(moveType==="WRITEOFF"?{purpose:reason.trim()}:{})};
      if(moveType==="WRITEOFF"&&photo)await api.upload("/api/materials",photo,"photo",{payload:JSON.stringify(payload)});
      else await api.post("/api/materials",payload);
      onSaved();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  }

  const operationMaterials=moveType==="ADJUST"?materials:materials.filter(m=>ownStock.some(i=>i.materialId===m.id&&i.quantity>0));
  const objectName = objects.find((o) => o.id === objectId)?.name ?? "";
  const moveTypeInfo = MOVE_TYPES.find((mt) => mt.value === moveType);

  if(issueHistory)return <MaterialIssues onBack={()=>setIssueHistory(false)}/>;
  if(writeoffHistory)return <MaterialWriteoffs onBack={()=>setWriteoffHistory(false)}/>;
  if(stockMode)return <MaterialStock mode={stockMode} admin={stockAccess.admin} onBack={()=>setStockMode(null)}/>;
  return (
    <div className="design-controls">
      <BackRow onBack={goBack} onHome={onBack} />
      <div className="header">
        <h1>{iconText("🧱")} Матеріали</h1>
        <div className="hint">{todayISO()}</div>
      </div>

      {error && <div className="empty-state">{iconText("⚠️")} {error}</div>}

      {stage === "type" && (
        <>
          <div className="section-title">Заявки на склад</div>
          <div className="list">
            {isWarehouse!==true && <button className="cell" onClick={()=>onRequests("create")}><span className="setup-icon accent-green">{iconText("➕")}</span><span className="cell-title">Створити заявку</span><span className="cell-sub">›</span></button>}
            <button className="cell" onClick={()=>onRequests("list")}><span className="setup-icon accent-orange">{iconText("📋")}</span><span className="cell-title">Мої заявки</span><span className="cell-sub">›</span></button>
          </div>
          <div className="list"><button className="cell" onClick={()=>setStockMode("stock")}><span className="setup-icon accent-green">{iconText("📦")}</span><span className="cell-title">Залишки матеріалів</span><span className="cell-sub">›</span></button>{stockAccess.allowed&&<button className="cell" onClick={()=>setStockMode("import")}><span className="setup-icon accent-green">{iconText("📄")}</span><span className="cell-title">Імпорт з Excel</span><span className="cell-sub">›</span></button>}</div>
          <div className="list"><button className="cell" onClick={()=>setIssueHistory(true)}><span className="setup-icon accent-green">{iconText("📋")}</span><span className="cell-title">Історія видачі</span><span className="cell-sub">›</span></button><button className="cell" onClick={()=>setWriteoffHistory(true)}><span className="setup-icon accent-orange">{iconText("📋")}</span><span className="cell-title">Історія списань</span><span className="cell-sub">›</span></button></div>
          <div className="step-badge">{iconText("📦")} ТИП ОПЕРАЦІЇ</div>
          <div className="section-title">Що робимо?</div>
          <div className="list">
            {MOVE_TYPES.filter(mt => mt.value !== "ADJUST").map((mt) => (
              <button key={mt.value} className="cell" onClick={() => pickMoveType(mt.value)}>
                <span style={{ display: "flex", alignItems: "center", gap: 12 }}>
                  <span className="setup-icon accent-orange">{iconText(mt.icon)}</span>
                  <span className="cell-title">{mt.label}</span>
                </span>
                <span className="cell-sub">›</span>
              </button>
            ))}
          </div>
        </>
      )}

      {stage === "object" && (
        <>
          <div className="step-badge">{iconText("🏗")} ОБ'ЄКТ</div>
          <div className="section-title">{moveTypeInfo?.label} — куди/звідки?</div>
          <div className="list">
            {objects.map((o) => (
              <button key={o.id} className="cell" onClick={() => pickObject(o)}>
                <span style={{ display: "flex", alignItems: "center", gap: 12 }}>
                  <span className="setup-icon accent-orange">{iconText("🏗")}</span>
                  <span className="cell-title">{o.name}</span>
                </span>
                <span className="cell-sub">{o.address ?? "›"}</span>
              </button>
            ))}
          </div>
        </>
      )}

      {stage === "materials" && (
        <>
          <div className="step-badge">{iconText("🧱")} МАТЕРІАЛИ</div>
          <div className="section-title row">
            <span>Матеріали — Обрано {items.length}</span>
            {items.length > 0 && (
              <button className="chip" onClick={() => setItems([])}>
                {iconText("🗑")} Очистити вибір
              </button>
            )}
          </div>
          {items.length > 0 && (
            <div style={{ padding: "0 16px 8px" }}>
              <button className="back-btn" onClick={() => setSelectedExpanded((v) => !v)}>
                {selectedExpanded ? "▾ Сховати обрані" : "▸ Показати обрані"}
              </button>
              {selectedExpanded && <div className="hint">{items.map((it) => it.materialName).join(", ")}</div>}
            </div>
          )}
          <div className="list">
            {moveType!=="ADJUST"&&stockLoading&&<div className="empty-state">Завантаження вашого складу…</div>}
            {moveType!=="ADJUST"&&stockError&&<div className="empty-state">{stockError}</div>}
            {moveType!=="ADJUST"&&!stockLoading&&!stockError&&!operationMaterials.length&&<div className="empty-state">На вашому складі немає матеріалів</div>}
            {operationMaterials.map((m) => {
              const item = items.find((it) => it.materialId === m.id);
              return (
                <div
                  key={m.id}
                  className={`cell ${item ? "selected" : ""}`}
                  style={{ display: "block", cursor: "pointer" }}
                  onClick={() => !item && toggleMaterial(m)}
                >
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
                    <span style={{ display: "flex", alignItems: "center", gap: 12, minWidth: 0 }}>
                      <span className="setup-icon accent-orange">{iconText("🧱")}</span>
                      <span className="cell-title">{m.name}</span>
                    </span>
                    {!item && <span className="cell-sub">{moveType!=="ADJUST"?String(ownStock.find(i=>i.materialId===m.id)?.quantity??0):""} {m.unit}</span>}
                  </div>
                  {item && (
                    <div
                      className="stepper"
                      style={{ marginTop: 8 }}
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button onClick={() => ((parseMaterialQuantity(item.qty)??0) <= 1 ? removeItem(m.id) : setQty(m.id,stepMaterialQuantity(item.qty,-1,available(m.id))))}>−</button>
                      <input type="text" inputMode="decimal" aria-label={"Кількість, "+m.unit} value={item.qty} onChange={(e) => setQty(m.id,e.target.value)} />
                      <button disabled={(parseMaterialQuantity(item.qty)??0)>=available(m.id)} onClick={() => setQty(m.id,stepMaterialQuantity(item.qty,1,available(m.id)))}>+</button>
                      <span className="hint" style={{ marginLeft: 4 }}>{m.unit}</span>
                      <button aria-label="Видалити матеріал" onClick={() => removeItem(m.id)}>{iconText("🗑")}</button>
                    </div>
                  )}
                  {item&&!materialQuantityAllowed(item.qty,available(m.id))&&<div className="hint" role="alert">Вкажіть допустиму кількість до {available(m.id)} {m.unit} (до 3 знаків після коми).</div>}
                </div>
              );
            })}
          </div>
          <MainButton
            text={`Далі → Перевірка (${items.length})`}
            onClick={() => {
              setHistory((h) => [...h, "materials"]);
              setStage("review");
            }}
            disabled={!quantitiesValid}
          />
        </>
      )}

      {stage === "review" && (
        <>
          <div className="step-badge">{iconText("✅")} ПЕРЕВІРКА</div>
          <div className="section-title">Перевірка запису</div>
          <div className="list">
            <button className="cell" onClick={() => goTo("type")}>
              <span style={{ display: "flex", alignItems: "center", gap: 12 }}>
                <span className="setup-icon accent-orange">{iconText(moveTypeInfo?.icon)}</span>
                <span className="cell-title">{moveTypeInfo?.label}</span>
              </span>
              <span className="cell-sub">{iconText("✏️")}</span>
            </button>
            {moveType==="RETURN"||moveType==="WRITEOFF"?<div className="cell"><span className="cell-title">{moveType==="RETURN"?"Повернення на основний склад":"Списання з власного складу"}</span></div>:<button className="cell" onClick={() => goTo("object")}>
              <span style={{ display: "flex", alignItems: "center", gap: 12 }}>
                <span className="setup-icon accent-orange">{iconText("🏗")}</span>
                <span className="cell-title">{objectName}</span>
              </span>
              <span className="cell-sub">{iconText("✏️")}</span>
            </button>}
          </div>

          <div className="section-title row">
            <span>Матеріали ({items.length})</span>
            <button className="chip" onClick={() => goTo("materials")}>
              {iconText("✏️")} Змінити
            </button>
          </div>
          <div className="list">
            {items.map((it) => (
              <div key={it.materialId} className="cell">
                <span className="cell-title">{it.materialName}</span>
                <span className="cell-sub">
                  {it.qty} {it.unit}
                </span>
              </div>
            ))}
          </div>

          {moveType==="WRITEOFF"&&<><div className="field"><label htmlFor="writeoff-reason">Причина списання *</label><textarea id="writeoff-reason" value={reason} maxLength={1000} disabled={saving} placeholder="Наприклад, поломка або втрата" onChange={e=>setReason(e.target.value)}/></div><div className="field"><label>Фото (необов’язково)</label><PhotoButton text={photoBusy?"Підготовка фото…":"📷 Додати фото"} capture={false} disabled={saving||photoBusy} onPick={pickPhoto}/>{photoPreview&&<><img src={photoPreview} alt="Фото для списання" style={{maxWidth:"100%",maxHeight:200,objectFit:"contain",borderRadius:10}}/><button className="chip" disabled={saving} onClick={()=>{setPhoto(null);setPhotoPreview("");}}>Прибрати фото</button></>}</div></>}
          <MainButton
            text={saving ? "Збереження…" : "💾 Зберегти"}
            onClick={save}
            disabled={(!objectId && moveType!=="RETURN" && moveType!=="WRITEOFF") || !moveType || !quantitiesValid || saving || photoBusy || (moveType==="WRITEOFF"&&!reason.trim())}
          />
        </>
      )}
    </div>
  );
}
