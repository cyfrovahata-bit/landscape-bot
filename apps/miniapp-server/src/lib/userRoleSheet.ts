import {sheetsClient,sheetNames} from "@landscape/core";
import {normRole} from "../authMiddleware.js";
const {SHEET_NAMES,USERS_HEADERS}=sheetNames;
type Sheet=Awaited<ReturnType<typeof sheetsClient.loadSheet>>;
type Cell={row1Based:number;col0Based:number;value:string};
export class RoleEditError extends Error{constructor(public status:number,message:string){super(message);}}
export function planRoleCells(sheet:Sheet,actorId:string,targetId:string,role:string):Cell[]{
 const map=sheet.map;
 const idCol=map[USERS_HEADERS.tgId],roleCol=map[USERS_HEADERS.role],activeCol=map[USERS_HEADERS.active];
 if([idCol,roleCol,activeCol].some(i=>i===undefined))throw new RoleEditError(409,"У таблиці відсутні обов’язкові стовпці користувачів");
 const matches=(id:string)=>sheet.all.map((r,i)=>({r,i})).filter(({r,i})=>i>0&&String(r[idCol]??"").trim()===id);
 const actor=matches(actorId).at(-1)?.r;
 if(!actor||!["так","true","1","yes"].includes(String(actor[activeCol]??"").trim().toLowerCase())||normRole(String(actor[roleCol]??""))!=="ADMIN")throw new RoleEditError(403,"Роль адміністратора більше не активна в таблиці");
 const target=matches(targetId);
 if(!target.length)throw new RoleEditError(404,"Користувача не знайдено в таблиці");
 return target.map(({i})=>({row1Based:i+1,col0Based:roleCol,value:role}));
}
export async function writeUserRoleToSheet(actorId:string,targetId:string,role:string){
 if(process.env.GREENHAND_TEST==="1")return;
 const sheet=await sheetsClient.loadSheet(SHEET_NAMES.users);
 const cells=planRoleCells(sheet,actorId,targetId,role);
 await sheetsClient.updateCells(SHEET_NAMES.users,cells);
 // Re-read by TG_ID, not by physical row, to detect a concurrent sheet edit.
 const readback=await sheetsClient.loadSheet(SHEET_NAMES.users);
 const verify=planRoleCells(readback,actorId,targetId,role);
 if(verify.some(c=>String(readback.all[c.row1Based-1]?.[c.col0Based]??"").trim()!==role))throw new RoleEditError(409,"Роль у таблиці не підтверджена; оновіть список і повторіть");
}

/** Archive the account in place; keeping its name and ID preserves historical reports. */
export function planDeleteCells(sheet:Sheet,actorId:string,targetId:string):Cell[]{
 const roles=planRoleCells(sheet,actorId,targetId,"Видалено");
 const activeCol=sheet.map[USERS_HEADERS.active];
 return roles.flatMap(c=>[c,{row1Based:c.row1Based,col0Based:activeCol,value:"Ні"}]);
}
export async function markUserDeletedInSheet(actorId:string,targetId:string){
 if(process.env.GREENHAND_TEST==="1")return;
 const sheet=await sheetsClient.loadSheet(SHEET_NAMES.users);
 await sheetsClient.updateCells(SHEET_NAMES.users,planDeleteCells(sheet,actorId,targetId));
 const readback=await sheetsClient.loadSheet(SHEET_NAMES.users);
 if(planDeleteCells(readback,actorId,targetId).some(c=>String(readback.all[c.row1Based-1]?.[c.col0Based]??"").trim().toLowerCase()!==c.value.toLowerCase()))
  throw new RoleEditError(409,"Видалення в таблиці не підтверджено; повторіть перевірку.");
}
