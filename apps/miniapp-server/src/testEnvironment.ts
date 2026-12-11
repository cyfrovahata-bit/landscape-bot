import { createHash, timingSafeEqual } from "node:crypto";
import { db, schema, config } from "@landscape/core";
import { eq, sql } from "drizzle-orm";
import type { Request, Response, NextFunction } from "express";
import { normRole } from "./authMiddleware.js";

const accounts = {
  admin: { id: 900001, name: "Тестовий Адміністратор", role: "АДМІН" },
  north: { id: 900002, name: "Лісовий Андрій Петрович", role: "БРИГАДИР" },
  south: { id: 900003, name: "Садова Олена Іванівна", role: "БРИГАДИР" },
  west: { id: 900004, name: "Зелений Максим Олегович", role: "БРИГАДИР" },
  "audit-admin": { id: 900006, name: "Тестовий Адміністратор Аудиту", role: "АДМІН" },
  admin2: { id: 900005, name: "Тестовий Адміністратор 2", role: "АДМІН" },
} as const;

export async function requireTestLogin(req: Request, res: Response, next: NextFunction) {
  if (!config.isTestEnvironment) { res.sendStatus(404); return; }
  const header = req.header("authorization") || "";
  const raw = header.startsWith("Basic ") ? Buffer.from(header.slice(6), "base64").toString("utf8") : "";
  const split = raw.indexOf(":");
  const name = split >= 0 ? raw.slice(0, split) : "";
  const password = split >= 0 ? raw.slice(split + 1) : "";
  const auditLogin = name === "audit-admin" || name === "audit-north";
  const account = name === "audit-north" ? accounts.north : Object.hasOwn(accounts, name) ? accounts[name as keyof typeof accounts] : undefined;
  const expected = auditLogin ? process.env.TEST_AUDIT_PASSWORD : process.env.TEST_ACCESS_PASSWORD;
  const digest = (s: string) => createHash("sha256").update(s).digest();
  if (!account || !expected || expected.length < 32 || !timingSafeEqual(digest(password), digest(expected))) {
    res.set("WWW-Authenticate", 'Basic realm="Landscape Island Test", charset="UTF-8"');
    res.status(401).send("Ландшафтний острів — потрібен вхід у тестовий додаток"); return;
  }
  if (!["GET", "HEAD", "OPTIONS"].includes(req.method)) {
    const origin = req.header("origin");
    if (req.header("x-greenhand-client") !== "miniapp" || (origin && origin !== "https://" + req.get("host"))) {
      res.status(403).json({ error: "Invalid test request origin" }); return;
    }
  }
  try {
    const [row] = await db.select().from(schema.users).where(eq(schema.users.tgId, BigInt(account.id))).limit(1);
    if (!row?.active) { res.sendStatus(403); return; }
    req.user = { tgId: Number(row.tgId), pib: row.pib, role: normRole(row.role) };
    res.set("Cache-Control", "no-store");
    next();
  } catch (error) { next(error); }
}

export async function seedTestData() {
  if (!config.isTestEnvironment) throw new Error("Test seeding forbidden");
  await db.transaction(async tx => {
    await tx.execute(sql`CREATE TABLE IF NOT EXISTS test_accounting_rows (export_key text PRIMARY KEY, rows_json jsonb NOT NULL)`);
    await tx.insert(schema.users).values(Object.values(accounts).map(a => ({ tgId: BigInt(a.id), pib: a.name, role: a.role, active: true }))).onConflictDoNothing();
    const brigades = [
      ["north", "Північ", accounts.north.name, "Дубовий Іван Сергійович", "Квіткова Марія Андріївна", "Ясен Богдан Ігорович"],
      ["south", "Південь", accounts.south.name, "Кленова Ірина Василівна", "Грушевий Назар Юрійович", "Березюк Павло Романович"],
      ["west", "Захід", accounts.west.name, "Вербова Анна Олександрівна", "Липовий Дмитро Петрович", "Троянда Софія Миколаївна"],
    ];
    await tx.insert(schema.employees).values(brigades.flatMap(([id, label, ...names]) => names.map((name, i) => ({
      id: `test-${id}-${i+1}`, name, brigadeId: `test-${id}`,
      position: i === 0 ? `Бригадир Бригада «${label}»` : i === 1 ? "Старший садівник" : "Робітник", active: true,
    })))).onConflictDoNothing();
    await tx.insert(schema.objects).values([
      ["Парк", "Парк «Сонячний»", "Сквер «Весняний»", "Алея «Кленова»"],
      ["Житлові комплекси", "ЖК «Зелений квартал»", "ЖК «Садовий»", "ЖК «Липовий»"],
      ["Комерційні об’єкти", "Офіс «Горизонт»", "ТЦ «Панорама»", "Готель «Вересень»"],
    ].flatMap(([group,...names], i) => names.map((name,j)=>({id:`test-object-${i+1}-${j+1}`,name,address:group,active:true})))).onConflictDoNothing();
    await tx.insert(schema.cars).values(["Renault Trafic","Ford Transit","Volkswagen Transporter","Toyota Hilux","Fiat Doblo"].map((name,i)=>({id:`test-car-${i+1}`,name,plate:`TEST ${101+i}`,active:true}))).onConflictDoNothing();
    const works = [
      ["Догляд","Газони","Косіння газону","м²",5],["Догляд","Газони","Аерація газону","м²",8],
      ["Догляд","Дерева","Обрізка дерев","шт",120],["Догляд","Дерева","Полив дерев","шт",25],
      ["Благоустрій","Посадка","Посадка кущів","шт",65],["Благоустрій","Посадка","Посадка дерев","шт",250],
      ["Благоустрій","Ґрунт","Розсипання мульчі","м³",350],["Благоустрій","Ґрунт","Підготовка ґрунту","м²",18],
      ["Прибирання",null,"Збір листя","м²",3],["Прибирання",null,"Вивезення гілок","м³",180],
      ["Обслуговування",null,"Ремонт поливу","год",180],["Обслуговування",null,"Очищення доріжок","м²",6],
    ] as const;
    await tx.insert(schema.works).values(works.map(([category,subcategory,name,unit,tariff],i)=>({id:`test-work-${i+1}`,category,subcategory,name,unit,tariff,description:"Тестова робота",active:true}))).onConflictDoNothing();
    await tx.insert(schema.materials).values([{id:"test-mat-1",name:"Мульча",unit:"м³",category:"Ґрунти"},{id:"test-mat-2",name:"Трава газонна",unit:"кг",category:"Насіння"},{id:"test-mat-3",name:"Добриво",unit:"кг",category:"Догляд"}]).onConflictDoNothing();
    await tx.insert(schema.tools).values([{id:"test-tool-1",name:"Газонокосарка",category:"Техніка"},{id:"test-tool-2",name:"Секатор",category:"Ручні інструменти"}]).onConflictDoNothing();
    await tx.insert(schema.logisticDirections).values([{id:"test-log-1",name:"Доставка матеріалів",tariff:250},{id:"test-log-2",name:"Вивіз відходів",tariff:350}]).onConflictDoNothing();
    await tx.insert(schema.appFeatures).values({key:"backdatedEntry",enabled:true,updatedBy:900001n}).onConflictDoNothing();
  });
  console.log("[test] isolated synthetic dictionaries seeded");
}
