import { useOpenSound } from '@/features/sound/useOpenSound';
import { playEffect } from '@/features/sound/effects';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Modal, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useJournal, useReference } from '@/db/DataProvider';
import { nameMapping } from '@/db/journal/schema';
import { getTaxa } from '@/db/reference/queries';
import { useLiveQuery } from '@/db/useLiveQuery';
import { SpeciesPicker } from '@/features/observe/SpeciesPicker';
import { displayNames } from '@/features/species/names';
import type { Lang } from '@/i18n';
import { Button } from '@/ui/Button';
import { Hairline } from '@/ui/Hairline';
import { Text } from '@/ui/Text';
import { useTheme } from '@/ui/theme';
import { minTouchTarget, space } from '@/ui/tokens';
import { latestValue, useAsync } from '@/ui/useAsync';

import { changeMapping } from './importFile';
import { Pressable } from '@/ui/touch';

type Mapping = typeof nameMapping.$inferSelect;

interface Props {
  /** Only the names of the file being imported; all of them when left out. */
  file?: { origin: string; names: ReadonlySet<string> };
  onChanged?: () => void;
}

/** The names the user chose a species for, to correct a wrong choice. */
export function MatchedNames({ file, onChanged }: Props) {
  const { t, i18n } = useTranslation();
  const journal = useJournal();
  const reference = useReference();
  const { data } = useLiveQuery(journal.select().from(nameMapping));
  const rows = file
    ? data.filter((m) => m.origin === file.origin && file.names.has(m.rawName))
    : data;
  const ids = [...new Set(rows.map((m) => m.taxonId))].sort();
  const taxa = latestValue(useAsync(() => getTaxa(reference, ids), [reference, ids.join()]));
  const [changing, setChanging] = useState<Mapping | null>(null);
  const [failed, setFailed] = useState(false);
  if (rows.length === 0) return null;

  const change = (taxonId: string) => {
    if (!changing) return;
    setChanging(null);
    try {
      changeMapping(journal, changing, taxonId);
      setFailed(false);
      onChanged?.();
    } catch (e) {
      console.error('Changing the species of an imported name failed', e);
      setFailed(true);
      playEffect('fail');
    }
  };
  return (
    <View style={styles.root}>
      <Hairline />
      <Text variant="heading" accessibilityRole="header">
        {t('exchange.matched')}
      </Text>
      <Text variant="secondary">{t('exchange.matchedWhy')}</Text>
      {failed && <Text accessibilityRole="alert">{t('exchange.matchedFailed')}</Text>}
      {rows.map((m) => {
        const taxon = taxa?.get(m.taxonId);
        return (
          <View key={`${m.origin} ${m.rawName}`} style={styles.root}>
            <Text>{m.rawName}</Text>
            <Text variant="secondary">
              {taxon ? displayNames(taxon, i18n.language as Lang).primary : '…'}
            </Text>
            <Button label={t('exchange.change')} onPress={() => setChanging(m)} />
          </View>
        );
      })}
      {changing && (
        <MatchPicker
          name={changing.rawName}
          initialQuery=""
          onPick={change}
          onClose={() => setChanging(null)}
        />
      )}
    </View>
  );
}

interface PickerProps {
  name: string;
  initialQuery?: string;
  onPick: (taxonId: string) => void;
  onClose: () => void;
}

/** Full-screen search for the species a name stands for. */
export function MatchPicker({ name, initialQuery, onPick, onClose }: PickerProps) {
  useOpenSound();
  const { t } = useTranslation();
  const theme = useTheme();
  return (
    <Modal visible animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={[styles.fill, { backgroundColor: theme.surface }]}>
        <View style={styles.head}>
          <Text weight="bold" style={styles.fill} accessibilityRole="header">
            {t('exchange.mapTitle', { name })}
          </Text>
          <Pressable onPress={onClose} accessibilityRole="button" style={styles.close}>
            <Text tone="action" weight="bold">
              {t('common.cancel')}
            </Text>
          </Pressable>
        </View>
        <SpeciesPicker
          regionId={null}
          initialQuery={initialQuery}
          onPick={(taxon) => onPick(taxon.id)}
        />
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { gap: space.s },
  fill: { flex: 1 },
  head: { flexDirection: 'row', alignItems: 'center', padding: space.m, gap: space.m },
  close: { minHeight: minTouchTarget, justifyContent: 'center', paddingHorizontal: space.s },
});
