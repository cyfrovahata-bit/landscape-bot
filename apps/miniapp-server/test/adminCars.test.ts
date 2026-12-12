import { test } from "node:test";
import assert from "node:assert/strict";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import express from "express";
import { readFile } from "node:fs/promises";
import * as schema from "../../../packages/core/src/schema.js";
import { eq } from "drizzle-orm";

test("admin car fuel settings use existing dictionary and survive its sync", async () => {
  process.env.GOOGLE_SHEET_ID ||= "test-only";
  process.env.DATABASE_URL ||= "postgres://unused:unused@localhost:1/unused";
  const { createAdminCarsRouter } = await import("../src/routes/adminCars.js");
  const pg = new PGlite();
  const db = drizzle(pg, { schema });
  await pg.exec('CREATE TABLE cars (id text primary key, name text not null, plate text, active boolean not null default true)');
  await pg.exec(await readFile("packages/core/drizzle/0025_car_fuel_rate.sql","utf8"));
  await db.insert(schema.cars).values([{id:"A",name:"Renault",plate:"AA 1234",active:true},{id:"B",name:"Ford",active:false}]);
  const app = express(); app.use(express.json());
  app.use((req, _res, next) => { (req as any).user = { role: req.headers["x-role"], tgId:1 }; next(); });
  app.use("/cars",createAdminCarsRouter(db as any));
  const server = app.listen(0,"127.0.0.1");
  await new Promise<void>(r => server.once("listening",r));
  const port=(server.address() as any).port;
  const request=(path:string,role="ADMIN",body?:unknown)=>fetch("http://127.0.0.1:"+port+"/cars"+path,{method:body===undefined?"GET":"PUT",headers:{"Content-Type":"application/json","x-role":role},body:body===undefined?undefined:JSON.stringify(body)});
  try {
    assert.equal((await request("","BRIGADIER")).status,403);
    assert.equal((await request("/A/fuel-rate","BRIGADIER",{fuelLitersPer100Km:8})).status,403);
    const list=await (await request("")).json() as any[];
    assert.equal(list.length,2); assert.equal(list.find(c=>c.id==="A").fuelLitersPer100Km,null);
    for (const invalid of [-1,0,1001,"8",undefined,0.001]) assert.equal((await request("/A/fuel-rate","ADMIN",{fuelLitersPer100Km:invalid})).status,400);
    assert.equal((await request("/missing/fuel-rate","ADMIN",{fuelLitersPer100Km:8})).status,404);
    assert.equal((await request("/A/fuel-rate","ADMIN",{fuelLitersPer100Km:8.5})).status,200);
    // The Sheets sync updates name, plate and active only.
    await db.insert(schema.cars).values({id:"A",name:"Renault updated",plate:"AA 1234",active:true}).onConflictDoUpdate({target:schema.cars.id,set:{name:"Renault updated",active:true}});
    assert.equal((await db.select().from(schema.cars).where(eq(schema.cars.id,"A")))[0].fuelLitersPer100Km,8.5);
    assert.equal((await request("/A/fuel-rate","ADMIN",{fuelLitersPer100Km:null})).status,200);
    assert.equal((await db.select().from(schema.cars).where(eq(schema.cars.id,"A")))[0].fuelLitersPer100Km,null);
  } finally { server.closeAllConnections(); await new Promise<void>(r=>server.close(()=>r())); await pg.close(); }
});
