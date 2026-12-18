// Keep the editable quantity as text so a trailing comma or dot is not lost.
export function parseMaterialQuantity(value:string):number|null{
 const normalized=value.trim().replace(",",".");
 if(!/^\d+(\.\d{1,3})?$/.test(normalized))return null;
 const n=Number(normalized);
 return n>=0.001&&n<=1e9?n:null;
}
export function materialQuantityAllowed(value:string,available:number):boolean{
 const n=parseMaterialQuantity(value);
 return n!==null&&Math.round(n*1000)<=Math.round(available*1000);
}
export function stepMaterialQuantity(value:string,delta:number,available:number):string{
 const n=parseMaterialQuantity(value)??0;
 return String(Math.max(0,Math.min(Math.round(available*1000),Math.round((n+delta)*1000)))/1000);
}
