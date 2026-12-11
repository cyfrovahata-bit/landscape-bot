import {test} from "node:test";
import assert from "node:assert/strict";
import {nativeGpsDecision,shouldRequestBrowserGps} from "../src/features/trip-map/location";
test("native location reuses grant and never re-prompts after refusal",()=>{
  const base={isLocationAvailable:true,isAccessRequested:false,isAccessGranted:false};
  assert.equal(nativeGpsDecision(base),"request");
  assert.equal(nativeGpsDecision({...base,isAccessRequested:true,isAccessGranted:true}),"request");
  assert.equal(nativeGpsDecision({...base,isAccessRequested:true}),"settings");
  assert.equal(nativeGpsDecision({...base,isLocationAvailable:false}),"unavailable");
});
test("browser GPS can start once, reuses real grant, requires explicit retry when prompt is forgotten",()=>{
  assert.equal(shouldRequestBrowserGps("prompt",false,false),true);
  assert.equal(shouldRequestBrowserGps("granted",true,false),true);
  assert.equal(shouldRequestBrowserGps("prompt",true,false),false);
  assert.equal(shouldRequestBrowserGps(undefined,true,false),false);
  assert.equal(shouldRequestBrowserGps("prompt",true,true),true);
  assert.equal(shouldRequestBrowserGps("denied",false,true),false);
});
