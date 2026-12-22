import type { SQLiteDatabase } from 'expo-sqlite';
import { createContext, type ReactNode, useContext, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { type JournalDb, openJournal } from '@/db/journal/client';
import { openReferenceDb } from '@/db/reference/open';
import { retryWhileLocked } from '@/db/retryLocked';
import { Text } from '@/ui/Text';
import { useTheme } from '@/ui/theme';
import { space } from '@/ui/tokens';
import { liftCurtain } from '@/web/curtain';
import { ensureIsolated } from '@/web/isolation';

const ReferenceContext = createContext<SQLiteDatabase | null>(null);
const JournalContext = createContext<JournalDb | null>(null);

/** The user's own observations (Drizzle). */
export function useJournal(): JournalDb {
  const db = useContext(JournalContext);
  if (!db) throw new Error('useJournal outside DataProvider');
  return db;
}

/** The read-only reference DB (species, regions, checklists). */
export function useReference(): SQLiteDatabase {
  const db = useContext(ReferenceContext);
  if (!db) throw new Error('useReference outside DataProvider');
  return db;
}

/** Opens the reference DB and migrates the journal before rendering the app. */
export function DataProvider({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const [dbs, setDbs] = useState<{ ref: SQLiteDatabase; journal: JournalDb } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let live = true;
    ensureIsolated()
      // One at a time: the web SQLite worker fails ("null function") on concurrent first opens.
      .then(
        async () =>
          [await retryWhileLocked(openReferenceDb), await retryWhileLocked(openJournal)] as const,
      )
      .then(
        ([ref, journal]) => live && setDbs({ ref, journal }),
        (e: unknown) => {
          if (!live) return;
          setError(e instanceof Error ? e.message : String(e));
          liftCurtain();
        },
      );
    return () => {
      live = false;
    };
  }, [attempt]);
  const retry = () => {
    setError(null);
    setAttempt((a) => a + 1);
  };

  if (error) {
    return (
      <View style={styles.center}>
        <Text>{error}</Text>
        <Pressable onPress={retry} accessibilityRole="button" style={styles.retry}>
          <Text tone="action">{t('common.retry')}</Text>
        </Pressable>
      </View>
    );
  }
  if (!dbs) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={theme.action} />
        <Text variant="secondary">{t('common.loading')}</Text>
      </View>
    );
  }
  return (
    <ReferenceContext.Provider value={dbs.ref}>
      <JournalContext.Provider value={dbs.journal}>{children}</JournalContext.Provider>
    </ReferenceContext.Provider>
  );
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.m,
    padding: space.l,
  },
  retry: { minHeight: 48, justifyContent: 'center', paddingHorizontal: space.m },
});
