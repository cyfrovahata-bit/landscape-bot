import { db as productionDb, schema } from "@landscape/core";
import { eq, desc } from "drizzle-orm";
import { asyncRouter } from "../asyncRouter.js";

export function createAdditionalMileageRouter(db: typeof productionDb) {
  const router = asyncRouter();
  router.use((req, res, next) => {
    if (req.user?.role !== "ADMIN") { res.status(403).json({ error: "Лише для адміністратора" }); return; }
    next();
  });
  router.get("/", async (_req, res) => {
    res.set("Cache-Control", "no-store");
    res.json(await db.select({id:schema.additionalMileage.id, carId:schema.additionalMileage.carId, date:schema.additionalMileage.date, kmHundredths:schema.additionalMileage.kmHundredths}).from(schema.additionalMileage).orderBy(desc(schema.additionalMileage.createdAt)).limit(30));
  });
  router.post("/", async (req,res) => {
    const { id, carId, date, km } = req.body ?? {};
    if (typeof id !== "string" || !/^[a-f0-9-]{36}$/i.test(id) || typeof carId !== "string" || !carId ||
        typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(Date.parse(date)) || new Date(date).toISOString().slice(0,10) !== date ||
        date > new Date().toLocaleDateString("sv-SE",{timeZone:"Europe/Kyiv"}) ||
        typeof km !== "number" || !Number.isFinite(km) || km < 0.01 || km > 10000) {
      res.status(400).json({error:"Перевірте дату, автомобіль та додатний пробіг."}); return;
    }
    const kmHundredths = Math.round(km * 100);
    const [car] = await db.select({id:schema.cars.id}).from(schema.cars).where(eq(schema.cars.id,carId));
    if (!car) {res.status(404).json({error:"Автомобіль не знайдено"});return;}
    const createdBy = BigInt(req.user!.tgId);
    await db.insert(schema.additionalMileage).values({id,carId,date,kmHundredths,createdBy}).onConflictDoNothing({target:schema.additionalMileage.id});
    const [saved] = await db.select().from(schema.additionalMileage).where(eq(schema.additionalMileage.id,id));
    if (!saved || saved.carId !== carId || saved.date !== date || saved.kmHundredths !== kmHundredths || saved.createdBy !== createdBy) {
      res.status(409).json({error:"Цей запис уже використано. Перевірте статистику."});return;
    }
    res.json({id,carId,date,kmHundredths});
  });
  return router;
}
export const additionalMileageRouter = createAdditionalMileageRouter(productionDb);
