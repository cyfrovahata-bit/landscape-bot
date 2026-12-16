import {schema,type LockedTx} from "@landscape/core";
import {and,eq,gte,sql} from "drizzle-orm";
import {norm,mainWarehouse} from "./materialImport.js";
import type {db} from "@landscape/core";
type Reader=Pick<typeof db,"select"|"selectDistinct">;
/** Warehouse names come from the inventory report, never from the client. */
export async function personalWarehouse(reader:Reader,tgId:bigint){
 const users=await reader.select().from(schema.users).where(eq(schema.users.active,true));
 const person=users.find(u=>u.tgId===tgId);
 if(!person?.pib.trim())return null;
 const name="Склад "+person.pib.trim(),key=norm(name);
 if(users.some(u=>u.tgId!==tgId&&norm("Склад "+u.pib)===key))return null;
 const locations=await reader.selectDistinct({warehouse:schema.materialStock.warehouse}).from(schema.materialStock);
 const matches=locations.filter(w=>norm(w.warehouse)===key);
 if(matches.length>1)return null;
 return matches[0]?.warehouse??name;
}
export class InsufficientMaterialStock extends Error{
 constructor(name:string,available:bigint,requested:bigint,unit:string){
  const fmt=(n:bigint)=>new Intl.NumberFormat("uk-UA",{maximumFractionDigits:3}).format(Number(n)/1000);
  super(`Недостатньо матеріалу «${name}»: доступно ${fmt(available>0n?available:0n)} ${unit}, потрібно ${fmt(requested)} ${unit}.`);
 }
}
export async function changeMaterialStock(tx:LockedTx,warehouse:string,materialId:string,delta:bigint,name=materialId,unit=""){
 if(delta===0n)return;
 if(delta<0n){
  const stock=schema.materialStock;
  const key=and(eq(stock.warehouse,warehouse),eq(stock.materialId,materialId));
  const updated=await tx.update(stock).set({quantityMilli:sql`${stock.quantityMilli} + ${delta}`}).where(and(key,gte(stock.quantityMilli,-delta))).returning({quantity:stock.quantityMilli});
  if(!updated.length){
   const [row]=await tx.select({quantity:stock.quantityMilli}).from(stock).where(key);
   throw new InsufficientMaterialStock(name,row?.quantity??0n,-delta,unit);
  }
  return;
 }
 await tx.insert(schema.materialStock).values({warehouse,materialId,quantityMilli:delta}).onConflictDoUpdate({target:[schema.materialStock.warehouse,schema.materialStock.materialId],set:{quantityMilli:sql`${schema.materialStock.quantityMilli} + ${delta}`}});
}
export {mainWarehouse};
