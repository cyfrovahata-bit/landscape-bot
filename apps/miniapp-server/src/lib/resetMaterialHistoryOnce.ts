import {sheetsClient,withLock} from "@landscape/core";
import {sql} from "drizzle-orm";

// One authorized production-only reset. Persistent archive tables make the
// action recoverable and the marker prevents any future startup from repeating it.
const project="e33435ad-9469-4f82-ac76-4bfee88262a6";
const sheets=["ЗАЯВКИ_МАТЕРІАЛИ","МАТЕРІАЛИ_РУХ"] as const;
const marker="material_history_reset_20261216";
export async function resetMaterialHistoryOnce(){
 if(process.env.GREENHAND_TEST==="1"||process.env.RAILWAY_PROJECT_ID!==project||process.env.RAILWAY_ENVIRONMENT_NAME!=="production")return;
 await withLock("material-stock-import",async tx=>{
  await tx.execute(sql`select pg_advisory_xact_lock(hashtext('material-request-export'))`);
  await tx.execute(sql`CREATE TABLE IF NOT EXISTS material_history_reset_20261216 (id text PRIMARY KEY, created_at timestamptz NOT NULL DEFAULT now(), requests_count integer NOT NULL, moves_count integer NOT NULL, sheet_snapshots jsonb NOT NULL, sheets_done boolean NOT NULL DEFAULT false)`);
  const existing=await tx.execute(sql`SELECT id FROM material_history_reset_20261216 WHERE id=${marker}`);
  if(existing.length)return;
  const snapshots:Record<string,unknown[][]>={};
  for(const sheet of sheets)snapshots[sheet]=await sheetsClient.sheetExists(sheet)?(await sheetsClient.loadSheet(sheet)).all:[];
  await tx.execute(sql`LOCK TABLE material_requests,material_moves IN ACCESS EXCLUSIVE MODE`);
  await tx.execute(sql`CREATE TABLE material_requests_archive_20261216 AS SELECT * FROM material_requests`);
  await tx.execute(sql`CREATE TABLE material_moves_archive_20261216 AS SELECT * FROM material_moves`);
  const [before]=await tx.execute(sql`SELECT (SELECT count(*)::int FROM material_requests_archive_20261216) AS requests, (SELECT count(*)::int FROM material_moves_archive_20261216) AS moves, (SELECT md5(coalesce(string_agg(row_to_json(s)::text, '' ORDER BY warehouse,material_id),'')) FROM material_stock s) AS stock_digest`);
  await tx.execute(sql`DELETE FROM material_requests`);
  await tx.execute(sql`DELETE FROM material_moves`);
  const [after]=await tx.execute(sql`SELECT (SELECT count(*)::int FROM material_requests) AS requests, (SELECT count(*)::int FROM material_moves) AS moves, (SELECT md5(coalesce(string_agg(row_to_json(s)::text, '' ORDER BY warehouse,material_id),'')) FROM material_stock s) AS stock_digest`);
  if(Number(after.requests)!==0||Number(after.moves)!==0||before.stock_digest!==after.stock_digest)throw Error("Material reset verification failed");
  await tx.execute(sql`INSERT INTO material_history_reset_20261216 (id,requests_count,moves_count,sheet_snapshots) VALUES (${marker},${Number(before.requests)},${Number(before.moves)},${JSON.stringify(snapshots)}::jsonb)`);
  console.log("[material-reset] archived and cleared DB requests="+before.requests+" moves="+before.moves+"; stock unchanged");
 });
 // Only delete rows present in the committed sheet backup. If a retry is
 // needed, newly created records are not in the snapshot and remain untouched.
 await withLock("material-request-export",async tx=>{
  const [row]=await tx.execute(sql`SELECT sheet_snapshots,sheets_done,requests_count,moves_count FROM material_history_reset_20261216 WHERE id=${marker}`);
  if(!row||row.sheets_done)return;
  const snapshots=row.sheet_snapshots as Record<string,unknown[][]>;
  for(const sheet of sheets){
   const saved=snapshots[sheet]??[];
   const keys=new Set(saved.slice(1).filter(r=>r.some(v=>String(v??"").trim())).map(r=>JSON.stringify(r)));
   if(!keys.size||!await sheetsClient.sheetExists(sheet))continue;
   const removed=await sheetsClient.deleteRowsWhere(sheet,r=>keys.has(JSON.stringify(r)));
   const left=(await sheetsClient.loadSheet(sheet)).all.slice(1).filter(r=>keys.has(JSON.stringify(r))).length;
   if(left)throw Error("Material reset sheet verification failed: "+sheet);
   console.log("[material-reset] sheet "+sheet+" removed="+removed);
  }
  await tx.execute(sql`UPDATE material_history_reset_20261216 SET sheets_done=true WHERE id=${marker}`);
  console.log("[material-reset] complete requests="+row.requests_count+" moves="+row.moves_count+"; backup retained");
 });
}
