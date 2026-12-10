import { db as productionDb, schema } from "@landscape/core";
import { and, eq } from "drizzle-orm";
import { pgTable, text, doublePrecision, bigint, timestamp } from "drizzle-orm/pg-core";
import { asyncRouter } from "../asyncRouter.js";

// Independent of the synced object dictionary: its address is also a group label.
const locations = pgTable("object_locations", {
  objectId: text("object_id").primaryKey().references(() => schema.objects.id, { onDelete: "cascade" }),
  latitude: doublePrecision("latitude").notNull(),
  longitude: doublePrecision("longitude").notNull(),
  updatedBy: bigint("updated_by", { mode: "bigint" }).notNull(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export function createObjectsMapRouter(db: typeof productionDb, config = {
  apiKey: process.env.GOOGLE_MAPS_BROWSER_KEY?.trim() || "",
  mapId: process.env.GOOGLE_MAPS_MAP_ID?.trim() || "",
}) {
  const router = asyncRouter();
  // Match the already admin-only menu. All routes are behind Telegram auth.
  router.use((req, res, next) => {
    if (req.user?.role !== "ADMIN") { res.status(403).json({ error: "Лише адміністратор має доступ до карти." }); return; }
    res.set("Cache-Control", "no-store");
    next();
  });
  router.get("/", async (_req, res) => {
    const objects = await db.select({
      id: schema.objects.id, name: schema.objects.name, address: schema.objects.address,
      latitude: locations.latitude, longitude: locations.longitude,
    }).from(schema.objects)
      .leftJoin(locations, eq(locations.objectId, schema.objects.id))
      .where(eq(schema.objects.active, true));
    res.json({ objects, config: config.apiKey && config.mapId ? config : null });
  });
  router.put("/:id", async (req, res) => {
    const { latitude, longitude } = req.body ?? {};
    if (typeof latitude !== "number" || typeof longitude !== "number" ||
      !Number.isFinite(latitude) || !Number.isFinite(longitude) ||
      Math.abs(latitude) > 90 || Math.abs(longitude) > 180) {
      res.status(400).json({ error: "Некоректні координати." }); return;
    }
    const [object] = await db.select({ id: schema.objects.id }).from(schema.objects)
      .where(and(eq(schema.objects.id, req.params.id), eq(schema.objects.active, true))).limit(1);
    if (!object) { res.status(404).json({ error: "Об’єкт не знайдено." }); return; }
    const updatedBy = BigInt(req.user!.tgId);
    await db.insert(locations).values({ objectId: object.id, latitude, longitude, updatedBy })
      .onConflictDoUpdate({ target: locations.objectId, set: { latitude, longitude, updatedBy, updatedAt: new Date() } });
    res.json({ latitude, longitude });
  });
  router.delete("/:id", async (req, res) => {
    await db.delete(locations).where(eq(locations.objectId, req.params.id));
    res.json({ latitude: null, longitude: null });
  });
  return router;
}
export const objectsMapRouter = createObjectsMapRouter(productionDb);
