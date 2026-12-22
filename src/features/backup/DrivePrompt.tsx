import { eq } from 'drizzle-orm';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Modal, StyleSheet, View } from 'react-native';

import { useJournal } from '@/db/DataProvider';
import { setting } from '@/db/journal/schema';
import { Button } from '@/ui/Button';
import { Text } from '@/ui/Text';
import { useTheme } from '@/ui/theme';
import { space, themes } from '@/ui/tokens';

import { saveNow } from './autoSave';
import { driveConfigured, driveLinked, signInToDrive } from './googleAuth';
import { DEVICE_KEYS } from './repo';

/** Offers to connect Google Drive the first time the app opens. Settings has the same button. */
export function DrivePrompt() {
  const { t } = useTranslation();
  const theme = useTheme();
  const db = useJournal();
  const [open, setOpen] = useState(false);
  const [state, setState] = useState<'idle' | 'busy' | 'failed'>('idle');

  useEffect(() => {
    if (!driveConfigured || driveLinked()) return;
    db.select()
      .from(setting)
      .where(eq(setting.key, DEVICE_KEYS.asked))
      .then(
        (rows) => setOpen(rows.length === 0),
        (e: unknown) => console.warn('Reading whether Drive was offered failed', e),
      );
  }, [db]);

  const remember = async () => {
    await db
      .insert(setting)
      .values({ key: DEVICE_KEYS.asked, value: '1' })
      .onConflictDoNothing()
      .catch((e: unknown) => console.warn('Noting that Drive was offered failed', e));
  };
  const later = () => {
    setOpen(false);
    void remember();
  };
  const connect = async () => {
    setState('busy');
    try {
      await remember(); // first: on the web, signing in leaves the page
      if (await signInToDrive()) {
        setOpen(false);
        void saveNow(db);
      }
      setState('idle');
    } catch (e) {
      console.warn('Google sign-in failed', e);
      setState('failed');
    }
  };

  if (!open) return null;
  return (
    <Modal visible transparent animationType="fade" onRequestClose={later}>
      <View style={styles.scrim}>
        <View
          style={[styles.card, { backgroundColor: themes[theme.dark ? 'dark' : 'light'].surface }]}
        >
          <Text variant="heading" accessibilityRole="header">
            {t('backup.drive.askTitle')}
          </Text>
          <Text>{t('backup.drive.ask')}</Text>
          {state === 'failed' && (
            <Text accessibilityRole="alert">{t('backup.drive.signInFailed')}</Text>
          )}
          <Button
            label={t('backup.drive.connect')}
            onPress={() => void connect()}
            disabled={state === 'busy'}
            primary
          />
          <Button label={t('backup.drive.later')} onPress={later} disabled={state === 'busy'} />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  scrim: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: space.m,
    backgroundColor: 'rgba(0,0,0,0.35)',
  },
  card: { width: '100%', maxWidth: 420, borderRadius: 24, padding: space.l, gap: space.m },
});
