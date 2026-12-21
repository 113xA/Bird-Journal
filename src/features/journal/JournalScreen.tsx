import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { isDated } from '@/domain/lifelist/lifelist';
import type { Lang } from '@/i18n';
import { displayNames } from '@/features/species/names';
import { formatDay } from '@/features/places/formatDay';
import { Thumb } from '@/features/species/Thumb';
import { useBackupDue } from '@/features/backup/useBackupDue';
import { Hairline } from '@/ui/Hairline';
import { Ring } from '@/ui/Ring';
import { Text } from '@/ui/Text';
import { useTheme } from '@/ui/theme';
import { space } from '@/ui/tokens';

import { useLifeList } from './useLifeList';

export function JournalScreen() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language as Lang;
  const theme = useTheme();
  const [year, setYear] = useState<number | null>(null);
  const { list, taxa, observations, observationById } = useLifeList(year);
  const backupDue = useBackupDue(observations);

  const years = useMemo(
    () =>
      [...new Set(observations.filter(isDated).map((o) => Number(o.observedAt.slice(0, 4))))].sort(
        (a, b) => b - a,
      ),
    [observations],
  );
  const rows = useMemo(() => [...list].reverse(), [list]); // newest species first
  const dateFmt = new Intl.DateTimeFormat(lang, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });

  const cycleYear = () => {
    const opts: (number | null)[] = [null, ...years];
    setYear(opts[(opts.indexOf(year) + 1) % opts.length] ?? null);
  };

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <View style={styles.header}>
        <View style={styles.subHeader}>
          <Text variant="title" accessibilityRole="header">
            {t('journal.title')}
          </Text>
          <Pressable
            onPress={() => router.push('/settings')}
            accessibilityRole="button"
            accessibilityLabel={t('settings.open')}
            style={styles.iconBtn}
          >
            <MaterialIcons name="settings" size={24} color={theme.secondary} />
          </Pressable>
        </View>
        {backupDue && (
          <Pressable
            onPress={() => router.push('/settings')}
            accessibilityRole="button"
            style={styles.reminder}
          >
            <Text tone="action" weight="medium">
              {t('backup.due')}
            </Text>
          </Pressable>
        )}
        <View style={styles.subHeader}>
          <Text variant="secondary">{t('journal.speciesCount', { count: list.length })}</Text>
          {years.length > 0 && (
            <Pressable onPress={cycleYear} accessibilityRole="button" style={styles.yearBtn}>
              <Text tone="action">{year ?? t('journal.allYears')}</Text>
            </Pressable>
          )}
        </View>
      </View>
      <Hairline />
      <FlatList
        data={rows}
        keyExtractor={(e) => e.speciesId}
        ItemSeparatorComponent={Hairline}
        ListEmptyComponent={
          <View style={styles.empty}>
            <Text variant="title">{t('journal.emptyTitle')}</Text>
            <Text variant="secondary">{t('journal.emptyBody')}</Text>
          </View>
        }
        renderItem={({ item }) => {
          const taxon = taxa.get(item.speciesId);
          const names = taxon ? displayNames(taxon, lang) : null;
          const obs = observationById.get(item.first.id);
          return (
            <Pressable
              onPress={() => router.push(`/species/${item.speciesId}`)}
              accessibilityRole="button"
              style={styles.row}
            >
              <Thumb taxonId={item.speciesId} />
              <View style={styles.rowText}>
                <Text weight="medium">{names?.primary ?? item.speciesId}</Text>
                <Text variant="latin" tone="secondary">
                  {names?.latin}
                </Text>
                {obs && (
                  <Text variant="caption">
                    {isDated(obs)
                      ? dateFmt.format(new Date(`${obs.observedAt.slice(0, 10)}T12:00:00`))
                      : formatDay(obs.observedAt, lang)}
                  </Text>
                )}
              </View>
              <Ring label={t('journal.ring', { n: item.ring })} />
            </Pressable>
          );
        }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: {
    paddingHorizontal: space.m,
    paddingTop: space.m,
    paddingBottom: space.s,
    gap: space.xs,
  },
  subHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  reminder: { minHeight: 48, justifyContent: 'center' },
  iconBtn: { minWidth: 48, minHeight: 48, alignItems: 'flex-end', justifyContent: 'center' },
  yearBtn: { minHeight: 48, justifyContent: 'center', paddingLeft: space.m },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.m,
    padding: space.m,
    minHeight: 72,
  },
  rowText: { flex: 1, gap: 2 },
  empty: { padding: space.l, gap: space.s },
});
