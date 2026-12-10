import {test} from "node:test";
import assert from "node:assert/strict";
import {directionsUrl,filterObjects,parseCoordinates,hasPoint,type MapObject} from "../src/features/objects-map/model";
const objects:MapObject[]=[
  {id:"1",name:"Парк Сонячний",address:"Центр",latitude:48.62,longitude:22.31},
  {id:"2",name:"Сад",address:"Північ",latitude:null,longitude:null},
];
test("map filters retain group labels and distinguish unlocated objects",()=>{
  assert.deepEqual(filterObjects(objects,"сонячний центр","","all").map(x=>x.id),["1"]);
  assert.deepEqual(filterObjects(objects,"","Північ","missing").map(x=>x.id),["2"]);
  assert.deepEqual(filterObjects(objects,"","Центр","missing"),[]);
  assert.equal(hasPoint({...objects[0],latitude:0,longitude:0}),true);
});
test("coordinates validation and navigation link",()=>{
  assert.deepEqual(parseCoordinates("48,62","22.31"),{latitude:48.62,longitude:22.31});
  for(const value of [""," ","NaN","Infinity","91","-91"]) assert.equal(parseCoordinates(value,"22"),null);
  assert.equal(parseCoordinates("48","181"),null);
  const url=new URL(directionsUrl({latitude:48.62,longitude:22.31}));
  assert.equal(url.hostname,"www.google.com");assert.equal(url.searchParams.get("api"),"1");
  assert.equal(url.searchParams.get("destination"),"48.62,22.31");assert.equal(url.searchParams.has("origin"),false);
});
