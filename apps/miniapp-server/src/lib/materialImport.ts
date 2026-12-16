import ExcelJS from "exceljs";
import {createHash} from "node:crypto";
export type ImportMode="add"|"inventory";
export type ImportLine={warehouse:string;name:string;unit:string;quantity:number};
export const mainWarehouse="Основний склад";
export const norm=(s:string)=>s.normalize("NFKC").trim().replace(/\s+/g," ").toLocaleLowerCase("uk-UA");
export const hash=(s:string|Buffer)=>createHash("sha256").update(s).digest("hex");
const cell=(v:unknown):unknown=>v&&typeof v==="object"&&"result" in v?(v as {result:unknown}).result:v;
const str=(v:unknown)=>String(cell(v)??"").trim();
export async function parseMaterials(buffer:Buffer,mode:ImportMode){
 const workbook=new ExcelJS.Workbook();
 await workbook.xlsx.load(buffer as any);
 const sheet=workbook.worksheets[0];
 if(!sheet||sheet.rowCount>20000)throw Error("Некоректний файл або понад 20 000 рядків");
 const result=new Map<string,ImportLine>(), warnings:string[]=[];
 let warehouse=mainWarehouse,header=0,nameCol=0,qtyCol=0,unitCol=0,warehouseCol=0,report=false,reportWarehouseCol=0;
 for(let n=1;n<=Math.min(15,sheet.rowCount);n++){
  const row=sheet.getRow(n);
  // Dilovod optionally includes an accounting-account group, shifting all
  // following columns. Locate the four quantity columns by their headings.
  const quantityStart=[4,5].find(c=>["на початок","прихід","витрата","на кінець"].every((label,i)=>norm(str(row.getCell(c+i).value))===label));
  if(quantityStart!==undefined){
   header=n;report=true;nameCol=quantityStart-1;reportWarehouseCol=nameCol-1;
   qtyCol=quantityStart+(mode==="add"?1:3);break;
  }
  const cols=Array.from({length:Math.min(row.cellCount,40)},(_,i)=>norm(str(row.getCell(i+1).value)));
  const find=(names:string[])=>cols.findIndex(x=>names.includes(x))+1;
  nameCol=find(["назва","матеріал","товар","найменування"]);
  qtyCol=mode==="inventory"?(find(["на кінець","залишок","фактичний залишок"])||find(["кількість"])):(find(["прихід","надходження"])||find(["кількість"]));
  unitCol=find(["одиниця","одиниця виміру","од."]);warehouseCol=find(["склад","місце зберігання"]);
  if(nameCol&&qtyCol){header=n;break;}
 }
 if(!header)throw Error("Не знайдено колонки назви та кількості або відомість по складу");
 for(let n=header+1;n<=sheet.rowCount;n++){
  const row=sheet.getRow(n);
  if(report){
   const c=row.getCell(reportWarehouseCol);if(c.master.address===c.address&&str(c.value))warehouse=str(c.value);
   const d=row.getCell(nameCol);if(d.master.address!==d.address)continue;
  }
  const name=str(row.getCell(nameCol).value);
  if(!name||/^(всього|разом|підсумок)$/i.test(name))continue;
  const raw=cell(row.getCell(qtyCol).value);
  if(raw==null||raw===""){if(mode==="inventory")warnings.push("Рядок "+n+": "+name+" — відсутня кількість");continue;}
  const quantity=typeof raw==="number"?raw:Number(str(raw).replace(/\s/g,"").replace(",","."));
  if(!Number.isFinite(quantity)||(mode==="add"&&quantity<0)||Math.abs(quantity)>1e9||Math.abs(quantity*1000-Math.round(quantity*1000))>0.0001){
   warnings.push("Рядок "+n+": "+name+" — некоректна або від’ємна кількість");continue;
  }
  if(mode==="add"&&quantity===0)continue;
  const location=warehouseCol?str(row.getCell(warehouseCol).value)||mainWarehouse:warehouse;
  const unit=unitCol?str(row.getCell(unitCol).value):"";
  if(name.length>500||location.length>200||unit.length>80)throw Error("Занадто довга назва в рядку "+n);
  const key=JSON.stringify([norm(location),mode==="inventory"?name:norm(name)]);
  const old=result.get(key);
  if(old&&old.unit&&unit&&norm(old.unit)!==norm(unit))throw Error("Різні одиниці: "+name);
  if(old&&mode==="inventory")throw Error("Повторна позиція при інвентаризації: "+name);
  result.set(key,{warehouse:location,name,unit:unit||old?.unit||"",quantity:Math.round(((old?.quantity??0)+quantity)*1000)/1000});
 }
 const items=[...result.values()].sort((a,b)=>JSON.stringify([norm(a.warehouse),a.name]).localeCompare(JSON.stringify([norm(b.warehouse),b.name]))|| (a.name<b.name?-1:a.name>b.name?1:0));
 if(!items.length)throw Error("Немає матеріалів для імпорту: перевірте колонку кількості");
 return {items,warnings,source:report?(mode==="add"?"Прихід":"На кінець"):"Кількість",fileHash:hash(buffer),contentHash:hash(JSON.stringify(items.map(i=>[norm(i.warehouse),mode==="inventory"?i.name:norm(i.name),norm(i.unit),i.quantity])))};
}
