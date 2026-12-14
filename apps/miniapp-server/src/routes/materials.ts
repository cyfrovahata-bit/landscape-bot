import {asyncRouter} from "../asyncRouter.js";
import {db as productionDb,schema,writeMaterialMoves,withLock} from "@landscape/core";
import {and,eq,inArray} from "drizzle-orm";
import {personalWarehouse,changeMaterialStock,mainWarehouse} from "../lib/personalMaterialStock.js";
import {validQuantity} from "../lib/materialRequestModel.js";

export function createMaterialsRouter(db:typeof productionDb,lock:typeof withLock=withLock){
 const router=asyncRouter();
 router.post("/",async(req,res)=>{
  const {date,objectId,moveType,items,purpose,requestId}=req.body??{};

  const actor=req.user!.tgId;
  if(moveType==="ADJUST"){
   if(!date||!objectId||!Array.isArray(items)||!items.length){res.status(400).json({error:"Перевірте матеріали та кількість"});return;}
   // Existing correction flow does not alter warehouse stock.
   const saved=await writeMaterialMoves(items.map(i=>({date,objectId,foremanTgId:actor,materialId:i.materialId,materialName:i.materialName,qty:i.qty,unit:i.unit,moveType,purpose})));
   res.json({moves:saved});return;
  }
  if(typeof date!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(date)||!["ISSUE","RETURN","WRITEOFF","ADJUST"].includes(moveType)||(!objectId&&moveType!=="RETURN")||!Array.isArray(items)||!items.length||items.length>1000||items.some(i=>!i||typeof i.materialId!=="string"||!validQuantity(i.qty))||new Set(items.map(i=>i.materialId)).size!==items.length){res.status(400).json({error:"Перевірте матеріали та кількість"});return;}
  if(typeof requestId!=="string"||!/^[0-9a-f-]{36}$/i.test(requestId)){res.status(400).json({error:"Оновіть додаток перед збереженням"});return;}
  try{
   const saved=await lock("material-stock-import",async tx=>{
    const ids=items.map((_,i)=>"MMV_"+requestId+"_"+i);
    const previous=await tx.select().from(schema.materialMoves).where(inArray(schema.materialMoves.moveId,ids));
    if(previous.length){
     if(previous.length!==items.length||previous.some(p=>{const i=ids.indexOf(p.moveId);return p.foremanTgId!==BigInt(actor)||p.date!==date||p.objectId!==(moveType==="RETURN"?"":objectId)||p.moveType!==moveType||p.materialId!==items[i].materialId||p.qty!==Math.fround(items[i].qty);}))throw Error("Операцію з таким номером уже збережено");
     return previous.map(p=>({...p,foremanTgId:String(p.foremanTgId)}));
    }
    const own=await personalWarehouse(tx,BigInt(actor));
    if(!own)throw Error("Не вдалося однозначно визначити ваш склад");
    const stocks=await tx.select().from(schema.materialStock).where(eq(schema.materialStock.warehouse,own));
    const dictionary=await tx.select().from(schema.materials).where(eq(schema.materials.active,true));
    const records=[];
    for(const [index,i] of items.entries()){
     const material=dictionary.find(m=>m.id===i.materialId);
     if(!material||!stocks.some(s=>s.materialId===i.materialId))throw Error("Матеріал не належить вашому складу");
     const qty=BigInt(Math.round(i.qty*1000));
     await changeMaterialStock(tx,own,i.materialId,-qty);
     if(moveType==="RETURN")await changeMaterialStock(tx,mainWarehouse,i.materialId,qty);
     records.push({moveId:ids[index],date,objectId:moveType==="RETURN"?"":objectId,foremanTgId:actor,materialId:material.id,materialName:material.name,qty:i.qty,unit:material.unit,moveType,purpose:moveType==="RETURN"?"Повернення на основний склад":purpose});
    }
    return writeMaterialMoves(records,tx);
   });
   res.json({moves:saved});
  }catch(e){res.status(409).json({error:(e as Error).message});}
 });
 router.get("/today",async(req,res)=>{
  const date=String(req.query.date||"");if(!date){res.status(400).json({error:"date query param is required"});return;}
  const rows=await db.select().from(schema.materialMoves).where(and(eq(schema.materialMoves.date,date),eq(schema.materialMoves.foremanTgId,BigInt(req.user!.tgId))));
  res.json(rows);
 });
 return router;
}
export const materialsRouter=createMaterialsRouter(productionDb);
