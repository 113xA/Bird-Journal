import { eq } from 'drizzle-orm';
import { useLiveQuery } from 'drizzle-orm/expo-sqlite';
import { router, useLocalSearchParams } from 'expo-router';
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
import { DriveError, downloadBackup, findBackup, uploadBackup } from '@/features/backup/drive';
import {
  driveConfigured,
  driveToken,
  signInToDrive,
  signOutOfDrive,
} from '@/features/backup/googleAuth';
import { applyMerge, readTables } from '@/features/backup/repo';
import { OfflineMapsSection } from '@/features/map/offline/OfflineMapsSection';
import { Hairline } from '@/ui/Hairline';
import { Text } from '@/ui/Text';
import { useTheme } from '@/ui/theme';
import { space } from '@/ui/tokens';
import { useAsync } from '@/ui/useAsync';

type State =
  | { kind: 'idle' }
  | { kind: 'busy' }
  | { kind: 'review'; plan: MergePlan }
  | { kind: 'message'; text: string };

export function SettingsScreen() {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const db = useJournal();
  const { drive } = useLocalSearchParams<{ drive?: string }>();
  const [state, setState] = useState<State>(() =>
    drive === 'failed'
      ? { kind: 'message', text: t('backup.drive.signInFailed') }
      : { kind: 'idle' },
  );
  const [tokenRev, setTokenRev] = useState(0);
  const token = useAsync(() => driveToken(), [tokenRev]);
  const connected = token.status === 'ready' && token.value !== null;
  const { data: last } = useLiveQuery(
    db.select().from(setting).where(eq(setting.key, LAST_EXPORT_KEY)),
  );
  const lastExport = last[0]?.value;

  const run = (task: () => Promise<State>) => {
    setState({ kind: 'busy' });
    task().then(setState, (e: unknown) => {
      if (e instanceof DriveError && e.status === 401) {
        signOutOfDrive();
        setTokenRev((n) => n + 1);
        setState({ kind: 'message', text: t('backup.drive.reconnect') });
      } else {
        setState({ kind: 'message', text: t('backup.failed') });
      }
    });
  };

  const recordBackup = (now: string) =>
    db
      .insert(setting)
      .values({ key: LAST_EXPORT_KEY, value: now })
      .onConflictDoUpdate({ target: setting.key, set: { value: now } });

  /** Validates a backup and returns the merge to confirm, or a message. */
  const review = async (bytes: Uint8Array): Promise<State> => {
    const parsed = unpackArchive(bytes);
    if (!parsed.ok) return { kind: 'message', text: t(`backup.error.${parsed.error}`) };
    const plan = planMerge(await readTables(db), parsed.snapshot.tables);
    if (isEmptyPlan(plan)) return { kind: 'message', text: t('backup.nothingNew') };
    return { kind: 'review', plan };
  };

  const exportZip = () =>
    run(async () => {
      void requestPersistentStorage();
      const now = new Date().toISOString();
      const snapshot = makeSnapshot(await readTables(db), now);
      await saveArchive(packArchive(snapshot), backupFileName(now));
      await recordBackup(now);
      return { kind: 'message', text: t('backup.exported') };
    });

  const backupToDrive = () =>
    run(async () => {
      const tk = await driveToken();
      if (!tk) throw new DriveError(401, 'no token');
      void requestPersistentStorage();
      const now = new Date().toISOString();
      const bytes = packArchive(makeSnapshot(await readTables(db), now));
      const existing = await findBackup(tk);
      await uploadBackup(tk, bytes, existing?.id ?? null);
      await recordBackup(now);
      return { kind: 'message', text: t('backup.drive.done') };
    });

  const restoreFromDrive = () =>
    run(async () => {
      const tk = await driveToken();
      if (!tk) throw new DriveError(401, 'no token');
      const file = await findBackup(tk);
      if (!file) return { kind: 'message', text: t('backup.drive.none') };
      return review(await downloadBackup(tk, file.id));
    });

  const importZip = () =>
    run(async () => {
      const bytes = await pickArchive();
      if (!bytes) return { kind: 'idle' };
      return review(bytes);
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
        {driveConfigured && state.kind !== 'review' && (
          <View style={styles.section}>
            <Text weight="bold">{t('backup.drive.title')}</Text>
            <Text variant="secondary">{t('backup.drive.intro')}</Text>
            {connected ? (
              <>
                {button(t('backup.drive.backup'), backupToDrive)}
                {button(t('backup.drive.restore'), restoreFromDrive)}
              </>
            ) : (
              button(t('backup.drive.connect'), () => void signInToDrive())
            )}
          </View>
        )}
        {state.kind === 'message' && (
          <Text accessibilityLiveRegion="polite" accessibilityRole="alert">
            {state.text}
          </Text>
        )}
      </View>
      <OfflineMapsSection />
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
