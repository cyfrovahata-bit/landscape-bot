import { money } from "./accountingRows.js";
import { isBrigadierPosition, isSeniorPosition, type ObjectSalaryPack } from "./payroll.js";
import type { Deduction } from "./deductions.js";

export type HourlyRates = { brigadier: number; senior: number; worker: number };
export type HourlyApproval = {
  eventIds: string[];
  rates: HourlyRates;
  salaryPacks: ObjectSalaryPack[];
  deductions: { items: Deduction[]; total: number; perEmployee: { employeeId: string; amount: number }[] };
};

export function readHourlyRates(input: unknown): HourlyRates | null {
  const rates = input as Partial<HourlyRates> | null;
  const valid = (rate: unknown): rate is number =>
    typeof rate === "number" && Number.isFinite(rate) && rate > 0 && rate <= 10_000_000 &&
    Math.abs(rate * 100 - Math.round(rate * 100)) < 0.000001;
  if (!rates || !valid(rates.brigadier) || !valid(rates.senior) || !valid(rates.worker)) return null;
  return { brigadier: rates.brigadier, senior: rates.senior, worker: rates.worker };
}

export function buildHourlyPacks(
  objects: { objectId: string; objectName: string }[],
  hours: { objectId: string; hoursByEmployee: Map<string, { name: string; ms: number }> }[],
  employees: Map<string, { position: string | null }>,
  rates: HourlyRates,
): ObjectSalaryPack[] {
  const objectNames = new Map(objects.map(object => [object.objectId, object.objectName]));
  return hours.map(({ objectId, hoursByEmployee }) => {
    const rows = [...hoursByEmployee].filter(([, time]) => Number.isFinite(time.ms) && time.ms > 0)
      .map(([employeeId, { name, ms }]) => {
        const position = employees.get(employeeId)?.position;
        const role = isBrigadierPosition(position, true) ? "brigadier" : isSeniorPosition(position) ? "senior" : "worker";
        const hours = ms / 3_600_000;
        return { employeeId, employeeName: name, hours, pay: money(hours * rates[role]), coefTotal: 1, points: 0 };
      });
    return { objectId, objectName: objectNames.get(objectId) ?? objectId, rows,
      objectTotal: money(rows.reduce((sum, row) => sum + row.pay, 0)), companyPay: 0, sumPoints: 0 };
  });
}

/** Joins separately approved portions of a day for display without changing their payouts. */
export function mergeSalaryPacks(groups: ObjectSalaryPack[][]): ObjectSalaryPack[] {
  const packs = new Map<string, ObjectSalaryPack>();
  for (const group of groups) {
    for (const pack of group) {
      const target = packs.get(pack.objectId) ?? { ...pack, rows: [], objectTotal: 0, companyPay: 0, sumPoints: 0 };
      target.objectTotal = money(target.objectTotal + pack.objectTotal);
      target.companyPay = money(target.companyPay + pack.companyPay);
      target.sumPoints += pack.sumPoints;
      for (const row of pack.rows) {
        const existing = target.rows.find(r => r.employeeId === row.employeeId);
        if (existing) {
          existing.hours += row.hours;
          existing.pay = money(existing.pay + row.pay);
          existing.points += row.points;
        } else target.rows.push({ ...row });
      }
      packs.set(pack.objectId, target);
    }
  }
  return [...packs.values()];
}
