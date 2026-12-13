import {db as productionDb,schema,withLock} from "@landscape/core";
import {asc,eq} from "drizzle-orm";
import {asyncRouter} from "../asyncRouter.js";
import {normRole} from "../authMiddleware.js";
import {writeUserRoleToSheet,RoleEditError} from "../lib/userRoleSheet.js";
const standardRoles=["Адміністратор","Бригадир","Бригадир Благоустрій","Керівник ландшафту","Завідувач складу"];
const roleOptions=(rows:{role:string}[])=>[...new Set([...standardRoles,...rows.map(r=>r.role.trim()).filter(r=>r&&!/^(очікує|відхилено)$/i.test(r))])];
type User=typeof schema.users.$inferSelect;
const expose=(u:User)=>({...u,tgId:String(u.tgId)});
export function createAdminUsersRouter(db:typeof productionDb,lock=withLock,writeRole=writeUserRoleToSheet){
 const router=asyncRouter();
 router.use((req,res,next)=>{if(req.user?.role!=="ADMIN"){res.status(403).json({error:"Лише для адміністратора"});return;}next();});
 router.get("/",async(_req,res)=>{
  res.set("Cache-Control","no-store");
  const rows=await db.select().from(schema.users).orderBy(asc(schema.users.pib));
  res.json({users:rows.map(expose),roles:roleOptions(rows)});
 });
 router.put("/:id/role",async(req,res)=>{
  const id=req.params.id,role=req.body?.role;
  if(!/^\d{1,18}$/.test(id)||typeof role!=="string"||!role.trim()||role!==role.trim()||role.length>100){res.status(400).json({error:"Оберіть коректну роль"});return;}
  try{
   const result=await lock("users-sheet-sync",async tx=>{
    const rows=await tx.select().from(schema.users);
    const actor=rows.find(u=>String(u.tgId)===String(req.user!.tgId));
    if(!actor?.active||normRole(actor.role)!=="ADMIN")throw new RoleEditError(403,"Адміністративний доступ втрачено");
    const user=rows.find(u=>String(u.tgId)===id);
    if(!user)throw new RoleEditError(404,"Користувача не знайдено");
    if(!roleOptions(rows).includes(role))throw new RoleEditError(400,"Роль відсутня у списку");
    if(id===String(actor.tgId)&&normRole(role)!=="ADMIN")throw new RoleEditError(409,"Не можна забрати власні права адміністратора");
    await writeRole(String(actor.tgId),id,role);
    const [updated]=await tx.update(schema.users).set({role}).where(eq(schema.users.tgId,user.tgId)).returning();
    return expose(updated);
   });
   res.json(result);
  }catch(e){if(e instanceof RoleEditError){res.status(e.status).json({error:e.message});return;}console.error("[adminUsers] role update failed",(e as Error).message);res.status(503).json({error:"Не вдалося підтвердити зміну в таблиці та базі. Оновіть список і повторіть."});}
 });
 return router;
}
export const adminUsersRouter=createAdminUsersRouter(productionDb);
