import {test} from "node:test";
import assert from "node:assert/strict";
import {PGlite} from "@electric-sql/pglite";
import {drizzle} from "drizzle-orm/pglite";
import express from "express";
import {readFile} from "node:fs/promises";
import * as schema from "../../../packages/core/src/schema.js";
import {prepareItems,isWarehouseRole} from "../src/lib/materialRequestModel.js";

test("warehouse role is narrow; preparation preserves ordered quantities",()=>{
 assert.equal(isWarehouseRole("Завідувач складу "),true);assert.equal(isWarehouseRole("Адміністратор"),false);
 const items=[{materialId:"m",materialName:"Мульча",unit:"кг",ordered:10,prepared:null}];
 assert.deepEqual(prepareItems(items,[{materialId:"m",prepared:8}]),[{...items[0],prepared:8}]);
 assert.equal(prepareItems(items,[{materialId:"m",prepared:-1}]),null);
 assert.equal(prepareItems(items,[]),null);
 assert.equal(prepareItems(items,[{materialId:"other",prepared:8}]),null);
});
test("material request flow: private list, warehouse only, original quantity, retry safety and notifications",async()=>{
 process.env.GOOGLE_SHEET_ID||="test-only";process.env.DATABASE_URL||="postgres://unused:unused@localhost:1/unused";
 const {createMaterialRequestsRouter}=await import("../src/routes/materialRequests.js");
 const pg=new PGlite();const db=drizzle(pg,{schema});
 await pg.exec("CREATE TABLE users(tg_id bigint PRIMARY KEY,username text,pib text NOT NULL,role text NOT NULL,active boolean NOT NULL,comment text); CREATE TABLE materials(id text PRIMARY KEY,name text NOT NULL,unit text NOT NULL,active boolean NOT NULL,category text,comment text);");
 await pg.exec(await readFile("packages/core/drizzle/0027_material_requests.sql","utf8"));
 await pg.exec(await readFile("packages/core/drizzle/0028_material_stock_import.sql","utf8"));
 await db.insert(schema.users).values([{tgId:1n,pib:"Бригадир",role:"Бригадир",active:true},{tgId:2n,pib:"Склад",role:"Завідувач складу",active:true},{tgId:3n,pib:"Інший",role:"Бригадир",active:true},{tgId:4n,pib:"Неактивний склад",role:"Завідувач складу",active:false}]);
 await db.insert(schema.materials).values([{id:"A",name:"Мульча",unit:"кг",active:true},{id:"B",name:"Ґрунт",unit:"м³",active:true}]);
 await db.insert(schema.materialStock).values({warehouse:"Основний склад",materialId:"A",quantityMilli:10000n});
 const alerts:{id:number;text:string}[]=[];
 const app=express();app.use(express.json());app.use((req,_res,next)=>{req.user={tgId:Number(req.headers["x-user"]),pib:"Тест "+req.headers["x-user"],role:"BRIGADIER"};next();});
 app.use("/requests",createMaterialRequestsRouter(db as any,async(id,text)=>{alerts.push({id,text});},((_key:any,fn:any)=>db.transaction(fn)) as any));
 const server=app.listen(0,"127.0.0.1");await new Promise<void>(r=>server.once("listening",r));
 const url="http://127.0.0.1:"+(server.address() as any).port+"/requests";
 const req=(uid:number,path="",method="GET",body?:unknown)=>fetch(url+path,{method,headers:{"Content-Type":"application/json","x-user":String(uid)},body:body===undefined?undefined:JSON.stringify(body)});
 const id="12345678-1234-1234-1234-123456789abc",payload={id,items:[{materialId:"A",ordered:10},{materialId:"B",ordered:5}]};
 try{
  assert.equal((await req(1,"","POST",payload)).status,200);assert.equal((await req(1,"","POST",payload)).status,200);
  assert.equal(alerts.length,1);assert.equal(alerts[0].id,2);
  assert.equal((await (await req(3)).json() as any).requests.length,0);
  assert.equal((await (await req(2)).json() as any).requests.length,1);
  const preparation={items:[{materialId:"A",prepared:8},{materialId:"B",prepared:0}]};
  assert.equal((await req(3,"/"+id+"/prepare","PUT",preparation)).status,403);
  assert.equal((await req(2,"/"+id+"/complete","PUT",{})).status,409);
  const tooMuch=await req(2,"/"+id+"/prepare","PUT",{items:[{materialId:"A",prepared:11},{materialId:"B",prepared:0}]});
  assert.equal(tooMuch.status,409);assert.match((await tooMuch.json()).error,/доступно 10/);
  assert.equal((await req(2,"/"+id+"/prepare","PUT",{items:[{materialId:"A",prepared:8},{materialId:"B",prepared:1}]})).status,409);
  assert.equal((await req(2,"/"+id+"/prepare","PUT",preparation)).status,200);
  assert.equal((await req(2,"/"+id+"/prepare","PUT",preparation)).status,200);
  assert.equal(alerts.length,2);assert.equal(alerts[1].id,1);assert.ok(alerts[1].text.includes("10 кг → 8 кг"));
  const secondId="12345678-1234-1234-1234-123456789abd";
  // A second request may be ordered, but cannot reserve quantities already prepared.
  await db.insert(schema.materialRequests).values({id:secondId,foremanTgId:3n,foremanName:"Інший",items:JSON.stringify([{materialId:"A",materialName:"Мульча",unit:"кг",ordered:3,prepared:null}])});
  const reserved=await req(2,"/"+secondId+"/prepare","PUT",{items:[{materialId:"A",prepared:3}]});
  assert.equal(reserved.status,409);assert.match((await reserved.json()).error,/доступно 2/);
  assert.equal((await req(1,"/"+id+"/complete","PUT",{})).status,403);
  const {eq,and}=await import("drizzle-orm");
  const mainA=and(eq(schema.materialStock.warehouse,"Основний склад"),eq(schema.materialStock.materialId,"A"));
  await db.update(schema.materialStock).set({quantityMilli:-1000n}).where(mainA);
  const rejected=await req(2,"/"+id+"/complete","PUT",{});assert.equal(rejected.status,409);assert.match((await rejected.json()).error,/доступно 0/);
  assert.equal((await (await req(1)).json()).requests[0].status,"PREPARED");
  assert.equal((await db.select().from(schema.materialStock))[0].quantityMilli,-1000n);assert.equal(alerts.length,2);
  await db.update(schema.materialStock).set({quantityMilli:10000n}).where(mainA);
  assert.equal((await req(2,"/"+id+"/complete","PUT",{})).status,200);
  assert.equal((await req(2,"/"+id+"/complete","PUT",{})).status,200);
  assert.equal(alerts.length,3);
  const stock=await db.select().from(schema.materialStock);assert.equal(stock.find(x=>x.warehouse==="Основний склад")?.quantityMilli,2000n);assert.equal(stock.find(x=>x.warehouse==="Склад Бригадир")?.quantityMilli,8000n);
  const r=(await (await req(1)).json() as any).requests[0];
  assert.equal(r.status,"COMPLETED");assert.deepEqual(r.items.map((i:any)=>[i.ordered,i.prepared]),[[10,8],[5,0]]);
 }finally{server.closeAllConnections();await new Promise<void>(r=>server.close(()=>r()));await pg.close();}
});
