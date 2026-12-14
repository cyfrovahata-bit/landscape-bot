import {schema,sheetsClient,withLock,sheetNames} from "@landscape/core";
import {eq,asc} from "drizzle-orm";
import {norm} from "./materialImport.js";
const journal="ІМПОРТ_МАТЕРІАЛІВ";
const headers=["ID імпорту","Дата","TG ID","Файл","Тип","Склад","ID матеріалу","Матеріал","Одиниця","Кількість","Залишок"];
type Line={warehouse:string;materialId:string;name:string;unit:string;quantity:number;after:number};
export function startMaterialImportExport(){
 if(process.env.GREENHAND_TEST==="1")return;
 let busy=false;
 const tick=async()=>{if(busy)return;busy=true;
 try{await withLock("material-import-export",async tx=>{
  const records=await tx.select().from(schema.materialImports).where(eq(schema.materialImports.exported,false)).orderBy(asc(schema.materialImports.createdAt)).limit(3);
  if(!records.length)return;
  await sheetsClient.ensureSheet(journal,headers);
  const j=await sheetsClient.loadSheet(journal);
  if(headers.some((h,i)=>j.header[i]!==h))throw Error("Unexpected import journal headers");
  const d=await sheetsClient.loadSheet(sheetNames.SHEET_NAMES.materials);
  const h=sheetNames.MATERIALS_HEADERS;
  if(![h.id,h.name,h.unit,h.active].every(k=>d.header.includes(k)))throw Error("Unexpected materials headers");
  for(const record of records){
   const lines=JSON.parse(record.items) as Line[];
   const newRows:(string|number)[][]=[];
   for(const i of lines){
    if(!i.materialId.startsWith("MAT_IMP_"))continue;
    const idIndex=d.header.indexOf(h.id),nameIndex=d.header.indexOf(h.name);
    if(d.all.some(r=>String(r[idIndex])===i.materialId))continue;
    if(d.all.some(r=>norm(String(r[nameIndex]??""))===norm(i.name)))throw Error("Material name already exists in Sheets: "+i.name);
    const row=d.header.map(k=>k===h.id?i.materialId:k===h.name?i.name:k===h.unit?i.unit:k===h.active?"ТАК":"");
    newRows.push(row);d.all.push(row);
   }
   if(newRows.length)await sheetsClient.writeRawImportRows(sheetNames.SHEET_NAMES.materials,d.all.length-newRows.length+1,newRows);
   const already=new Set(j.all.filter(r=>String(r[0])===record.id).map(r=>JSON.stringify([r[5],r[6]])));
   const values=lines.filter(i=>!already.has(JSON.stringify([i.warehouse,i.materialId]))).map(i=>[record.id,record.createdAt.toLocaleString("uk-UA",{timeZone:"Europe/Kyiv"}),record.actor,record.filename,record.mode==="add"?"Поповнення":"Інвентаризація",i.warehouse,i.materialId,i.name,i.unit,i.quantity,i.after]);
   if(values.length){await sheetsClient.writeRawImportRows(journal,j.all.length+1,values);j.all.push(...values);}
   await tx.update(schema.materialImports).set({exported:true}).where(eq(schema.materialImports.id,record.id));
  }
 });}catch(e){console.error("[material-import] export", (e as Error).message);}finally{busy=false;}};
 void tick();return setInterval(()=>void tick(),60000);
}
