import { count, desc, eq, isNull } from 'drizzle-orm';
import { useLiveQuery } from '@/db/useLiveQuery';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useJournal } from '@/db/DataProvider';
import type { JournalDb } from '@/db/journal/client';
import { importBatch, observation } from '@/db/journal/schema';
import { localIso } from '@/features/journal/repo';
import { formatDay } from '@/features/places/formatDay';
import { Button } from '@/ui/Button';
import { Hairline } from '@/ui/Hairline';
import { Text } from '@/ui/Text';
import { space } from '@/ui/tokens';

import { undoImport } from './importFile';

/** Imports that still have sightings in the journal, newest first. */
const liveBatches = (db: JournalDb) =>
  db
    .select({
      id: importBatch.id,
      origin: importBatch.origin,
      fileName: importBatch.fileName,
      importedAt: importBatch.importedAt,
      left: count(observation.id),
    })
    .from(observation)
    .innerJoin(importBatch, eq(observation.importBatchId, importBatch.id))
    .where(isNull(observation.deletedAt))
    .groupBy(importBatch.id)
    .orderBy(desc(importBatch.importedAt));

export function ImportHistory() {
  const { t, i18n } = useTranslation();
  const journal = useJournal();
  const { data } = useLiveQuery(liveBatches(journal));
  const [asking, setAsking] = useState<string | null>(null);
  if (data.length === 0) return null;
  return (
    <View style={styles.root}>
      <Hairline />
      <Text variant="heading" accessibilityRole="header">
        {t('exchange.history')}
      </Text>
      {data.map((b) => (
        <View key={b.id} style={styles.batch}>
          <Text>{b.fileName}</Text>
          <Text variant="caption">
            {[
              t(`exchange.origin.${b.origin}`),
              formatDay(localIso(new Date(b.importedAt)), i18n.language),
              t('exchange.nameRows', { count: b.left }),
            ].join(', ')}
          </Text>
          {asking === b.id ? (
            <>
              <Text accessibilityRole="alert">{t('exchange.undoAsk', { count: b.left })}</Text>
              <Button
                label={t('exchange.undoConfirm')}
                onPress={() => {
                  setAsking(null);
                  void undoImport(journal, b.id);
                }}
                primary
              />
              <Button label={t('common.cancel')} onPress={() => setAsking(null)} />
            </>
          ) : (
            <Button label={t('exchange.undo')} onPress={() => setAsking(b.id)} />
          )}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: space.m },
  batch: { gap: space.s },
});
