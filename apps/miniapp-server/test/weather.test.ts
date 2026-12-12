import { test } from "node:test";
import assert from "node:assert/strict";
import { dateOffset, normalizeHour, hourlyForecast } from "../src/lib/weather.js";

const now = new Date("2026-12-10T21:30:00Z");
test("date validation and Kyiv midnight", () => {
  assert.equal(dateOffset("2026-12-11",now),1);
  assert.equal(dateOffset("2026-02-30",now).toString(),"NaN");
  assert.equal(dateOffset("2026-12-10",new Date("2026-12-10T22:30Z")),-1);
  const h=normalizeHour({interval:{startTime:"2026-12-10T22:00Z"},temperature:{degrees:0},precipitation:{probability:{percent:0}}},"2026-12-11");
  assert.equal(h?.time,"00:00"); assert.equal(h?.temperature,0); assert.equal(h?.rainProbability,0); assert.equal(h?.wind,null);
  assert.equal(normalizeHour({interval:{startTime:"2026-12-10T22:00Z"}},"2026-12-10"),null);
});
test("pagination selects only requested day, with bounded forecast and metric units",async()=>{
  const requests:URL[]=[];
  const mock:typeof fetch=async input=>{
    const url=new URL(String(input));requests.push(url);
    const records=requests.length===1?["2026-12-10T21:00Z","2026-12-10T22:00Z"]:["2026-12-11T04:00Z","2026-12-11T22:00Z"];
    return new Response(JSON.stringify({forecastHours:records.map(startTime=>({interval:{startTime},temperature:{degrees:3}})),nextPageToken:"next"}));
  };
  const hours=await hourlyForecast("test",48,22,"2026-12-11",now,mock);
  assert.deepEqual(hours.map(h=>h.time),["00:00","06:00"]);
  assert.equal(requests.length,2);assert.equal(requests[1].searchParams.get("pageToken"),"next");
  assert.equal(requests[0].searchParams.get("unitsSystem"),"METRIC");
  assert.deepEqual(await hourlyForecast("test",48,22,"2026-12-25",now,mock),[]);
  assert.equal(requests.length,2);
});
test("provider error does not reveal request URL or key",async()=>{
  await assert.rejects(hourlyForecast("secret",48,22,"2026-12-10",now,async()=>new Response("",{status:403})),{message:"Weather provider unavailable"});
});
test("provider page budget prevents further requests", async () => {
  let requests = 0;
  const mock: typeof fetch = async () => {
    requests++;
    return new Response(JSON.stringify({forecastHours:[],nextPageToken:"next"}));
  };
  await assert.rejects(hourlyForecast("test",48,22,"2026-12-11",now,mock,()=>requests<1),{message:"Weather quota reached"});
  assert.equal(requests,1);
});
