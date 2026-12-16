import { eq } from 'drizzle-orm';
import { useLiveQuery } from 'drizzle-orm/expo-sqlite';
import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { useJournal } from '@/db/DataProvider';
import { setting } from '@/db/journal/schema';
import { packArchive, unpackArchive } from '@/domain/backup/archive';
import { LAST_EXPORT_KEY } from '@/domain/backup/reminder';
import {
  type MergePlan,
  backupFileName,
  isEmptyPlan,
  makeSnapshot,
  planMerge,
} from '@/domain/backup/snapshot';
import {
  pickArchive,
  requestPersistentStorage,
  saveArchive,
  storageCanBeEvicted,
} from '@/features/backup/files';
import { applyMerge, readTables } from '@/features/backup/repo';
import { Hairline } from '@/ui/Hairline';
import { Text } from '@/ui/Text';
import { useTheme } from '@/ui/theme';
import { space } from '@/ui/tokens';

type State =
  | { kind: 'idle' }
  | { kind: 'busy' }
  | { kind: 'review'; plan: MergePlan }
  | { kind: 'message'; text: string };

export function SettingsScreen() {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const db = useJournal();
  const [state, setState] = useState<State>({ kind: 'idle' });
  const { data: last } = useLiveQuery(
    db.select().from(setting).where(eq(setting.key, LAST_EXPORT_KEY)),
  );
  const lastExport = last[0]?.value;

  const run = (task: () => Promise<State>) => {
    setState({ kind: 'busy' });
    task().then(setState, () => setState({ kind: 'message', text: t('backup.failed') }));
  };

  const exportZip = () =>
    run(async () => {
      void requestPersistentStorage();
      const now = new Date().toISOString();
      const snapshot = makeSnapshot(await readTables(db), now);
      await saveArchive(packArchive(snapshot), backupFileName(now));
      await db
        .insert(setting)
        .values({ key: LAST_EXPORT_KEY, value: now })
        .onConflictDoUpdate({ target: setting.key, set: { value: now } });
      return { kind: 'message', text: t('backup.exported') };
    });

  const importZip = () =>
    run(async () => {
      const bytes = await pickArchive();
      if (!bytes) return { kind: 'idle' };
      const parsed = unpackArchive(bytes);
      if (!parsed.ok) return { kind: 'message', text: t(`backup.error.${parsed.error}`) };
      const plan = planMerge(await readTables(db), parsed.snapshot.tables);
      if (isEmptyPlan(plan)) return { kind: 'message', text: t('backup.nothingNew') };
      return { kind: 'review', plan };
    });

  const confirm = (plan: MergePlan) =>
    run(async () => {
      applyMerge(db, plan);
      return { kind: 'message', text: t('backup.imported', plan.sightings) };
    });

  const busy = state.kind === 'busy';
  const button = (label: string, onPress: () => void, primary = false) => (
    <Pressable
      onPress={onPress}
      disabled={busy}
      accessibilityRole="button"
      accessibilityState={{ disabled: busy }}
      style={[
        styles.btn,
        primary
          ? { backgroundColor: theme.action }
          : { borderColor: theme.action, borderWidth: StyleSheet.hairlineWidth * 2 },
        busy && styles.disabled,
      ]}
    >
      <Text tone={primary ? 'onAction' : 'action'} weight="bold">
        {label}
      </Text>
    </Pressable>
  );

  return (
    <ScrollView contentContainerStyle={styles.root}>
      <View style={styles.section}>
        <Text variant="speciesName" accessibilityRole="header">
          {t('backup.title')}
        </Text>
        <Text variant="secondary">{t('backup.intro')}</Text>
        {storageCanBeEvicted && <Text variant="secondary">{t('backup.webWarning')}</Text>}
        <Text variant="caption">
          {lastExport
            ? t('backup.lastExport', {
                date: new Date(lastExport).toLocaleDateString(i18n.language, {
                  dateStyle: 'long',
                }),
              })
            : t('backup.neverExported')}
        </Text>
        {state.kind === 'review' ? (
          <View style={styles.section} accessibilityLiveRegion="polite">
            <Text>{t('backup.review', state.plan.sightings)}</Text>
            {button(t('backup.confirmImport'), () => confirm(state.plan), true)}
            {button(t('common.cancel'), () => setState({ kind: 'idle' }))}
          </View>
        ) : (
          <>
            {button(t('backup.export'), exportZip, true)}
            {button(t('backup.import'), importZip)}
          </>
        )}
        {state.kind === 'message' && (
          <Text accessibilityLiveRegion="polite" accessibilityRole="alert">
            {state.text}
          </Text>
        )}
      </View>
      <Hairline />
      <Pressable
        onPress={() => router.push('/sources')}
        accessibilityRole="link"
        style={styles.row}
      >
        <Text weight="medium" tone="action">
          {t('common.sources')}
        </Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { padding: space.m, gap: space.m },
  section: { gap: space.s },
  btn: {
    minHeight: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: space.m,
  },
  disabled: { opacity: 0.5 },
  row: { minHeight: 48, justifyContent: 'center' },
});
