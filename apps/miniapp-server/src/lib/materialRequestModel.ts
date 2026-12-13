export type RequestItem = {materialId:string;materialName:string;unit:string;ordered:number;prepared:number|null};
export const isWarehouseRole=(role:string)=>role.trim().toLocaleLowerCase("uk-UA")==="завідувач складу";
export const validQuantity=(n:unknown,zero=false):n is number=>typeof n==="number"&&Number.isFinite(n)&&n>=(zero?0:0.001)&&n<=1e9&&Math.abs(n*1000-Math.round(n*1000))<0.0001;
export function prepareItems(items:RequestItem[],input:unknown):RequestItem[]|null {
  if(!Array.isArray(input)||input.length!==items.length)return null;
  const map=new Map<string,number>();
  for(const v of input){if(!v||typeof v.materialId!=="string"||!validQuantity(v.prepared,true)||map.has(v.materialId))return null;map.set(v.materialId,v.prepared);}
  if(items.some(i=>!map.has(i.materialId)))return null;
  return items.map(i=>({...i,prepared:map.get(i.materialId)!}));
}
