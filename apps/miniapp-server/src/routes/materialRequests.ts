import {db as productionDb,schema,config,sendTelegramMessage,withLock} from "@landscape/core";
import {and,eq,desc} from "drizzle-orm";
import {asyncRouter} from "../asyncRouter.js";
import {isWarehouseRole,validQuantity,prepareItems,type RequestItem} from "../lib/materialRequestModel.js";
import {personalWarehouse,changeMaterialStock,mainWarehouse,InsufficientMaterialStock} from "../lib/personalMaterialStock.js";
type Row=typeof schema.materialRequests.$inferSelect;
const expose=(r:Row)=>({...r,foremanTgId:String(r.foremanTgId),items:JSON.parse(r.items) as RequestItem[]});
export function createMaterialRequestsRouter(db:typeof productionDb,notify=sendTelegramMessage,lock:typeof withLock=withLock) {
 const router=asyncRouter();
 async function warehouse(tgId:number){const [u]=await db.select().from(schema.users).where(eq(schema.users.tgId,BigInt(tgId)));return !!u?.active&&isWarehouseRole(u.role);}
 async function alert(id:number,r:Row,title:string){
  const items=JSON.parse(r.items) as RequestItem[];
  const lines=items.map(i=>i.materialName+": "+i.ordered+" "+i.unit+(i.prepared==null?"":" → "+i.prepared+" "+i.unit));
  const text=(title+"\nБригадир: "+r.foremanName+"\nЗаявка: "+r.id.slice(0,8)+"\n"+lines.join("\n")).slice(0,3900);
  try{await notify(id,text,{buttons:config.publicUrl?[[{text:"Відкрити заявки",webAppUrl:config.publicUrl+"/?openMaterialRequests=1"}]]:undefined});}catch(e){console.error("[materialRequests] notify failed",(e as Error).message);}
 }
 router.get("/role",async(req,res)=>{res.json({isWarehouse:await warehouse(req.user!.tgId)});});
 router.get("/",async(req,res)=>{
   const isWarehouse=await warehouse(req.user!.tgId);
   const rows=await db.select().from(schema.materialRequests).where(isWarehouse?undefined:eq(schema.materialRequests.foremanTgId,BigInt(req.user!.tgId))).orderBy(desc(schema.materialRequests.createdAt));
   res.json({isWarehouse,requests:rows.map(expose)});
 });
 router.post("/",async(req,res)=>{
   if(await warehouse(req.user!.tgId)){res.status(403).json({error:"Завідувач складу обробляє заявки"});return;}
   const {id,items}=req.body??{};
   if(typeof id!=="string"||!/^[0-9a-f-]{36}$/i.test(id)||!Array.isArray(items)||items.length<1||items.length>100){res.status(400).json({error:"Оберіть матеріали"});return;}
   const ids=new Set<string>();
   const dictionary=await db.select().from(schema.materials).where(eq(schema.materials.active,true));
   const snapshot:RequestItem[]=[];
   for(const i of items){
    const m=dictionary.find(m=>m.id===i?.materialId);
    if(!m||ids.has(m.id)||!validQuantity(i?.ordered)){res.status(400).json({error:"Перевірте матеріали та кількість"});return;}
    ids.add(m.id);snapshot.push({materialId:m.id,materialName:m.name,unit:m.unit,ordered:i.ordered,prepared:null});
   }
   const recipients=(await db.select().from(schema.users).where(eq(schema.users.active,true))).filter(u=>isWarehouseRole(u.role));
   if(!recipients.length){res.status(409).json({error:"Не призначено активного завідувача складу"});return;}
   const uid=BigInt(req.user!.tgId);
   const [inserted]=await db.insert(schema.materialRequests).values({id,foremanTgId:uid,foremanName:req.user!.pib,items:JSON.stringify(snapshot)}).onConflictDoNothing().returning();
   if(!inserted){const [old]=await db.select().from(schema.materialRequests).where(eq(schema.materialRequests.id,id));
     if(!old||old.foremanTgId!==uid||JSON.stringify((JSON.parse(old.items) as RequestItem[]).map(i=>[i.materialId,i.ordered]))!==JSON.stringify(snapshot.map(i=>[i.materialId,i.ordered]))){res.status(409).json({error:"Номер заявки вже використано"});return;}
     res.json(expose(old));return;
   }
   for(const u of recipients)await alert(Number(u.tgId),inserted,"📦 Нова заявка на матеріали");
   res.json(expose(inserted));
 });
 router.put("/:id/prepare",async(req,res)=>{
   if(!await warehouse(req.user!.tgId)){res.status(403).json({error:"Лише завідувач складу"});return;}
   const [r]=await db.select().from(schema.materialRequests).where(eq(schema.materialRequests.id,req.params.id));
   if(!r){res.sendStatus(404);return;}
   const items=prepareItems(JSON.parse(r.items),req.body?.items);
   if(!items){res.status(400).json({error:"Перевірте підготовлену кількість усіх позицій"});return;}
   if(r.status!=="SENT"){
     if(r.status==="PREPARED"&&JSON.stringify(items)===r.items){res.json(expose(r));return;}
     res.status(409).json({error:"Заявку вже оброблено"});return;
   }
   let updated:Row|undefined;
   try{
    [updated]=await lock("material-stock-import",async tx=>{
     const stock=await tx.select().from(schema.materialStock).where(eq(schema.materialStock.warehouse,mainWarehouse));
     const reserved=new Map<string,bigint>();
     for(const row of await tx.select().from(schema.materialRequests).where(eq(schema.materialRequests.status,"PREPARED"))){
      for(const item of JSON.parse(row.items) as RequestItem[])reserved.set(item.materialId,(reserved.get(item.materialId)??0n)+BigInt(Math.round((item.prepared??0)*1000)));
     }
     for(const item of items){
      const qty=BigInt(Math.round((item.prepared??0)*1000));
      const available=(stock.find(s=>s.materialId===item.materialId)?.quantityMilli??0n)-(reserved.get(item.materialId)??0n);
      if(qty>0n&&qty>available)throw new InsufficientMaterialStock(item.materialName,available,qty,item.unit);
     }
     return tx.update(schema.materialRequests).set({status:"PREPARED",items:JSON.stringify(items),preparedAt:new Date(),preparedBy:req.user!.pib}).where(and(eq(schema.materialRequests.id,r.id),eq(schema.materialRequests.status,"SENT"))).returning();
    });
   }catch(e){if(e instanceof InsufficientMaterialStock){res.status(409).json({error:e.message});return;}throw e;}
   if(!updated){res.status(409).json({error:"Заявку вже оброблено"});return;}
   await alert(Number(updated.foremanTgId),updated,"✅ Матеріали підготовлено до видачі (замовлено → підготовлено)");
   res.json(expose(updated));
 });
 router.put("/:id/complete",async(req,res)=>{
   if(!await warehouse(req.user!.tgId)){res.status(403).json({error:"Лише завідувач складу"});return;}
   let updated:Row|undefined;
   try{[updated]=await lock("material-stock-import",async tx=>{
    const [row]=await tx.update(schema.materialRequests).set({status:"COMPLETED",completedAt:new Date(),completedBy:req.user!.pib}).where(and(eq(schema.materialRequests.id,req.params.id),eq(schema.materialRequests.status,"PREPARED"))).returning();
    if(row){
      const own=await personalWarehouse(tx,row.foremanTgId);
      if(!own)throw Error("Не вдалося однозначно визначити склад бригадира");
      for(const item of JSON.parse(row.items) as RequestItem[]){
        const qty=BigInt(Math.round((item.prepared??0)*1000));
        if(qty>0n){await changeMaterialStock(tx,mainWarehouse,item.materialId,-qty,item.materialName,item.unit);await changeMaterialStock(tx,own,item.materialId,qty);}
      }
    }
    return row?[row]:[];
   });}catch(e){if(e instanceof InsufficientMaterialStock){res.status(409).json({error:e.message});return;}throw e;}
   if(!updated){const [r]=await db.select().from(schema.materialRequests).where(eq(schema.materialRequests.id,req.params.id));if(r?.status==="COMPLETED"){res.json(expose(r));return;}res.status(409).json({error:"Спочатку обробіть заявку"});return;}
   await alert(Number(updated.foremanTgId),updated,"📦 Матеріали видано. Заявку виконано");
   res.json(expose(updated));
 });
 return router;
}
export const materialRequestsRouter=createMaterialRequestsRouter(productionDb);
