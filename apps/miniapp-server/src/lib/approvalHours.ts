import type { ObjectInput, WorkSession } from "./dayMath.js";

type Leg = { tripSeq: number; status: string; employeeIds: string[]; objects: ObjectInput[] };

function elapsed(s: WorkSession) {
  return Math.max(0, Date.parse(s.pickedUpAt ?? new Date().toISOString()) - Date.parse(s.droppedAt));
}

export function editableHours(trips: Leg[]) {
  return trips.filter(t => t.status === "АКТИВНА").flatMap(t => t.objects.map(o => ({
    tripSeq: t.tripSeq, objectId: o.objectId, objectName: o.objectName,
    rows: [...new Set(t.employeeIds)].map(employeeId => {
      const sessions = (o.sessions ?? []).filter(s => s.employeeId === employeeId);
      return {
        employeeId, employeeName: sessions[0]?.employeeName,
        hours: sessions.length ? Math.round(sessions.reduce((sum,s) => sum + elapsed(s), 0) / 36000) / 100 : null,
      };
    }),
  })));
}

// Edit the exact leg, never the merged daily object. Preserve raw intervals in the audit.
export function correctHours<T extends Leg>(trips: T[], date: string, changes: unknown, names: Map<string,string>) {
  if (!Array.isArray(changes) || !changes.length) throw new Error("Немає змін для збереження.");
  const after = structuredClone(trips);
  const seen = new Set<string>();
  const people = new Set<string>();
  const audit = changes.map(change => {
    const { tripSeq, objectId, employeeId, hours } = change ?? {};
    const trip = after.find(t => t.tripSeq === tripSeq && t.status === "АКТИВНА");
    const obj = trip?.objects.find(o => o.objectId === objectId);
    const key = JSON.stringify([tripSeq, objectId, employeeId]);
    if (!trip || !obj || !trip.employeeIds.includes(employeeId) || seen.has(key))
      throw new Error("Перевірте поїздку, обʼєкт і працівника.");
    if (typeof hours !== "number" || !Number.isFinite(hours) || hours < 0 || hours > 24 ||
        Math.round(hours * 100) / 100 !== hours)
      throw new Error("Допустимо від 0 до 24 годин, до двох знаків після коми.");
    seen.add(key);
    people.add(employeeId);
    const before = (obj.sessions ?? []).filter(s => s.employeeId === employeeId);
    const employeeName = before[0]?.employeeName || names.get(employeeId);
    if (!employeeName) throw new Error("Працівника немає у довіднику.");
    // Manual hours use the same duration-based session format as the road timesheet.
    const droppedAt = before[0]?.droppedAt ?? date + "T06:00:00.000Z";
    const pickedUpAt = new Date(Date.parse(droppedAt) + Math.round(hours * 3600000)).toISOString();
    obj.sessions = (obj.sessions ?? []).filter(s => s.employeeId !== employeeId);
    obj.sessions.push({ employeeId, employeeName, droppedAt, pickedUpAt });
    return { tripSeq, objectId, employeeId, employeeName, before, hours };
  });
  for (const id of people) {
    const total = after.flatMap(t => t.objects).flatMap(o => o.sessions ?? [])
      .filter(s => s.employeeId === id).reduce((sum,s) => sum + elapsed(s), 0);
    if (!Number.isFinite(total) || total > 86400000)
      throw new Error("Сума годин працівника за всі поїздки дня перевищує 24 години.");
  }
  return { after, audit };
}
