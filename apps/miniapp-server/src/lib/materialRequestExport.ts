import {schema,sheetsClient,withLock} from "@landscape/core";
import {and,eq,isNull,ne,or} from "drizzle-orm";
import type {RequestItem} from "./materialRequestModel.js";
const sheet="ЗАЯВКИ_МАТЕРІАЛИ";
const headers=["ID заявки","ID матеріалу","Дата заявки","Бригадир","TG ID бригадира","Матеріал","Одиниця","Замовлено","Підготовлено","Статус","Підготував","Дата підготовки","Видав","Дата видачі"];
const labels:Record<string,string>={SENT:"Направлена",PREPARED:"Оброблена",COMPLETED:"Виконана"};
const fmt=(date:Date|null)=>date?date.toLocaleString("uk-UA",{timeZone:"Europe/Kyiv"}):"";
export function startMaterialRequestExport(){
 if(process.env.GREENHAND_TEST==="1")return;
 let busy=false;
 const tick=async()=>{
  if(busy)return;busy=true;
  try{await withLock("material-request-export",async tx=>{
   const t=schema.materialRequests;
   const rows=await tx.select().from(t).where(or(isNull(t.sheetStatus),ne(t.sheetStatus,t.status))).limit(10);
   if(!rows.length)return;
   await sheetsClient.ensureSheet(sheet,headers);
   let loaded=await sheetsClient.loadSheet(sheet);
   if(!loaded.header.length){await sheetsClient.updateRawJournalRow(sheet,1,headers);loaded=await sheetsClient.loadSheet(sheet);}
   if(headers.some((h,i)=>loaded.header[i]!==h))throw Error("Unexpected material request sheet headers");
   for(const r of rows){
    for(const i of JSON.parse(r.items) as RequestItem[]){
     let index=loaded.all.findIndex((row,n)=>n>0&&String(row[0])===r.id&&String(row[1])===i.materialId);
     if(index<0)index=loaded.all.length;
     const values=[r.id,i.materialId,fmt(r.createdAt),r.foremanName,String(r.foremanTgId),i.materialName,i.unit,i.ordered,i.prepared??"",labels[r.status],r.preparedBy??"",fmt(r.preparedAt),r.completedBy??"",fmt(r.completedAt)];
     await sheetsClient.updateRawJournalRow(sheet,index+1,values);
     loaded.all[index]=values;
    }
    await tx.update(t).set({sheetStatus:r.status}).where(and(eq(t.id,r.id),eq(t.status,r.status)));
   }
  });}catch(e){console.error("[materialRequests] Sheet export failed",(e as Error).message);}finally{busy=false;}
 };
 void tick();return setInterval(()=>void tick(),60000);
}
