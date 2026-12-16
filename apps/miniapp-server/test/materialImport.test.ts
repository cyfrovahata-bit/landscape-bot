import {test} from "node:test";
import assert from "node:assert/strict";
import ExcelJS from "exceljs";
import {parseMaterials} from "../src/lib/materialImport.js";
import {PGlite} from "@electric-sql/pglite";
import {drizzle} from "drizzle-orm/pglite";
import {readFile} from "node:fs/promises";
import express from "express";
import * as schema from "../../../packages/core/src/schema.js";
async function file(qty=3,style=false){
 const w=new ExcelJS.Workbook(),s=w.addWorksheet("Матеріали");
 s.addRow(["Назва","Кількість","Склад","Одиниця"]);s.addRow(["Мульча",qty,"Основний склад","кг"]);s.addRow(["Новий товар",2,"Основний склад","шт"]);
 if(style)s.getCell("A1").font={bold:true};
 return Buffer.from(await w.xlsx.writeBuffer());
}
test("report skips merged groups and uses correct column; duplicates independent of formatting",async()=>{
 const w=new ExcelJS.Workbook(),s=w.addWorksheet("Sheet1");
 s.addRow(["Відомість по складу"]);s.addRow(["Грудень"]);s.addRow([]);s.addRow([]);s.addRow([null,null,null,null,"на початок","прихід","витрата","на кінець"]);
 s.addRow(["грн.",null,null,null,100,10,null,110]);s.mergeCells("A6:D6");
 s.addRow([null,null,"Основний склад",null,100,10,null,110]);s.mergeCells("C7:D7");
 s.addRow([null,null,null,"Мульча",20,2,null,22]);
 const b=Buffer.from(await w.xlsx.writeBuffer());
 assert.deepEqual((await parseMaterials(b,"add")).items.map(i=>[i.name,i.quantity]),[["Мульча",2]]);
 assert.deepEqual((await parseMaterials(b,"inventory")).items.map(i=>[i.name,i.quantity]),[["Мульча",22]]);
 assert.equal((await parseMaterials(await file(),"add")).contentHash,(await parseMaterials(await file(3,true),"add")).contentHash);
 const generic=new ExcelJS.Workbook();const g=generic.addWorksheet("Залишки");g.addRow(["Назва","Прихід","Залишок"]);g.addRow(["Мульча",3,12]);assert.equal((await parseMaterials(Buffer.from(await generic.xlsx.writeBuffer()),"inventory")).items[0].quantity,12);
});
test("Dilovod report without accounting account recognizes warehouse and ending balance, not price",async()=>{
 const w=new ExcelJS.Workbook(),s=w.addWorksheet("Sheet1");
 s.addRow(["Відомість по складу"]);s.addRow(["Січень 2027"]);s.addRow([]);
 s.addRow(["Валюта, Місце зберігання, Товар",null,null,"Кількість",null,null,null,"Облікова ціна на кінець періоду, грн."]);
 s.addRow([null,null,null,"на початок","прихід","витрата","на кінець"]);
 s.mergeCells("A4:C5");s.mergeCells("D4:G4");s.mergeCells("H4:H5");
 s.addRow(["грн.",null,null,100,10,null,110,80]);s.mergeCells("A6:C6");
 s.addRow([null,"Основний склад",null,100,10,null,110,90]);s.mergeCells("B7:C7");
 s.addRow([null,null,"Мульча",20,2,null,22,999]);
 s.addRow([null,"Склад Левченко Альбіна Сергіївна",null,3,null,1,2,200]);s.mergeCells("B9:C9");
 s.addRow([null,null,"Мульча",3,null,1,2,123]);
 s.addRow(["сформовано у Dilovod"]);
 const r=await parseMaterials(Buffer.from(await w.xlsx.writeBuffer()),"inventory");
 assert.deepEqual(r.items.map(i=>[i.warehouse,i.name,i.quantity]),[["Основний склад","Мульча",22],["Склад Левченко Альбіна Сергіївна","Мульча",2]]);
 assert.equal(r.warnings.length,0);
});
test("inventory replaces stock, creates exact new names, deactivates missing and retries safely",async()=>{
 process.env.GOOGLE_SHEET_ID||="test-only";process.env.DATABASE_URL||="postgres://unused:unused@localhost:1/unused";
 const {createMaterialStockRouter}=await import("../src/routes/materialStock.js");
 const pg=new PGlite(),db=drizzle(pg,{schema});
 await pg.exec("CREATE TABLE users(tg_id bigint PRIMARY KEY,username text,pib text NOT NULL,role text NOT NULL,active boolean NOT NULL,comment text); CREATE TABLE materials(id text PRIMARY KEY,name text NOT NULL,unit text NOT NULL,active boolean NOT NULL,category text,comment text);");
 await pg.exec(await readFile("packages/core/drizzle/0027_material_requests.sql","utf8"));
 await pg.exec(await readFile("packages/core/drizzle/0028_material_stock_import.sql","utf8"));
 await db.insert(schema.users).values([{tgId:1n,pib:"Адмін",role:"Адміністратор"},{tgId:2n,pib:"Склад",role:"Завідувач складу"},{tgId:3n,pib:"Бригадир",role:"Бригадир"}].map(x=>({...x,active:true})));
 await db.insert(schema.materials).values([{id:"M",name:"Мульча",unit:"кг",active:false},{id:"OLD",name:"Старий товар",unit:"шт",active:true},{id:"CASE",name:"мульча",unit:"кг",active:true}]);
 await db.insert(schema.materialStock).values([{warehouse:"Основний склад",materialId:"M",quantityMilli:10000n},{warehouse:"Основний склад",materialId:"OLD",quantityMilli:2000n}]);
 const app=express();app.use(express.json());app.use((req,_res,next)=>{req.user={tgId:Number(req.headers["x-user"]),pib:"Test",role:"BRIGADIER"};next();});
 app.use("/stock",createMaterialStockRouter(db as any,((_key:any,fn:any)=>db.transaction(fn)) as any));
 const server=app.listen(0,"127.0.0.1");await new Promise<void>(r=>server.once("listening",r));
 const url="http://127.0.0.1:"+(server.address() as any).port+"/stock";
 const preview=async(b:Buffer,uid=2)=>{const form=new FormData();form.append("file",new Blob([new Uint8Array(b)]),"material.xlsx");return fetch(url+"/preview",{method:"POST",headers:{"x-user":String(uid)},body:form});};
 const commit=(token:string,uid=2,force=false)=>fetch(url+"/commit",{method:"POST",headers:{"x-user":String(uid),"Content-Type":"application/json"},body:JSON.stringify({token,force,confirmSnapshot:true})});
 try{
  assert.equal((await preview(await file(),3)).status,403);
  const p=await (await preview(await file())).json() as any;
  assert.equal(p.inactive.length,2);assert.equal((await commit(p.token)).status,200);assert.equal((await commit(p.token)).status,200);
  const dupe=await (await preview(await file(3,true))).json() as any;
  assert.ok(dupe.duplicate);assert.equal((await commit(dupe.token)).status,409);assert.equal((await commit(dupe.token,2,true)).status,409);
  const next=await (await preview(await file(4))).json() as any;
  assert.equal((await commit(next.token)).status,200);
  const stock=await db.select().from(schema.materialStock);assert.equal(stock.find(x=>x.materialId==="M")?.quantityMilli,4000n);assert.equal(stock.find(x=>x.materialId==="OLD")?.quantityMilli,0n);const materials=await db.select().from(schema.materials);assert.equal(materials.length,4);assert.equal(materials.find(x=>x.id==="M")?.active,true);assert.equal(materials.find(x=>x.id==="OLD")?.active,false);assert.equal(materials.find(x=>x.id==="CASE")?.active,false);
 }finally{server.closeAllConnections();await new Promise<void>(r=>server.close(()=>r()));await pg.close();}
});
