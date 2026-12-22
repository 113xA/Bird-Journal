import { playEffect } from '@/features/sound/effects';
import { router } from 'expo-router';
import { zipSync } from 'fflate';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { localIso } from '@/features/journal/repo';
import { useJournal, useReference } from '@/db/DataProvider';
import { ebirdCsv, journalCsv } from '@/domain/exchange/export';
import { saveFile } from '@/features/backup/files';
import type { Lang } from '@/i18n';
import { Button } from '@/ui/Button';
import { Text } from '@/ui/Text';
import { space } from '@/ui/tokens';

import { exportRows } from './exportFile';

const encode = (s: string) => new TextEncoder().encode(s);

/** Settings: the way in to imports, and the two CSV exports. */
export function ExchangeSection() {
  const { t, i18n } = useTranslation();
  const journal = useJournal();
  const reference = useReference();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const run = (task: () => Promise<string>) => {
    setBusy(true);
    setMessage(null);
    task()
      .catch((e: unknown) => {
        playEffect('fail');
        return t('exchange.exportFailed', { message: e instanceof Error ? e.message : String(e) });
      })
      .then((m) => {
        setMessage(m);
        setBusy(false);
      });
  };
  const day = () => localIso(new Date()).slice(0, 10);

  const exportAll = () =>
    run(async () => {
      const rows = await exportRows(journal, reference, i18n.language as Lang);
      if (rows.length === 0) return t('exchange.nothingToExport');
      await saveFile(encode(journalCsv(rows)), `bird-journal-${day()}.csv`, 'text/csv');
      playEffect('done');
      return t('exchange.exported', { count: rows.length });
    });

  const exportEbird = () =>
    run(async () => {
      const out = ebirdCsv(await exportRows(journal, reference, i18n.language as Lang));
      const name = `bird-journal-ebird-${day()}`;
      const [first] = out.files;
      if (out.files.length > 1) {
        // One file to save: a phone keeps only one of several downloads.
        const parts = out.files.map((file, i) => [`${name}-${i + 1}.csv`, encode(file)] as const);
        await saveFile(zipSync(Object.fromEntries(parts)), `${name}.zip`, 'application/zip');
      } else if (first) await saveFile(encode(first), `${name}.csv`, 'text/csv');
      if (out.rows > 0) playEffect('done');
      return [
        out.rows > 0
          ? t('exchange.ebirdExported', { count: out.rows })
          : t('exchange.nothingToExport'),
        out.leftOut > 0 ? t('exchange.ebirdLeftOut', { count: out.leftOut }) : '',
      ]
        .filter(Boolean)
        .join(' ');
    });

  return (
    <View style={styles.section}>
      <Text variant="heading" accessibilityRole="header">
        {t('exchange.section')}
      </Text>
      <Text variant="secondary">{t('exchange.sectionIntro')}</Text>
      <Button label={t('exchange.open')} onPress={() => router.push('/import')} disabled={busy} />
      <Button label={t('exchange.exportCsv')} onPress={exportAll} disabled={busy} />
      <Button label={t('exchange.exportEbird')} onPress={exportEbird} disabled={busy} />
      {message && (
        <Text accessibilityLiveRegion="polite" accessibilityRole="alert">
          {message}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({ section: { gap: space.s } });
