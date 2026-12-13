import {test} from "node:test";
import assert from "node:assert/strict";
import express from "express";
import {PGlite} from "@electric-sql/pglite";
import {drizzle} from "drizzle-orm/pglite";
import * as schema from "../../../packages/core/src/schema.js";
import {eq} from "drizzle-orm";

test("role editing updates only matching role cells, including duplicate rows and blank gaps",async()=>{
 process.env.GOOGLE_SHEET_ID||="test-only";process.env.DATABASE_URL||="postgres://unused:unused@localhost:1/unused";
 const {planRoleCells,planDeleteCells}=await import("../src/lib/userRoleSheet.js");
 const header=["TG_ID","USERNAME","ПІБ","РОЛЬ","АКТИВ","КОМЕНТАР"];
 const all=[header,["1","a","Адмін","Адміністратор","Так"],[],["2","","Іван","Бригадир","Так"],["2","","Іван","Очікує","Ні"],["3","","Інший","Бригадир","Так"]];
 const sheet={header,all,data:all.slice(1).filter(r=>r.length),map:Object.fromEntries(header.map((v,i)=>[v,i]))};
 assert.deepEqual(planRoleCells(sheet,"1","2","Завідувач складу"),[{row1Based:4,col0Based:3,value:"Завідувач складу"},{row1Based:5,col0Based:3,value:"Завідувач складу"}]);
 assert.throws(()=>planRoleCells(sheet,"3","2","Адміністратор"),/адміністратора/);
 assert.throws(()=>planRoleCells(sheet,"1","9","Бригадир"),/не знайдено/);
 assert.equal(all[4][4],"Ні");
 assert.deepEqual(planDeleteCells(sheet,"1","2"),[{row1Based:4,col0Based:3,value:"Видалено"},{row1Based:4,col0Based:4,value:"Ні"},{row1Based:5,col0Based:3,value:"Видалено"},{row1Based:5,col0Based:4,value:"Ні"}]);
});
test("admin user API preserves active, writes sheet before database, rejects self-demotion, protects permissions",async()=>{
 process.env.GOOGLE_SHEET_ID||="test-only";process.env.DATABASE_URL||="postgres://unused:unused@localhost:1/unused";
 const {createAdminUsersRouter}=await import("../src/routes/adminUsers.js");
 const pg=new PGlite();const db=drizzle(pg,{schema});
 await pg.exec("CREATE TABLE users(tg_id bigint PRIMARY KEY,username text,pib text NOT NULL,role text NOT NULL,active boolean NOT NULL,comment text)");
 await db.insert(schema.users).values([{tgId:1n,pib:"Адмін",role:"Адміністратор",active:true},{tgId:2n,pib:"Іван",role:"Бригадир",active:true,comment:"keep"},{tgId:3n,pib:"Неактивний",role:"Очікує",active:false}]);
 const writes:{actor:string;id:string;role:string}[]=[];const deletions:string[]=[];let fail=false;
 const app=express();app.use(express.json());app.use((req,_res,next)=>{req.user={tgId:Number(req.headers["x-user"]),pib:"Тест",role:req.headers["x-user"]==="1"?"ADMIN":"BRIGADIER"};next();});
 app.use("/users",createAdminUsersRouter(db as any,((_key:string,fn:any)=>db.transaction(fn)) as any,async(actor,id,role)=>{if(fail)throw Error("test Sheets unavailable");writes.push({actor,id,role});},async(actor,id)=>{if(fail)throw Error("test Sheets unavailable");deletions.push(actor+":"+id);}));
 const server=app.listen(0,"127.0.0.1");await new Promise<void>(r=>server.once("listening",r));const url="http://127.0.0.1:"+(server.address() as any).port+"/users";
 const req=(uid:number,path="",role?:string)=>fetch(url+path,{method:role===undefined?"GET":"PUT",headers:{"Content-Type":"application/json","x-user":String(uid)},body:role===undefined?undefined:JSON.stringify({role})});
 const del=(uid:number,id:string)=>fetch(url+"/"+id,{method:"DELETE",headers:{"x-user":String(uid)}});
 try{
  assert.equal((await req(2)).status,403);
  assert.equal((await req(2,"/2/role","Адміністратор")).status,403);
  assert.equal((await req(1,"/1/role","Бригадир")).status,409);
  assert.equal((await req(1,"/3/role","Завідувач складу")).status,200);
  assert.equal((await db.select().from(schema.users).where(eq(schema.users.tgId,3n)))[0].active,false);
  assert.equal((await req(1,"/2/role","Завідувач складу")).status,200);
  assert.equal((await db.select().from(schema.users).where(eq(schema.users.tgId,2n)))[0].comment,"keep");
  fail=true;assert.equal((await req(1,"/2/role","Бригадир")).status,503);
  assert.equal((await db.select().from(schema.users).where(eq(schema.users.tgId,2n)))[0].role,"Завідувач складу");
  assert.equal(writes.length,2);
  const result=await(await req(1)).json() as any;assert.equal(result.users.length,3);assert.ok(result.roles.includes("Завідувач складу"));
  assert.equal((await del(2,"3")).status,403);
  assert.equal((await del(1,"1")).status,409);
  assert.equal((await del(1,"2")).status,503);
  assert.equal((await db.select().from(schema.users).where(eq(schema.users.tgId,2n)))[0].active,true);
  fail=false;
  assert.equal((await del(1,"2")).status,200);
  assert.equal((await del(1,"2")).status,200);
  assert.deepEqual(deletions,["1:2"]);
  const deleted=(await db.select().from(schema.users).where(eq(schema.users.tgId,2n)))[0];
  assert.equal(deleted.role,"Видалено");assert.equal(deleted.active,false);assert.equal(deleted.pib,"Іван");assert.equal(deleted.comment,"keep");
  const list=await(await req(1)).json() as any;assert.equal(list.users.length,2);assert.ok(!list.roles.includes("Видалено"));
  assert.equal((await req(1,"/2/role","Бригадир")).status,404);

 }finally{server.closeAllConnections();await new Promise<void>(r=>server.close(()=>r()));await pg.close();}
});
