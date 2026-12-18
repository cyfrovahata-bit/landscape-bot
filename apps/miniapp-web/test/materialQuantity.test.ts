import {test} from "node:test";
import assert from "node:assert/strict";
import {parseMaterialQuantity,materialQuantityAllowed,stepMaterialQuantity} from "../src/lib/materialQuantity.js";
test("fractional material quantities accept comma and dot and reject excessive or invalid amounts",()=>{
 for(const s of ["0.4","0,4","0.400"])assert.equal(parseMaterialQuantity(s),0.4);
 for(const s of ["0.","0,","","-1","0","0.0001","1e2"])assert.equal(parseMaterialQuantity(s),null);
 assert.equal(materialQuantityAllowed("0,4",0.4),true);
 assert.equal(materialQuantityAllowed("0.401",0.4),false);
 assert.equal(materialQuantityAllowed("0.001",-2),false);
 assert.equal(stepMaterialQuantity("0.4",1,0.7),"0.7");
 assert.equal(stepMaterialQuantity("0.4",1,5),"1.4");
});
