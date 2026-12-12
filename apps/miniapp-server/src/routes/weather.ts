import { db, schema } from "@landscape/core";
import { and, eq } from "drizzle-orm";
import { asyncRouter } from "../asyncRouter.js";
import { locations } from "./objectsMap.js";
import { hourlyForecast, dateOffset, kyivDate } from "../lib/weather.js";

export function createWeatherRouter(database: typeof db, key = process.env.GOOGLE_WEATHER_API_KEY?.trim() || "", forecast = hourlyForecast, clock = () => new Date()) {
  const router = asyncRouter();
  const pending = new Map<string, ReturnType<typeof hourlyForecast>>();
  const quotas = new Map<number, { until: number; count: number }>();
  // Count actual provider pages, not just UI opens. In-process guard; Google
  // Cloud project quotas remain the authoritative cross-replica limit.
  let usage = { day: "", count: 0 };
  const allowRequest = () => {
    const day = kyivDate(clock());
    if (usage.day !== day) usage = { day, count: 0 };
    if (usage.count >= 280) return false;
    usage.count++;
    return true;
  };
  router.get("/:id", async (req, res) => {
    if (!req.user || !["ADMIN", "BRIGADIER"].includes(req.user.role)) { res.sendStatus(403); return; }
    res.set("Cache-Control","no-store");
    const now = clock();
    const date = typeof req.query.date === "string" ? req.query.date : "";
    const offset = dateOffset(date, now);
    if (!Number.isInteger(offset)) { res.status(400).json({error:"Некоректна дата."}); return; }
    if (!key) { res.json({status:"disabled", hours:[]}); return; }
    if (offset < 0 || offset > 9) { res.json({status:"outside",hours:[]}); return; }
    const [object] = await database.select({ latitude:locations.latitude, longitude:locations.longitude })
      .from(schema.objects).leftJoin(locations,eq(locations.objectId,schema.objects.id))
      .where(and(eq(schema.objects.id,req.params.id),eq(schema.objects.active,true))).limit(1);
    if (!object || object.latitude == null || object.longitude == null) { res.json({status:"no-location",hours:[]}); return; }
    const identity = [object.latitude,object.longitude,date,kyivDate(now)].join(":");
    let work = pending.get(identity);
    if (!work) {
      const ts = +now;
      for (const [id,q] of quotas) if (q.until <= ts) quotas.delete(id);
      const quota = quotas.get(req.user.tgId) ?? {until:ts+60000,count:0};
      if (quota.count >= 12 || pending.size >= 15) { res.json({status:"busy",hours:[]}); return; }
      quota.count++; quotas.set(req.user.tgId,quota);
      work = forecast(key,object.latitude,object.longitude,date,now,fetch,allowRequest);
      pending.set(identity,work);
      const cleanup = () => { if (pending.get(identity) === work) pending.delete(identity); };
      void work.then(cleanup,cleanup);
    }
    try {
      const hours = await work;
      res.json({status:hours.length?"ok":"outside",hours});
    } catch { res.json({status:"unavailable",hours:[]}); }
  });
  return router;
}
export const weatherRouter = createWeatherRouter(db);
