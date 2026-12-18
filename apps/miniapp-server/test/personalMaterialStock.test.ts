import {test} from "node:test";
import assert from "node:assert/strict";
import {PGlite} from "@electric-sql/pglite";
import {drizzle} from "drizzle-orm/pglite";
import {readFile} from "node:fs/promises";
import express from "express";
import * as schema from "../../../packages/core/src/schema.js";
test("personal warehouses isolate foremen, issue and writeoff debit own stock, return credits main exactly once",async()=>{
 process.env.GOOGLE_SHEET_ID||="test-only";process.env.DATABASE_URL||="postgres://unused:unused@localhost:1/unused";
 const {createMaterialsRouter}=await import("../src/routes/materials.js");
 const {createMaterialStockRouter}=await import("../src/routes/materialStock.js");
 const pg=new PGlite(),db=drizzle(pg,{schema});
 await pg.exec("CREATE TABLE users(tg_id bigint PRIMARY KEY,username text,pib text NOT NULL,role text NOT NULL,active boolean NOT NULL,comment text); CREATE TABLE objects(id text PRIMARY KEY,name text NOT NULL,address text,active boolean NOT NULL DEFAULT true); CREATE TABLE materials(id text PRIMARY KEY,name text NOT NULL,unit text NOT NULL,active boolean NOT NULL,category text,comment text);");
 const original=await readFile("packages/core/drizzle/0000_productive_daimon_hellstrom.sql","utf8");
 await pg.exec(original.match(/CREATE TABLE "material_moves" \([\s\S]*?\n\);/)![0]);
 await pg.exec(await readFile("packages/core/drizzle/0027_material_requests.sql","utf8"));await pg.exec(await readFile("packages/core/drizzle/0028_material_stock_import.sql","utf8"));
 await db.insert(schema.users).values([{tgId:1n,pib:"Байса Едуард Ілліч",role:"Бригадир"},{tgId:2n,pib:"Левченко Альбіна Сергіївна",role:"Бригадир"},{tgId:3n,pib:"Адмін",role:"Адміністратор"},{tgId:4n,pib:"Комірник",role:"Завідувач складу"}].map(u=>({...u,active:true})));
 await db.insert(schema.objects).values({id:"obj",name:"Рікка",active:true});
 await db.insert(schema.materials).values([{id:"A",name:"Мульча",unit:"кг",active:true},{id:"B",name:"Інший матеріал",unit:"шт",active:true}]);
 const own="Склад Байса Едуард Ілліч",other="Склад Левченко Альбіна Сергіївна",main="Основний склад";
 await db.insert(schema.materialStock).values([{warehouse:own,materialId:"A",quantityMilli:10000n},{warehouse:other,materialId:"B",quantityMilli:9000n},{warehouse:main,materialId:"A",quantityMilli:20000n}]);
 const app=express();app.use(express.json());app.use((req,_res,next)=>{req.user={tgId:Number(req.headers["x-user"]),pib:"test",role:"BRIGADIER"};next();});
 const alerts:{id:number;text:string}[]=[];const lock=((_key:any,fn:any)=>db.transaction(fn)) as any;app.use("/moves",createMaterialsRouter(db as any,lock,async(id,text)=>{alerts.push({id,text});}));app.use("/stock",createMaterialStockRouter(db as any,lock));const server=app.listen(0,"127.0.0.1");await new Promise<void>(r=>server.once("listening",r));const url="http://127.0.0.1:"+(server.address() as any).port;
 const get=(uid:number)=>fetch(url+"/stock",{headers:{"x-user":String(uid)}});
 const send=(id:string,kind:string,qty:number,materialId="A",purpose?:string)=>fetch(url+"/moves",{method:"POST",headers:{"x-user":"1","Content-Type":"application/json"},body:JSON.stringify({requestId:id,date:"2026-12-14",objectId:kind==="RETURN"?"":"obj",moveType:kind,purpose,items:[{materialId,qty}]})});
 const id=(n:number)=>"12345678-1234-1234-1234-"+String(n).padStart(12,"0");
 try{
  const rows=await (await get(1)).json() as any[];assert.deepEqual(new Set(rows.map(r=>r.warehouse)),new Set([own,main]));assert.equal(rows.find(r=>r.warehouse===own).own,true);assert.equal((await (await get(3)).json() as any[]).length,3);
  assert.equal((await send(id(1),"ISSUE",2)).status,200);assert.equal((await send(id(1),"ISSUE",2)).status,200);assert.equal((await send(id(2),"WRITEOFF",1)).status,400);assert.equal((await send(id(2),"WRITEOFF",1,"A","Поломка")).status,200);assert.equal((await send(id(3),"RETURN",3)).status,200);assert.equal((await send(id(3),"RETURN",3)).status,200);assert.equal((await send(id(4),"ISSUE",1,"B")).status,409);
  const jpg=Buffer.from("/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wAARCAACAAIDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwDi6KKK+ZP3E//Z","base64");
  const form=new FormData();form.append("photo",new Blob([new Uint8Array(jpg)],{type:"image/jpeg"}),"photo.jpg");form.append("payload",JSON.stringify({requestId:id(5),date:"2026-12-14",moveType:"WRITEOFF",purpose:"Втрата",items:[{materialId:"A",qty:1}]}));
  const postPhoto=()=>fetch(url+"/moves",{method:"POST",headers:{"x-user":"1"},body:form});assert.equal((await postPhoto()).status,200);assert.equal((await postPhoto()).status,200);
  const list=(uid:number)=>fetch(url+"/moves/writeoffs",{headers:{"x-user":String(uid)}});
  const records=await (await list(1)).json() as any[];assert.equal(records.length,2);assert.equal(records.find(r=>r.purpose==="Поломка").hasPhoto,false);const pic=records.find(r=>r.hasPhoto);assert.equal(pic.purpose,"Втрата");assert.equal((await (await list(2)).json() as any[]).length,0);assert.equal((await (await list(3)).json() as any[]).length,2);
  const photo=(uid:number)=>fetch(url+"/moves/writeoffs/"+pic.moveId+"/photo",{headers:{"x-user":String(uid)}});assert.equal((await photo(2)).status,404);assert.equal((await (await photo(3)).json()).photo,"data:image/jpeg;base64,"+jpg.toString("base64"));
  const issues=(uid:number,from="2026-12-01",to="2026-12-31")=>fetch(url+"/moves/issues?from="+from+"&to="+to,{headers:{"x-user":String(uid)}});
  const ownIssues=await (await issues(1)).json() as any;assert.equal(ownIssues.isAdmin,false);assert.equal(ownIssues.rows.length,1);assert.equal(ownIssues.rows[0].objectName,"Рікка");assert.equal(ownIssues.rows[0].qty,2);
  assert.equal((await (await issues(2)).json()).rows.length,0);const allIssues=await (await issues(3)).json();assert.equal(allIssues.isAdmin,true);assert.equal(allIssues.rows.length,1);assert.equal(allIssues.rows[0].foremanName,"Байса Едуард Ілліч");
  assert.equal((await (await issues(3,"2026-12-15","2026-12-31")).json()).rows.length,0);assert.equal((await issues(3,"2026-12-31","2026-12-01")).status,400);
  assert.equal(alerts.length,4);assert.ok(alerts.every(a=>a.id===4));assert.ok(alerts.some(a=>a.text.includes("Рікка")&&a.text.includes("Мульча: 2 кг")));assert.ok(alerts.some(a=>a.text.includes("Поломка")));assert.ok(alerts.some(a=>a.text.includes("На основний склад")));assert.ok(alerts.some(a=>a.text.includes("Фото: в історії списань")));
  const stock=await db.select().from(schema.materialStock);assert.equal(stock.find(r=>r.warehouse===own)?.quantityMilli,3000n);assert.equal(stock.find(r=>r.warehouse===main)?.quantityMilli,23000n);assert.equal(stock.find(r=>r.warehouse===other)?.quantityMilli,9000n);assert.equal((await db.select().from(schema.materialMoves)).length,4);
  for(const kind of ["ISSUE","RETURN","WRITEOFF"]){
   const rejected=await send(id(20),kind,3.001,"A","Поломка");assert.equal(rejected.status,409);assert.match((await rejected.json()).error,/доступно 3/);
  }
  const {eq,and}=await import("drizzle-orm");
  await db.update(schema.materialStock).set({quantityMilli:-2000n}).where(and(eq(schema.materialStock.warehouse,own),eq(schema.materialStock.materialId,"A")));
  assert.equal((await send(id(21),"ISSUE",1)).status,409);
  assert.equal((await db.select().from(schema.materialStock)).find(r=>r.warehouse===own)?.quantityMilli,-2000n);
  assert.equal((await db.select().from(schema.materialMoves)).length,4);assert.equal(alerts.length,4);
  await db.update(schema.materialStock).set({quantityMilli:3000n}).where(and(eq(schema.materialStock.warehouse,own),eq(schema.materialStock.materialId,"A")));
  assert.equal((await send(id(24),"ISSUE",0.4)).status,200);
  assert.equal((await db.select().from(schema.materialStock)).find(r=>r.warehouse===own)?.quantityMilli,2600n);
  assert.equal((await send(id(25),"ISSUE",2.601)).status,409);
  assert.equal((await send(id(22),"ISSUE",2.6)).status,200);
  assert.equal((await db.select().from(schema.materialStock)).find(r=>r.warehouse===own)?.quantityMilli,0n);
  assert.equal((await send(id(23),"ISSUE",0.001)).status,409);
 }finally{server.closeAllConnections();await new Promise<void>(r=>server.close(()=>r()));await pg.close();}
});
