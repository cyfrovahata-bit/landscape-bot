import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { db, schema, config } from "@landscape/core";
import { eq, sql } from "drizzle-orm";
import express, { type Request, type Response, type NextFunction } from "express";
import { normRole } from "./authMiddleware.js";

const accounts = {
  admin: { id: 900001, name: "Тестовий Адміністратор", role: "АДМІН" },
  north: { id: 900002, name: "Лісовий Андрій Петрович", role: "БРИГАДИР" },
  south: { id: 900003, name: "Садова Олена Іванівна", role: "БРИГАДИР" },
  west: { id: 900004, name: "Зелений Максим Олегович", role: "БРИГАДИР" },
  "audit-admin": { id: 900006, name: "Тестовий Адміністратор Аудиту", role: "АДМІН" },
  warehouse: { id: 900007, name: "Тестовий завідувач складу", role: "Завідувач складу" },
  admin2: { id: 900005, name: "Тестовий Адміністратор 2", role: "АДМІН" },
} as const;

const COOKIE = "__Host-landscape_test";
const SESSION_SECONDS = 8 * 60 * 60;
const digest = (s: string) => createHash("sha256").update(s).digest();
function accountFor(name: string) {
  return name === "audit-north" ? accounts.north : Object.hasOwn(accounts, name) ? accounts[name as keyof typeof accounts] : undefined;
}
function passwordFor(name: string) {
  return name === "audit-admin" || name === "audit-north" ? process.env.TEST_AUDIT_PASSWORD : process.env.TEST_ACCESS_PASSWORD;
}
function validPassword(name: string, password: string) {
  const expected = passwordFor(name);
  return !!accountFor(name) && !!expected && expected.length >= 32 && timingSafeEqual(digest(password), digest(expected));
}
function sign(name: string, expires: number, secret: string) {
  return createHmac("sha256", secret).update(`landscape-test-session-v1:${name}:${expires}`).digest("base64url");
}
function sessionName(req: Request) {
  const cookie = (req.header("cookie") || "").split(";").map(v => v.trim()).find(v => v.startsWith(COOKIE + "="))?.slice(COOKIE.length + 1);
  if (!cookie || cookie.length > 256) return "";
  const [name, exp, signature, extra] = cookie.split(".");
  const expires = Number(exp);
  const secret = passwordFor(name);
  const now = Math.floor(Date.now() / 1000);
  if (extra !== undefined || !accountFor(name) || !secret || secret.length < 32 || !Number.isSafeInteger(expires) || expires <= now || expires > now + SESSION_SECONDS || !signature) return "";
  return timingSafeEqual(digest(signature), digest(sign(name, expires, secret))) ? name : "";
}
function loginPage(res: Response, invalid = false) {
  res.set("Cache-Control", "no-store");
  res.set("Content-Security-Policy", "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'");
  res.status(invalid ? 401 : 200).type("html").send(`<!doctype html><html lang="uk"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Ландшафтний острів — тестовий вхід</title><style>body{margin:0;background:#f2f3ed;font:16px system-ui;color:#183c2d;display:grid;min-height:100vh;place-items:center}main{box-sizing:border-box;width:min(90%,390px);padding:28px;border:1px solid #dce3d7;border-radius:24px;background:#fff}h1{font-size:24px;margin:8px 0}p{color:#607369}label{display:block;margin:18px 0 6px}input,button{box-sizing:border-box;width:100%;padding:12px;border:1px solid #d1dcd3;border-radius:12px;font:inherit}button{margin-top:22px;background:#255a43;color:white;font-weight:600;border:0}.error{color:#a73535}</style><main><small>Тестове середовище</small><h1>Ландшафтний острів</h1><p>Увійдіть під тестовим обліковим записом.</p>${invalid ? '<p class="error" role="alert">Невірний логін або пароль.</p>' : ''}<form action="/test-login" method="post"><label for="username">Логін</label><input id="username" name="username" autocomplete="username" required maxlength="50"><label for="password">Пароль</label><input id="password" name="password" type="password" autocomplete="current-password" required maxlength="512"><button type="submit">Увійти</button></form></main></html>`);
}
const parseLogin = express.urlencoded({ extended: false, limit: "4kb", parameterLimit: 3 });
export async function requireTestLogin(req: Request, res: Response, next: NextFunction) {
  if (!config.isTestEnvironment) { res.sendStatus(404); return; }
  if (req.path === "/test-login" && req.method === "GET") { loginPage(res); return; }
  if (req.path === "/test-login" && req.method === "POST") {
    if (req.header("origin") !== "https://" + req.get("host")) { res.sendStatus(403); return; }
    parseLogin(req, res, async (error) => {
      if (error) { res.sendStatus(400); return; }
      const name = typeof req.body?.username === "string" ? req.body.username : "";
      const password = typeof req.body?.password === "string" ? req.body.password : "";
      if (!validPassword(name, password)) { loginPage(res, true); return; }
      try {
        const [row] = await db.select().from(schema.users).where(eq(schema.users.tgId, BigInt(accountFor(name)!.id))).limit(1);
        if (!row?.active) { loginPage(res, true); return; }
        const expires = Math.floor(Date.now() / 1000) + SESSION_SECONDS;
        res.cookie(COOKIE, `${name}.${expires}.${sign(name, expires, passwordFor(name)!)}`, { httpOnly: true, secure: true, sameSite: "strict", path: "/", maxAge: SESSION_SECONDS * 1000 });
        res.set("Cache-Control", "no-store").redirect(303, "/");
      } catch (e) { next(e); }
    });
    return;
  }
  const header = req.header("authorization") || "";
  const raw = header.startsWith("Basic ") ? Buffer.from(header.slice(6), "base64").toString("utf8") : "";
  const split = raw.indexOf(":");
  const basicName = split >= 0 ? raw.slice(0, split) : "";
  const password = split >= 0 ? raw.slice(split + 1) : "";
  const name = sessionName(req) || (validPassword(basicName, password) ? basicName : "");
  const account = accountFor(name);
  if (!account) {
    if (req.method === "GET" && req.path === "/" && req.header("accept")?.includes("text/html")) { loginPage(res); return; }
    res.set("WWW-Authenticate", 'Basic realm="GreenHand Test", charset="UTF-8"');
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
