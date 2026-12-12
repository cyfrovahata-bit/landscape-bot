import { db, schema, config, sendTelegramMessage } from "@landscape/core";
import { and, eq, isNull } from "drizzle-orm";

import { formatTripNotification, reminderDate, type Plan, type Kind } from "./tripPlanNotificationContent.js";
export { planChanged } from "./tripPlanNotificationContent.js";

export async function notifyTripPlan(kind: Kind, plan: Plan, actor = plan.createdByName) {
  try {
    const [cars, employees] = await Promise.all([db.select().from(schema.cars), db.select().from(schema.employees)]);
    const text = formatTripNotification(kind, plan, actor, cars.find(c => c.id === plan.carId)?.name ?? "", new Map(employees.map(e => [e.id, e.name])));
    const buttons = config.publicUrl && kind !== "cancelled" && kind !== "unassigned" ? [[{ text: "📋 Відкрити застосунок", webAppUrl: config.publicUrl + "/?openPlans=1" }]] : undefined;
    await sendTelegramMessage(Number(plan.foremanTgId), text, { buttons });
  } catch (error) {
    console.error("[tripPlanNotify] notification failed", kind, (error as Error).message);
  }
}

export function startTripPlanReminders() {
  let running = false;
  const tick = async () => {
    const date = reminderDate(new Date());
    if (!date || running) return;
    running = true;
    try {
      const t = schema.tripPlans;
      const due = and(eq(t.plannedDate, date), eq(t.status, "АКТИВНИЙ"), isNull(t.reminderAttemptedAt));
      const rows = await db.select({ id: t.id }).from(t).where(due);
      for (const row of rows) {
        // Atomic, durable claim: even overlapping deployments cannot send twice.
        // An ambiguous Telegram/network failure is not retried automatically.
        const [claimed] = await db.update(t).set({ reminderAttemptedAt: new Date() })
          .where(and(eq(t.id, row.id), due)).returning();
        if (claimed) await notifyTripPlan("reminder", claimed);
      }
    } catch (error) {
      console.error("[tripPlanReminder] tick failed", (error as Error).message);
    } finally { running = false; }
  };
  void tick();
  return setInterval(() => void tick(), 60000);
}
