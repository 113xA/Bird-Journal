import { importDatabaseFromAssetAsync, openDatabaseAsync, type SQLiteDatabase } from 'expo-sqlite';

import { referenceDbName } from './version';

/** Native: the full reference DB ships as an app asset and is copied once per data version. */
export async function openReferenceDb(): Promise<SQLiteDatabase> {
  await importDatabaseFromAssetAsync(referenceDbName, {
    assetId: require('../../../assets/data/reference.db') as number,
  });
  return openDatabaseAsync(referenceDbName, { useNewConnection: true });
}
