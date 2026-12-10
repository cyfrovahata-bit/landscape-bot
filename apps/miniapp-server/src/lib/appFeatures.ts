import { db, schema } from '@landscape/core';
import { eq } from 'drizzle-orm';
export async function isBackdatedEntryEnabled(executor: Pick<typeof db, 'select'> = db) {
  const [row] = await executor.select().from(schema.appFeatures)
    .where(eq(schema.appFeatures.key, 'backdatedEntry')).limit(1);
  return row?.enabled === true;
}

// Default-on rollout, reversible without restarting the service.
export async function isNewDesignEnabled(executor: Pick<typeof db, 'select'> = db) {
  const [row] = await executor.select().from(schema.appFeatures)
    .where(eq(schema.appFeatures.key, 'newDesign')).limit(1);
  return row?.enabled !== false;
}
