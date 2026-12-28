import { test } from "node:test";
import assert from "node:assert/strict";
import { correctHours, editableHours } from "../src/lib/approvalHours.js";
import { mergeObjects } from "../src/lib/dayMath.js";

const date = "2026-10-11";
const names = new Map([["a", "Анна"], ["b", "Олег"]]);
const change = { tripSeq: 1, objectId: "garden", employeeId: "a", hours: 2.5 };
function trip(tripSeq: number, status = "АКТИВНА") {
  return { tripSeq, status, employeeIds: ["a","b"], objects: [{
    objectId: "garden", objectName: "Сад", works: [{ workId: "1", workName: "Газон", volume: 100 }],
    sessions: [8,10].map(h => ({
      employeeId: "a", employeeName: "Анна",
      droppedAt: new Date(Date.UTC(2026,9,11,h)).toISOString(),
      pickedUpAt: new Date(Date.UTC(2026,9,11,h+1)).toISOString(),
    })),
  }] };
}

test("correct a repeated visit, preserve the approved leg, volumes and original intervals", () => {
  const all = [trip(0,"ЗАТВЕРДЖЕНО"), trip(1)];
  const { after, audit } = correctHours(all,date,[change],names);
  assert.deepEqual(after[0],all[0]);
  assert.equal(editableHours(all).length,1);
  assert.equal(editableHours(all)[0].rows[0].hours,2);
  assert.equal(editableHours(after)[0].rows[0].hours,2.5);
  assert.deepEqual(audit[0].before,all[1].objects[0].sessions);
  assert.deepEqual(after[1].objects[0].works,all[1].objects[0].works);
  const merged = mergeObjects(after.map(t=>t.objects));
  assert.equal(editableHours([{...trip(1),objects:merged}])[0].rows[0].hours,4.5);
});
test("enter missing hours and reset another person to zero", () => {
  assert.equal(editableHours([trip(1)])[0].rows[1].hours,null);
  const { after } = correctHours([trip(1)],date,[{...change,hours:0},{...change,employeeId:"b",hours:1.25}],names);
  assert.deepEqual(editableHours(after)[0].rows.map(r=>r.hours),[0,1.25]);
});
test("reject nonpending legs, duplicates, invalid values, outsiders and daily overflow", () => {
  for (const status of ["ПОВЕРНУТО","ЗАТВЕРДЖЕНО"])
    assert.throws(()=>correctHours([trip(1,status)],date,[change],names));
  for (const hours of [-1,24.01,1.234,Infinity,NaN,"2",null])
    assert.throws(()=>correctHours([trip(1)],date,[{...change,hours}],names));
  for (const patch of [{objectId:"other"},{tripSeq:3},{employeeId:"outside"}])
    assert.throws(()=>correctHours([trip(1)],date,[{...change,...patch}],names));
  assert.throws(()=>correctHours([trip(1)],date,[change,change],names));
  assert.throws(()=>correctHours([trip(0,"ЗАТВЕРДЖЕНО"),trip(1)],date,[{...change,hours:23}],names));
});
