import {db as productionDb,schema,withLock} from "@landscape/core";
import {eq,or,desc,and} from "drizzle-orm";
import multer from "multer";
import {randomUUID} from "node:crypto";
import {asyncRouter} from "../asyncRouter.js";
import {normRole} from "../authMiddleware.js";
import {isWarehouseRole} from "../lib/materialRequestModel.js";
import {parseMaterials,norm,hash,mainWarehouse,type ImportMode} from "../lib/materialImport.js";
import {personalWarehouse} from "../lib/personalMaterialStock.js";
const upload=multer({storage:multer.memoryStorage(),limits:{fileSize:5*1024*1024,files:1}});
export function createMaterialStockRouter(db:typeof productionDb, lock:typeof withLock=withLock){
const materialStockRouter=asyncRouter();
async function rights(id:number){const [u]=await db.select().from(schema.users).where(eq(schema.users.tgId,BigInt(id)));return {admin:!!u?.active&&normRole(u.role)==="ADMIN",allowed:!!u?.active&&(normRole(u.role)==="ADMIN"||isWarehouseRole(u.role))};}
materialStockRouter.get("/role",async(req,res)=>{const access=await rights(req.user!.tgId);res.json({...access,ownWarehouse:access.allowed?null:await personalWarehouse(db,BigInt(req.user!.tgId))});});
materialStockRouter.get("/",async(req,res)=>{
 const access=await rights(req.user!.tgId);
 const ownWarehouse=await personalWarehouse(db,BigInt(req.user!.tgId));
 const rows=await db.select({warehouse:schema.materialStock.warehouse,materialId:schema.materials.id,name:schema.materials.name,unit:schema.materials.unit,quantity:schema.materialStock.quantityMilli}).from(schema.materialStock).innerJoin(schema.materials,eq(schema.materialStock.materialId,schema.materials.id)).where(eq(schema.materials.active,true));
 const reserved=new Map<string,number>();
 for(const row of await db.select({items:schema.materialRequests.items}).from(schema.materialRequests).where(eq(schema.materialRequests.status,"PREPARED"))){for(const i of JSON.parse(row.items) as {materialId:string;prepared:number|null}[])reserved.set(i.materialId,(reserved.get(i.materialId)??0)+(i.prepared??0));}
 res.json(rows.filter(r=>access.allowed||r.warehouse===mainWarehouse||r.warehouse===ownWarehouse).map(r=>{const quantity=Number(r.quantity)/1000;return {...r,own:r.warehouse===ownWarehouse,quantity,available:quantity-(r.warehouse===mainWarehouse?reserved.get(r.materialId)??0:0)};}));
});
materialStockRouter.get("/history",async(req,res)=>{
 if(!(await rights(req.user!.tgId)).allowed){res.sendStatus(403);return;}
 const rows=await db.select().from(schema.materialImports).orderBy(desc(schema.materialImports.createdAt)).limit(100);
 res.json(rows.map(({items,...r})=>({...r,count:JSON.parse(items).length})));
});
const fingerprint=(rows:(typeof schema.materials.$inferSelect)[])=>hash(JSON.stringify(rows.map(m=>[m.id,m.name,m.unit,m.active]).sort((a,b)=>String(a[0]).localeCompare(String(b[0])))));
const pending=new Map<string,{actor:number;filename:string;mode:ImportMode;dictionaryHash:string;parsed:Awaited<ReturnType<typeof parseMaterials>>;expires:number}>();
materialStockRouter.post("/preview",upload.single("file"),async(req,res)=>{
 if(!(await rights(req.user!.tgId)).allowed){res.sendStatus(403);return;}
 const mode:ImportMode="inventory";
 if(!req.file||!req.file.originalname.toLowerCase().endsWith(".xlsx")){res.status(400).json({error:"Оберіть файл .xlsx"});return;}
 try{
  const parsed=await parseMaterials(req.file.buffer,mode);
  const matches=await db.select().from(schema.materialImports).where(or(eq(schema.materialImports.fileHash,parsed.fileHash),eq(schema.materialImports.contentHash,parsed.contentHash))).orderBy(desc(schema.materialImports.createdAt)).limit(1);
  const dictionary=await db.select().from(schema.materials);
  const stocks=await db.select().from(schema.materialStock);
  const items=parsed.items.map(i=>{const m=dictionary.filter(m=>m.name===i.name);const s=stocks.find(s=>s.materialId===m[0]?.id&&norm(s.warehouse)===norm(i.warehouse));return {...i,current:Number(s?.quantityMilli??0n)/1000,isNew:!m.length,conflict:m.length>1||m.some(x=>!!i.unit&&!!x.unit&&norm(i.unit)!==norm(x.unit))};});
  for(const [k,v] of pending)if(v.expires<Date.now())pending.delete(k);
  if(pending.size>=100)throw Error("Забагато активних імпортів. Спробуйте пізніше.");
  const names=new Set(parsed.items.map(i=>i.name));
  const inactive=dictionary.filter(m=>m.active&&!names.has(m.name)).map(m=>({id:m.id,name:m.name}));
  const token=randomUUID();pending.set(token,{actor:req.user!.tgId,filename:req.file.originalname,mode,dictionaryHash:fingerprint(dictionary),parsed,expires:Date.now()+15*60*1000});
  res.json({token,items,inactive,warnings:parsed.warnings,source:parsed.source,duplicate:matches[0]?{actor:matches[0].actor,createdAt:matches[0].createdAt,filename:matches[0].filename}:null});
 }catch(e){res.status(400).json({error:(e as Error).message});}
});
materialStockRouter.post("/commit",async(req,res)=>{
 const access=await rights(req.user!.tgId);if(!access.allowed){res.sendStatus(403);return;}
 const token=String(req.body?.token??"");
 const staged=pending.get(token);
 const actor=String(req.user!.tgId);
 try{
  const result=await lock("material-stock-import",async tx=>{
   const [existing]=await tx.select().from(schema.materialImports).where(eq(schema.materialImports.id,token));
   if(existing){if(existing.actor!==actor)throw Error("Імпорт недоступний");return {count:JSON.parse(existing.items).length};}
   if(!staged||staged.actor!==req.user!.tgId||staged.expires<Date.now())throw Error("Попередній перегляд застарів. Завантажте файл знову.");
   const {parsed,mode}=staged;
   if(parsed.warnings.length)throw Error("Виправте некоректні рядки: неповна відомість не імпортується");
   if(req.body?.confirmSnapshot!==true)throw Error("Підтвердьте, що це повна інвентарна відомість усіх складів");
   const duplicate=await tx.select({id:schema.materialImports.id}).from(schema.materialImports).where(or(eq(schema.materialImports.fileHash,parsed.fileHash),eq(schema.materialImports.contentHash,parsed.contentHash))).limit(1);
   if(duplicate.length&&!(access.admin&&req.body?.force===true))throw Error("Цей файл або його вміст уже імпортовано");
   const dictionary=await tx.select().from(schema.materials);
   if(fingerprint(dictionary)!==staged.dictionaryHash)throw Error("Довідник змінився після перевірки. Завантажте файл ще раз.");
   const logged:{warehouse:string;materialId:string;name:string;unit:string;quantity:number;after:number;active:boolean}[]=[];
   const priorStocks=await tx.select().from(schema.materialStock);
   const locations=new Map(priorStocks.map(s=>[norm(s.warehouse),s.warehouse]));
   for(const i of parsed.items){
    const matches=dictionary.filter(m=>m.name===i.name);
    if(matches.length>1||matches.some(m=>i.unit&&m.unit&&norm(i.unit)!==norm(m.unit)))throw Error("Конфлікт довідника: "+i.name);
    let m=matches[0];
    if(!m){const [created]=await tx.insert(schema.materials).values({id:"MAT_IMP_"+hash("exact:"+i.name).slice(0,24),name:i.name,unit:i.unit,active:true}).returning();m=created;dictionary.push(m);}
    if(!m.active){await tx.update(schema.materials).set({active:true}).where(eq(schema.materials.id,m.id));m.active=true;}
    const warehouse=locations.get(norm(i.warehouse))??i.warehouse; locations.set(norm(i.warehouse),warehouse);
    const qty=BigInt(Math.round(i.quantity*1000));
    const [stock]=await tx.insert(schema.materialStock).values({warehouse,materialId:m.id,quantityMilli:qty}).onConflictDoUpdate({target:[schema.materialStock.warehouse,schema.materialStock.materialId],set:{quantityMilli:qty}}).returning();
    logged.push({...i,warehouse,materialId:m.id,name:m.name,unit:m.unit,after:Number(stock.quantityMilli)/1000,active:true});
   }
   const names=new Set(parsed.items.map(i=>i.name));
   const seen=new Set(logged.map(i=>JSON.stringify([i.warehouse,i.materialId])));
   for(const stock of priorStocks){
    if(seen.has(JSON.stringify([stock.warehouse,stock.materialId])))continue;
    const m=dictionary.find(m=>m.id===stock.materialId);if(!m)continue;
    await tx.update(schema.materialStock).set({quantityMilli:0n}).where(and(eq(schema.materialStock.warehouse,stock.warehouse),eq(schema.materialStock.materialId,stock.materialId)));
    logged.push({warehouse:stock.warehouse,materialId:m.id,name:m.name,unit:m.unit,quantity:0,after:0,active:names.has(m.name)});
   }
   let deactivated=0;
   for(const m of dictionary){
    if(names.has(m.name))continue;
    if(m.active){await tx.update(schema.materials).set({active:false}).where(eq(schema.materials.id,m.id));deactivated++;}
    if(!logged.some(i=>i.materialId===m.id)&&m.active)logged.push({warehouse:"",materialId:m.id,name:m.name,unit:m.unit,quantity:0,after:0,active:false});
   }
   await tx.insert(schema.materialImports).values({id:token,fileHash:parsed.fileHash,contentHash:parsed.contentHash,mode,filename:staged.filename,actor,items:JSON.stringify(logged)});
   return {count:parsed.items.length,deactivated};
  });
  pending.delete(token);res.json(result);
 }catch(e){res.status(409).json({error:(e as Error).message});}
});

return materialStockRouter;
}
export const materialStockRouter=createMaterialStockRouter(productionDb);
