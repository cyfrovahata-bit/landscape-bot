import { test } from "node:test";
import assert from "node:assert/strict";
import { reminderDate, formatTripNotification, planChanged } from "../src/lib/tripPlanNotificationContent.js";
const plan = { foremanTgId: 1n, createdByName: "Адмін", carId: "c", employeeIds: '["e"]', objects: '[{"objectName":"Сад","works":[{"workName":"Обрізка","unit":"шт"}]}]', note: "Примітка", plannedDate: "2026-12-13", plannedTime: "08:00" };
test("reminder uses Kyiv time in winter and summer, including date rollover", () => {
  assert.equal(reminderDate(new Date("2026-12-12T06:59:00Z")), null);
  assert.equal(reminderDate(new Date("2026-12-12T07:00:00Z")), "2026-12-13");
  assert.equal(reminderDate(new Date("2026-07-12T06:00:00Z")), "2026-07-13");
  assert.equal(reminderDate(new Date("2026-12-31T21:59:00Z")), "2027-01-01");
  assert.equal(reminderDate(new Date("2026-12-31T22:00:00Z")), null);
});
test("notification includes date, time, work and resolved names", () => {
  const text = formatTripNotification("assigned", plan, "Адмін", "Renault", new Map([["e","Іван"]]));
  for (const part of ["13.12.2026", "08:00", "Сад", "Обрізка, шт", "Renault", "Іван", "Примітка"]) assert.ok(text.includes(part));
});
test("no change is silent, date/time edits are detected", () => {
  assert.equal(planChanged(plan, plan), false);
  assert.equal(planChanged(plan, {...plan, plannedTime:"09:00"}), true);
  assert.equal(planChanged(plan, {...plan, plannedDate:"2026-12-14"}), true);
});

test("reminder migration and atomic claim preserve plans and exclude cancelled or already claimed trips", async () => {
  const { PGlite } = await import("@electric-sql/pglite");
  const { readFile } = await import("node:fs/promises");
  const pg = new PGlite();
  try {
    await pg.exec(await readFile("packages/core/drizzle/0006_trip_plans.sql", "utf8"));
    await pg.exec(await readFile("packages/core/drizzle/0021_trip_plan_schedule.sql", "utf8"));
    await pg.exec("INSERT INTO trip_plans (id, foreman_tg_id, created_by_tg_id, planned_date) VALUES ('due', 1, 2, '2026-12-13'), ('used', 1, 2, '2026-12-13'), ('later', 1, 2, '2026-12-14')");
    await pg.exec("UPDATE trip_plans SET status='ВИКОРИСТАНИЙ' WHERE id='used'");
    await pg.exec(await readFile("packages/core/drizzle/0024_trip_plan_reminder.sql", "utf8"));
    const claim = "UPDATE trip_plans SET reminder_attempted_at=NOW() WHERE planned_date='2026-12-13' AND status='АКТИВНИЙ' AND reminder_attempted_at IS NULL RETURNING id";
    assert.deepEqual((await pg.query(claim)).rows, [{id:"due"}]);
    assert.deepEqual((await pg.query(claim)).rows, []);
    assert.equal((await pg.query("SELECT id FROM trip_plans")).rows.length, 3);
  } finally { await pg.close(); }
});
