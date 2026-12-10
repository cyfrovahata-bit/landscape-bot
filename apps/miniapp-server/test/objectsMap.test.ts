import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import express from "express";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import * as schema from "../../../packages/core/src/schema.js";

test("object locations are separate, admin-only, validated, and reversible", async () => {
  process.env.GOOGLE_SHEET_ID = "test-only";
  process.env.DATABASE_URL = "postgres://unused:unused@localhost:1/unused";
  const { createObjectsMapRouter } = await import("../src/routes/objectsMap.js");
  const pg = new PGlite();
  const db = drizzle(pg,{schema});
  await pg.exec("CREATE TABLE objects (id text PRIMARY KEY, name text NOT NULL, address text, active boolean NOT NULL DEFAULT true)");
  await pg.exec(await readFile("packages/core/drizzle/0022_object_locations.sql","utf8"));
  await pg.exec(await readFile("packages/core/drizzle/0023_object_location_details.sql","utf8"));
  await db.insert(schema.objects).values([{id:"alpha",name:"Парк",address:"Група А"},{id:"removed",name:"Архів",active:false}]);
  const app = express(); app.use(express.json());
  app.use((req,_res,next)=>{(req as any).user={tgId:7,role:req.headers["x-admin"]==="yes"?"ADMIN":"BRIGADIER"};next();});
  app.use(createObjectsMapRouter(db as any,{apiKey:"",mapId:""}));
  const server=app.listen(0,"127.0.0.1"); await new Promise<void>(r=>server.once("listening",r));
  const url="http://127.0.0.1:"+(server.address() as any).port;
  const request=(path="",method="GET",body?:unknown,admin=true)=>fetch(url+path,{method,headers:{"content-type":"application/json","x-admin":admin?"yes":"no"},body:body===undefined?undefined:JSON.stringify(body)});
  try {
    assert.equal((await request("","GET",undefined,false)).status,403);
    assert.equal((await request("/alpha","PUT",{latitude:48,longitude:22},false)).status,403);
    assert.equal((await request("/alpha","DELETE",undefined,false)).status,403);
    const initial=await (await request()).json();
    assert.equal(initial.config,null); assert.equal(initial.objects.length,1); assert.equal(initial.objects[0].latitude,null);
    assert.equal((await request("/alpha","PUT",{latitude:"48",longitude:22})).status,400);
    assert.equal((await request("/alpha","PUT",{latitude:91,longitude:22})).status,400);
    assert.equal((await request("/removed","PUT",{latitude:48,longitude:22})).status,404);
    assert.equal((await request("/alpha","PUT",{latitude:48.62,longitude:22.31,streetAddress:"Вулиця 10",notes:"Вхід з двору"})).status,200);
    assert.equal((await request("/alpha","PUT",{latitude:48.63,longitude:22.32})).status,200);
    const saved=await (await request()).json();
    assert.equal(saved.objects[0].latitude,48.63); assert.equal(saved.objects[0].longitude,22.32);
    assert.equal(saved.objects[0].address,"Група А");
    assert.equal(saved.objects[0].streetAddress,"Вулиця 10");
    assert.equal(saved.objects[0].notes,"Вхід з двору");
    assert.equal((await request("/alpha","DELETE")).status,200);
    assert.equal((await (await request()).json()).objects[0].latitude,null);
    assert.equal((await (await request()).json()).objects[0].notes,"Вхід з двору");
    assert.equal((await db.select().from(schema.objects)).length,2);
  } finally {await new Promise<void>(r=>server.close(()=>r()));await pg.close();}
});
