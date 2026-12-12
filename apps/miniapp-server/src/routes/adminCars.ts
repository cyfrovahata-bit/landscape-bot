import { db as productionDb, schema } from "@landscape/core";
import { asc, eq } from "drizzle-orm";
import { asyncRouter } from "../asyncRouter.js";

export function createAdminCarsRouter(db: typeof productionDb) {
  const router = asyncRouter();
  router.use((req, res, next) => {
    if (req.user?.role !== "ADMIN") { res.status(403).json({ error: "Лише для адміністратора" }); return; }
    next();
  });
  router.get("/", async (_req, res) => {
    res.set("Cache-Control", "no-store");
    res.json(await db.select().from(schema.cars).orderBy(asc(schema.cars.name)));
  });
  router.put("/:id/fuel-rate", async (req, res) => {
    const rate = req.body?.fuelLitersPer100Km;
    if (rate !== null && (typeof rate !== "number" || !Number.isFinite(rate) || rate <= 0 || rate > 1000)) {
      res.status(400).json({ error: "Введіть додатну витрату пального (л/100 км) або залиште поле порожнім." }); return;
    }
    const value = rate === null ? null : Math.round(rate * 100) / 100;
    if (value === 0) { res.status(400).json({ error: "Мінімальна витрата — 0,01 л/100 км." }); return; }
    const [car] = await db.update(schema.cars).set({ fuelLitersPer100Km: value }).where(eq(schema.cars.id, req.params.id)).returning();
    if (!car) { res.status(404).json({ error: "Автомобіль не знайдено" }); return; }
    res.json(car);
  });
  return router;
}
export const adminCarsRouter = createAdminCarsRouter(productionDb);
