import { test } from "node:test";
import assert from "node:assert/strict";
import { estimatedFuelLiters } from "../src/lib/fuelConsumption.js";
test("estimated fuel uses distance and configured rate with two decimal places", () => {
  assert.equal(estimatedFuelLiters(229, 8.5), 19.47);
  assert.equal(estimatedFuelLiters(140, 10), 14);
  assert.equal(estimatedFuelLiters(3, 8.75), 0.26);
  assert.equal(estimatedFuelLiters(0, 8), 0);
  for (const rate of [null, undefined, 0, -1, NaN]) assert.equal(estimatedFuelLiters(100, rate), null);
  assert.equal(estimatedFuelLiters(-1, 8), null);
});
