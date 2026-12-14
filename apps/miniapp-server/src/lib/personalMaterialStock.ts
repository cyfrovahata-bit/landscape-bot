import {schema,type LockedTx} from "@landscape/core";
import {eq,sql} from "drizzle-orm";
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
export async function changeMaterialStock(tx:LockedTx,warehouse:string,materialId:string,delta:bigint){
 if(delta===0n)return;
 await tx.insert(schema.materialStock).values({warehouse,materialId,quantityMilli:delta}).onConflictDoUpdate({target:[schema.materialStock.warehouse,schema.materialStock.materialId],set:{quantityMilli:sql`${schema.materialStock.quantityMilli} + ${delta}`}});
}
export {mainWarehouse};
