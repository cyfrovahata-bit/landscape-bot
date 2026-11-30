import { test } from "node:test";
import assert from "node:assert/strict";
import { buildHourlyPacks, mergeSalaryPacks, readHourlyRates } from "../src/hourlyPayroll.js";
import { applyDeductions } from "../src/deductions.js";

test("погодинна оплата за трьома ролями бере фактичний час, включно з короткими сесіями", () => {
  const objects = [{ objectId: "o1", objectName: "Об’єкт" }];
  const hours = [{ objectId: "o1", hoursByEmployee: new Map([
    ["b", { name: "Бригадир", ms: 8 * 3_600_000 }],
    ["s", { name: "Старший", ms: 7 * 3_600_000 }],
    ["w", { name: "Робітник", ms: 60_000 }],
    ["absent", { name: "Без годин", ms: 0 }],
  ]) }];
  const rates = { brigadier: 280, senior: 240, worker: 200 };
  const packs = buildHourlyPacks(objects, hours, new Map([["b", { position: "Бригадир" }], ["s", { position: "Старший майстер" }]]), rates);
  assert.deepEqual(packs[0].rows.map(row => row.pay), [2240, 1680, 3.33]);
  assert.equal(packs[0].objectTotal, 3923.33);
  assert.equal(packs[0].companyPay, 0);
  const net = applyDeductions(packs, ["b", "s", "w"], [{ id: "d1", amount: 3, reason: "Відрахування" }]).salaryPacks;
  const combined = mergeSalaryPacks([packs, net]);
  assert.deepEqual(combined[0].rows.map(row => row.pay), [4479, 3359, 5.66]);
  assert.equal(combined[0].objectTotal, 7843.66);
  assert.equal(packs[0].rows[2].pay, 3.33);
});

test("усі три ставки мають бути додатними числами з точністю до копійки", () => {
  const rates = { brigadier: 280, senior: 240.15, worker: 200 };
  assert.deepEqual(readHourlyRates(rates), rates);
  assert.equal(readHourlyRates({ ...rates, senior: 0 }), null);
  assert.equal(readHourlyRates({ ...rates, worker: 200.001 }), null);
  assert.equal(readHourlyRates({ brigadier: 280, worker: 200 }), null);
});
