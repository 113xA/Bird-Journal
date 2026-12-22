import { type SQL, sql } from 'drizzle-orm';
import type { SQLiteColumn } from 'drizzle-orm/sqlite-core';

/**
 * When a row was edited, for `updatedAt`: now, but always after the edit it replaces. The newest edit
 * wins when two devices meet, and one whose clock is behind would otherwise lose every change it
 * makes to what another device saved.
 */
export const editedAt = (column: SQLiteColumn, now = new Date().toISOString()): SQL<string> =>
  sql<string>`max(${now}, coalesce(strftime('%Y-%m-%dT%H:%M:%fZ', ${column}, '+0.001 seconds'), ''))`;
