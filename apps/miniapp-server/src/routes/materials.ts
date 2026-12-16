import {asyncRouter} from "../asyncRouter.js";
import {db as productionDb,schema,writeMaterialMoves,withLock} from "@landscape/core";
import {and,eq,inArray,desc,sql,gte,lte} from "drizzle-orm";
import {personalWarehouse,changeMaterialStock,mainWarehouse} from "../lib/personalMaterialStock.js";
import multer from "multer";
import {normRole} from "../authMiddleware.js";
import {validQuantity,isWarehouseRole} from "../lib/materialRequestModel.js";

const photoUpload=multer({storage:multer.memoryStorage(),limits:{fileSize:1024*1024,files:1,fieldSize:1024*1024}});
export function createMaterialsRouter(db:typeof productionDb,lock:typeof withLock=withLock){
 const router=asyncRouter();
 router.post("/",photoUpload.single("photo"),async(req,res)=>{
  let body=req.body??{};
  if(req.is("multipart/form-data")){try{body=JSON.parse(body.payload);}catch{res.status(400).json({error:"Некоректна операція"});return;}}
  if(!body||typeof body!=="object"){res.status(400).json({error:"Некоректна операція"});return;}
  const {date,objectId,moveType,items,purpose,requestId}=body;
  const writeoff=moveType==="WRITEOFF",reason=typeof purpose==="string"?purpose.trim():"";
  if(writeoff&&(!reason||reason.length>1000)){res.status(400).json({error:"Вкажіть причину списання (до 1000 символів)"});return;}
  let photo:string|null=null;
  if(req.file){
   const b=req.file.buffer;
   if(!writeoff||b.length<4||b[0]!==255||b[1]!==216||b[b.length-2]!==255||b[b.length-1]!==217){res.status(400).json({error:"Фото має бути у форматі JPEG"});return;}
   photo="data:image/jpeg;base64,"+b.toString("base64");
  }
  const destination=moveType==="RETURN"||writeoff?"":objectId;

  const actor=req.user!.tgId;
  if(moveType==="ADJUST"){
   if(!date||!objectId||!Array.isArray(items)||!items.length){res.status(400).json({error:"Перевірте матеріали та кількість"});return;}
   // Existing correction flow does not alter warehouse stock.
   const saved=await writeMaterialMoves(items.map(i=>({date,objectId,foremanTgId:actor,materialId:i.materialId,materialName:i.materialName,qty:i.qty,unit:i.unit,moveType,purpose})));
   res.json({moves:saved});return;
  }
  if(typeof date!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(date)||!["ISSUE","RETURN","WRITEOFF","ADJUST"].includes(moveType)||(!destination&&moveType!=="RETURN"&&!writeoff)||!Array.isArray(items)||!items.length||items.length>1000||items.some(i=>!i||typeof i.materialId!=="string"||!validQuantity(i.qty))||new Set(items.map(i=>i.materialId)).size!==items.length){res.status(400).json({error:"Перевірте матеріали та кількість"});return;}
  if(typeof requestId!=="string"||!/^[0-9a-f-]{36}$/i.test(requestId)){res.status(400).json({error:"Оновіть додаток перед збереженням"});return;}
  try{
   const saved=await lock("material-stock-import",async tx=>{
    const ids=items.map((_,i)=>"MMV_"+requestId+"_"+i);
    const previous=await tx.select().from(schema.materialMoves).where(inArray(schema.materialMoves.moveId,ids));
    if(previous.length){
     if(previous.length!==items.length||previous.some(p=>{const i=ids.indexOf(p.moveId);return p.foremanTgId!==BigInt(actor)||p.date!==date||p.objectId!==destination||p.moveType!==moveType||p.materialId!==items[i].materialId||p.qty!==Math.fround(items[i].qty)||(writeoff&&(p.purpose!==reason||(i===0&&(p.photos??null)!==photo)));}))throw Error("Операцію з таким номером уже збережено");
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
     records.push({moveId:ids[index],date,objectId:destination,foremanTgId:actor,materialId:material.id,materialName:material.name,qty:i.qty,unit:material.unit,moveType,purpose:moveType==="RETURN"?"Повернення на основний склад":writeoff?reason:purpose,photos:writeoff&&index===0?photo??undefined:undefined});
    }
    return writeMaterialMoves(records,tx);
   });
   res.json({moves:saved?.map(({photos:_,...r})=>r)});
  }catch(e){res.status(409).json({error:(e as Error).message});}
 });
 async function canManage(tgId:number){const [u]=await db.select().from(schema.users).where(eq(schema.users.tgId,BigInt(tgId)));return !!u?.active&&(normRole(u.role)==="ADMIN"||isWarehouseRole(u.role));}
 router.get("/writeoffs",async(req,res)=>{
  const m=schema.materialMoves,actor=BigInt(req.user!.tgId),all=await canManage(req.user!.tgId);
  const rows=await db.select({moveId:m.moveId,date:m.date,time:m.time,foremanTgId:m.foremanTgId,materialName:m.materialName,qty:m.qty,unit:m.unit,purpose:m.purpose,hasPhoto:sql<boolean>`${m.photos} is not null and ${m.photos} <> ''`,foremanName:schema.users.pib}).from(m).leftJoin(schema.users,eq(m.foremanTgId,schema.users.tgId)).where(and(eq(m.moveType,"WRITEOFF"),all?undefined:eq(m.foremanTgId,actor))).orderBy(desc(m.time),desc(m.moveId)).limit(200);
  res.json(rows.map(r=>({...r,foremanTgId:String(r.foremanTgId)})));
 });
 router.get("/writeoffs/:id/photo",async(req,res)=>{
  const m=schema.materialMoves,all=await canManage(req.user!.tgId);
  const [row]=await db.select({photo:m.photos}).from(m).where(and(eq(m.moveId,req.params.id),eq(m.moveType,"WRITEOFF"),all?undefined:eq(m.foremanTgId,BigInt(req.user!.tgId))));
  if(!row?.photo){res.sendStatus(404);return;}res.json({photo:row.photo});
 });
 // A read-only operation journal; stock calculations and existing requests are untouched.
 router.get("/issues",async(req,res)=>{
  const from=String(req.query.from??""),to=String(req.query.to??"");
  if(!/^\d{4}-\d{2}-\d{2}$/.test(from)||!/^\d{4}-\d{2}-\d{2}$/.test(to)||from>to){res.status(400).json({error:"Оберіть коректний період"});return;}
  const actor=BigInt(req.user!.tgId),[user]=await db.select().from(schema.users).where(eq(schema.users.tgId,actor));
  const isAdmin=!!user?.active&&normRole(user.role)==="ADMIN";
  const m=schema.materialMoves;
  const rows=await db.select({moveId:m.moveId,date:m.date,time:m.time,foremanTgId:m.foremanTgId,foremanName:schema.users.pib,objectId:m.objectId,objectName:schema.objects.name,materialName:m.materialName,qty:m.qty,unit:m.unit}).from(m).leftJoin(schema.users,eq(m.foremanTgId,schema.users.tgId)).leftJoin(schema.objects,eq(m.objectId,schema.objects.id)).where(and(eq(m.moveType,"ISSUE"),gte(m.date,from),lte(m.date,to),isAdmin?undefined:eq(m.foremanTgId,actor))).orderBy(desc(m.date),desc(m.time),desc(m.moveId));
  res.json({isAdmin,rows:rows.map(r=>({...r,foremanTgId:String(r.foremanTgId)}))});
 });
 router.get("/today",async(req,res)=>{
  const date=String(req.query.date||"");if(!date){res.status(400).json({error:"date query param is required"});return;}
  const rows=await db.select().from(schema.materialMoves).where(and(eq(schema.materialMoves.date,date),eq(schema.materialMoves.foremanTgId,BigInt(req.user!.tgId))));
  res.json(rows);
 });
 return router;
}
export const materialsRouter=createMaterialsRouter(productionDb);
