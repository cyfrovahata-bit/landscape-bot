import type { schema } from "@landscape/core";

export type Plan = Pick<typeof schema.tripPlans.$inferSelect, "foremanTgId" | "createdByName" | "carId" | "employeeIds" | "objects" | "note" | "plannedDate" | "plannedTime">;
export type Kind = "assigned" | "updated" | "cancelled" | "unassigned" | "reminder";
const headings: Record<Kind, string> = {
  assigned: "📋 Вам заплановано виїзд",
  updated: "✏️ Запланований виїзд змінено",
  cancelled: "❌ Запланований виїзд скасовано",
  unassigned: "🔄 Виїзд передано іншому бригадиру",
  reminder: "🔔 Нагадування: завтра заплановано виїзд",
};

export function planChanged(previous: Plan, next: Omit<Plan, "createdByName">): boolean {
  return (["carId", "employeeIds", "objects", "note", "plannedDate", "plannedTime"] as const).some(k => previous[k] !== next[k]);
}

export function reminderDate(now: Date): string | null {
  const date = now.toLocaleDateString("sv-SE", { timeZone: "Europe/Kyiv" });
  const time = now.toLocaleTimeString("sv-SE", { timeZone: "Europe/Kyiv", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
  if (time < "09:00") return null;
  return new Date(Date.parse(date + "T00:00:00Z") + 86400000).toISOString().slice(0, 10);
}

export function formatTripNotification(kind: Kind, plan: Plan, actor: string, carName: string, employeeNames: Map<string, string>): string {
  const objects = JSON.parse(plan.objects || "[]") as { objectName: string; works?: { workName: string; unit?: string }[] }[];
  const employees = JSON.parse(plan.employeeIds || "[]") as string[];
  const lines = [
    "*" + headings[kind] + "*",
    `📅 Дата: ${plan.plannedDate?.split("-").reverse().join(".") || "Не визначено"}`,
    `🕘 Час: ${plan.plannedTime || "Не визначено"}`,
    `👤 ${kind === "updated" ? "Змінив" : kind === "cancelled" ? "Скасував" : kind === "unassigned" ? "Перепризначив" : "Запланував"}: ${actor}`,
    `🚙 Авто: ${carName || "Не обрано"}`,
    `👥 Люди: ${employees.map(id => employeeNames.get(id) ?? id).join(", ") || "Не обрано"}`,
    "📍 Об’єкти та роботи:",
    ...objects.flatMap(o => [o.objectName, ...(o.works?.length ? o.works.map(w => "  • " + w.workName + (w.unit ? ", " + w.unit : "")) : ["  • Роботи не обрано"])]),
  ];
  if (!objects.length) lines.push("Не обрано");
  if (plan.note) lines.push("📝 " + plan.note);
  const message = lines.join("\n");
  return message.length > 3900 ? message.slice(0, 3850) + "\n… Повний план у застосунку." : message;
}

