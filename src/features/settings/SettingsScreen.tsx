import { playEffect } from '@/features/sound/effects';
import { eq } from 'drizzle-orm';
import Constants from 'expo-constants';
import { useLiveQuery } from '@/db/useLiveQuery';
import { router, useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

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
import { saveNow, useDriveArrivals, useDriveStatus } from '@/features/backup/autoSave';
import {
  driveConfigured,
  driveLinked,
  signInToDrive,
  unlinkDrive,
} from '@/features/backup/googleAuth';
import { applyMerge, DEVICE_KEYS, readTables } from '@/features/backup/repo';
import { countTap, getDevMode } from '@/features/dev/devMode';
import { useSetDevMode } from '@/features/dev/persist';
import { ExchangeSection } from '@/features/exchange/ExchangeSection';
import { OfflineMapsSection } from '@/features/map/offline/OfflineMapsSection';
import { useSound } from '@/features/sound/useSound';
import { Button } from '@/ui/Button';
import { Hairline } from '@/ui/Hairline';
import { Page } from '@/ui/Page';
import { Text } from '@/ui/Text';
import { useTheme } from '@/ui/theme';
import { space } from '@/ui/tokens';
import { Pressable, Switch } from '@/ui/touch';

type State =
  | { kind: 'idle' }
  | { kind: 'busy' }
  | { kind: 'review'; plan: MergePlan }
  | { kind: 'message'; text: string };

export function SettingsScreen() {
  const { t, i18n } = useTranslation();
  const db = useJournal();
  const { drive } = useLocalSearchParams<{ drive?: string }>();
  const [state, setState] = useState<State>(() =>
    drive === 'failed'
      ? { kind: 'message', text: t('backup.drive.signInFailed') }
      : { kind: 'idle' },
  );
  const [linked, setLinked] = useState(driveLinked);
  const saving = useDriveStatus();
  const arrived = useDriveArrivals();
  const { data: seen } = useLiveQuery(
    db.select().from(setting).where(eq(setting.key, DEVICE_KEYS.seen)),
  );
  const savedAt = seen[0]?.value;
  const { data: last } = useLiveQuery(
    db.select().from(setting).where(eq(setting.key, LAST_EXPORT_KEY)),
  );
  const lastExport = last[0]?.value;
  const theme = useTheme();
  const [sound, setSound] = useSound();
  const setDevMode = useSetDevMode();
  const taps = useRef<number[]>([]);
  /** Ten quick taps on the version switch developer mode on, or off. */
  const tapVersion = () => {
    const next = countTap(taps.current, Date.now());
    taps.current = next.taps;
    if (next.toggle) setDevMode(!getDevMode().on);
  };

  const run = (task: () => Promise<State>) => {
    setState({ kind: 'busy' });
    task().then(setState, () => {
      playEffect('fail');
      setState({ kind: 'message', text: t('backup.failed') });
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
    if (!parsed.ok) {
      playEffect('fail');
      return { kind: 'message', text: t(`backup.error.${parsed.error}`) };
    }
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
      playEffect('done');
      return { kind: 'message', text: t('backup.exported') };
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
      playEffect('done');
      return { kind: 'message', text: t('backup.imported', plan.sightings) };
    });

  const connect = () =>
    run(async () => {
      try {
        if (await signInToDrive()) {
          setLinked(true);
          playEffect('done');
          void saveNow(db);
        }
        return { kind: 'idle' };
      } catch {
        playEffect('fail');
        return { kind: 'message', text: t('backup.drive.signInFailed') };
      }
    });

  const busy = state.kind === 'busy';
  const button = (label: string, onPress: () => void, primary = false) => (
    <Button label={label} onPress={onPress} primary={primary} disabled={busy} />
  );

  return (
    <Page title={t('settings.title')}>
      <View style={styles.root}>
        <View style={styles.section}>
          <Text variant="heading" accessibilityRole="header">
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
              {linked && (
                <Text variant="caption" accessibilityLiveRegion="polite">
                  {saving !== 'idle' && saving !== 'saved'
                    ? t(`backup.drive.${saving}`)
                    : savedAt
                      ? t('backup.drive.savedAt', {
                          date: new Date(savedAt).toLocaleString(i18n.language, {
                            dateStyle: 'long',
                            timeStyle: 'short',
                          }),
                        })
                      : t('backup.drive.waiting')}
                  {arrived > 0 && ` ${t('backup.drive.arrived', { count: arrived })}`}
                </Text>
              )}
              {linked && saving !== 'signedOut' ? (
                <Button
                  label={t('backup.drive.now')}
                  onPress={() => void saveNow(db)}
                  disabled={saving === 'saving' || saving === 'looking'}
                />
              ) : (
                button(t('backup.drive.connect'), connect)
              )}
              {linked &&
                button(t('backup.drive.stop'), () => {
                  unlinkDrive();
                  setLinked(false);
                })}
            </View>
          )}
          {state.kind === 'message' && (
            <Text accessibilityLiveRegion="polite" accessibilityRole="alert">
              {state.text}
            </Text>
          )}
        </View>
        <ExchangeSection />
        <OfflineMapsSection />
        <Hairline />
        <View style={styles.sound}>
          <View style={styles.words}>
            <Text weight="medium">{t('settings.sound')}</Text>
            <Text variant="secondary">{t('settings.soundIntro')}</Text>
          </View>
          <Switch
            accessibilityLabel={t('settings.sound')}
            value={sound}
            onValueChange={setSound}
            trackColor={{ true: theme.action, false: theme.hairline }}
          />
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
        <Pressable onPress={tapVersion} style={styles.row}>
          <Text variant="caption">
            {t('dev.version', { version: Constants.expoConfig?.version ?? '' })}
          </Text>
        </Pressable>
      </View>
    </Page>
  );
}

const styles = StyleSheet.create({
  root: { gap: space.m },
  section: { gap: space.s },
  row: { minHeight: 48, justifyContent: 'center' },
  sound: { flexDirection: 'row', alignItems: 'center', gap: space.m },
  words: { flex: 1 },
});
