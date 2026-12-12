import { db as productionDb, schema } from "@landscape/core";
import { and, eq, inArray } from "drizzle-orm";
import { pgTable, text, doublePrecision, bigint, timestamp } from "drizzle-orm/pg-core";
import { asyncRouter } from "../asyncRouter.js";

// Independent of the synced object dictionary: its address is also a group label.
export const locations = pgTable("object_locations", {
  objectId: text("object_id").primaryKey().references(() => schema.objects.id, { onDelete: "cascade" }),
  latitude: doublePrecision("latitude"),
  longitude: doublePrecision("longitude"),
  streetAddress: text("street_address"),
  notes: text("notes"),
  updatedBy: bigint("updated_by", { mode: "bigint" }).notNull(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export function createObjectsMapRouter(db: typeof productionDb, config = {
  apiKey: process.env.GOOGLE_MAPS_BROWSER_KEY?.trim() || "",
  mapId: process.env.GOOGLE_MAPS_MAP_ID?.trim() || "",
}) {
  const router = asyncRouter();
  // Read-only navigation data; the admin map and all editing remain admin-only.
  router.get("/navigation", async (req, res) => {
    if (!req.user || !["ADMIN", "BRIGADIER"].includes(req.user.role)) { res.sendStatus(403); return; }
    const ids = typeof req.query.ids === "string" ? req.query.ids.split(",").filter(Boolean).slice(0, 100) : [];
    const objects = ids.length ? await db.select({
      id: schema.objects.id, name: schema.objects.name, latitude: locations.latitude,
      longitude: locations.longitude, streetAddress: locations.streetAddress,
    }).from(schema.objects).leftJoin(locations, eq(locations.objectId, schema.objects.id))
      .where(and(eq(schema.objects.active, true), inArray(schema.objects.id, ids))) : [];
    const lat = process.env.TRIP_BASE_LATITUDE, lng = process.env.TRIP_BASE_LONGITUDE;
    const latitude = Number(lat), longitude = Number(lng);
    const base = lat?.trim() && lng?.trim() && Number.isFinite(latitude) && Number.isFinite(longitude) &&
      Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180
      ? { id: "__base", name: "База", latitude, longitude, streetAddress: null } : null;
    res.set("Cache-Control", "no-store");
    res.json({ objects, base, config: config.apiKey && config.mapId ? config : null });
  });
  // Match the already admin-only menu. All routes are behind Telegram auth.
  router.use((req, res, next) => {
    if (req.user?.role !== "ADMIN") { res.status(403).json({ error: "Лише адміністратор має доступ до карти." }); return; }
    res.set("Cache-Control", "no-store");
    next();
  });
  router.get("/", async (_req, res) => {
    const objects = await db.select({
      id: schema.objects.id, name: schema.objects.name, address: schema.objects.address,
      latitude: locations.latitude, longitude: locations.longitude, streetAddress: locations.streetAddress, notes: locations.notes,
    }).from(schema.objects)
      .leftJoin(locations, eq(locations.objectId, schema.objects.id))
      .where(eq(schema.objects.active, true));
    res.json({ objects, config: config.apiKey && config.mapId ? config : null });
  });
  router.put("/:id", async (req, res) => {
    const { latitude, longitude, streetAddress, notes } = req.body ?? {};
    if (!(latitude === null && longitude === null) && (typeof latitude !== "number" || typeof longitude !== "number" ||
      !Number.isFinite(latitude) || !Number.isFinite(longitude) ||
      Math.abs(latitude) > 90 || Math.abs(longitude) > 180)) {
      res.status(400).json({ error: "Некоректні координати." }); return;
    }
    if ((streetAddress !== undefined && (typeof streetAddress !== "string" || streetAddress.length > 500)) ||
      (notes !== undefined && (typeof notes !== "string" || notes.length > 2000))) {
      res.status(400).json({ error: "Некоректна адреса або примітка." }); return;
    }
    const [object] = await db.select({ id: schema.objects.id }).from(schema.objects)
      .where(and(eq(schema.objects.id, req.params.id), eq(schema.objects.active, true))).limit(1);
    if (!object) { res.status(404).json({ error: "Об’єкт не знайдено." }); return; }
    const updatedBy = BigInt(req.user!.tgId);
    const metadata = { ...(streetAddress === undefined ? {} : { streetAddress: streetAddress.trim() || null }),
      ...(notes === undefined ? {} : { notes: notes.trim() || null }) };
    const [saved] = await db.insert(locations).values({ objectId: object.id, latitude, longitude, updatedBy, ...metadata })
      .onConflictDoUpdate({ target: locations.objectId, set: { latitude, longitude, updatedBy, updatedAt: new Date(), ...metadata } })
      .returning({ latitude: locations.latitude, longitude: locations.longitude, streetAddress: locations.streetAddress, notes: locations.notes });
    res.json(saved);
  });
  router.delete("/:id", async (req, res) => {
    await db.update(locations).set({ latitude: null, longitude: null, updatedBy: BigInt(req.user!.tgId), updatedAt: new Date() }).where(eq(locations.objectId, req.params.id));
    res.json({ latitude: null, longitude: null });
  });
  return router;
}
export const objectsMapRouter = createObjectsMapRouter(productionDb);
