import { test } from "node:test";
import assert from "node:assert/strict";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import express from "express";
import { readFile } from "node:fs/promises";
import * as schema from "../../../packages/core/src/schema.js";
import { estimatedFuelLiters } from "../src/lib/fuelConsumption.js";

test("additional mileage is admin-only, durable, validated and idempotent", async () => {
  process.env.GOOGLE_SHEET_ID ||= "test-only";
  process.env.DATABASE_URL ||= "postgres://unused:unused@localhost:1/unused";
  const {createAdditionalMileageRouter}=await import("../src/routes/additionalMileage.js");
  const pg=new PGlite(); const db=drizzle(pg,{schema});
  await pg.exec('CREATE TABLE cars (id text primary key, name text not null, plate text, active boolean not null default true, fuel_liters_per_100_km real)');
  await pg.exec(await readFile("packages/core/drizzle/0026_additional_mileage.sql","utf8"));
  await db.insert(schema.cars).values({id:"A",name:"Ford",fuelLitersPer100Km:8.5});
  const app=express(); app.use(express.json());
  app.use((req,_res,next)=>{(req as any).user={role:req.headers["x-role"],tgId:1};next();});
  app.use("/extra",createAdditionalMileageRouter(db as any));
  const server=app.listen(0,"127.0.0.1");await new Promise<void>(r=>server.once("listening",r));
  const url="http://127.0.0.1:"+(server.address() as any).port+"/extra";
  const req=(role:string,body?:unknown)=>fetch(url,{method:body===undefined?"GET":"POST",headers:{"Content-Type":"application/json","x-role":role},body:body===undefined?undefined:JSON.stringify(body)});
  const row={id:"12345678-1234-1234-1234-123456789abc",carId:"A",date:"2026-01-10",km:45.25};
  try {
    assert.equal((await req("BRIGADIER")).status,403);
    assert.equal((await req("BRIGADIER",row)).status,403);
    for(const body of [{...row,km:-1},{...row,km:0},{...row,date:"2026-02-30"},{...row,date:"2099-01-01"}]) assert.equal((await req("ADMIN",body)).status,400);
    assert.equal((await req("ADMIN",{...row,carId:"missing"})).status,404);
    assert.equal((await req("ADMIN",row)).status,200);
    assert.equal((await req("ADMIN",row)).status,200);
    assert.equal((await req("ADMIN",{...row,km:99})).status,409);
    const rows=await(await req("ADMIN")).json() as any[];
    assert.equal(rows.length,1); assert.equal(rows[0].kmHundredths,4525);
    assert.equal(estimatedFuelLiters(100+rows[0].kmHundredths/100,8.5),12.35);
    assert.equal((await db.select().from(schema.cars))[0].fuelLitersPer100Km,8.5);
  }finally{server.closeAllConnections();await new Promise<void>(r=>server.close(()=>r()));await pg.close();}
});
