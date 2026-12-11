import {test} from "node:test";
import assert from "node:assert/strict";
import {normalizeRoutePoint} from "../src/features/trip-map/routeGeometry";
test("Routes LatLngAltitude numeric properties work without invoking numbers", () => {
  assert.deepEqual(normalizeRoutePoint({lat:48.6,lng:22.3}),{lat:48.6,lng:22.3});
});
test("legacy LatLng methods and invalid coordinates", () => {
  assert.deepEqual(normalizeRoutePoint({lat(){return 48.6},lng(){return 22.3}}),{lat:48.6,lng:22.3});
  assert.equal(normalizeRoutePoint({lat:NaN,lng:22}),null);
  assert.equal(normalizeRoutePoint({lat:91,lng:22}),null);
});
