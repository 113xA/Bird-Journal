import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, Pressable, SectionList, StyleSheet, View } from 'react-native';

import { isDated } from '@/domain/lifelist/lifelist';
import type { Lang } from '@/i18n';
import { useBackupDue } from '@/features/backup/useBackupDue';
import { formatDay } from '@/features/places/formatDay';
import { displayNames } from '@/features/species/names';
import { SpeciesRow } from '@/features/species/SpeciesRow';
import { BigNumber } from '@/ui/BigNumber';
import { Button } from '@/ui/Button';
import { Chip } from '@/ui/Chip';
import { GUTTER, Page } from '@/ui/Page';
import { Ring } from '@/ui/Ring';
import { Text } from '@/ui/Text';
import { minTouchTarget, space } from '@/ui/tokens';

import { useLifeList } from './useLifeList';

/** Every species by the day it was first seen, newest first, month by month. */
export function JournalScreen() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language as Lang;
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
  const months = useMemo(() => {
    const names = t('months', { returnObjects: true }) as string[];
    const out = new Map<string, { title: string; data: typeof list }>();
    for (const e of [...list].reverse()) {
      const obs = observationById.get(e.first.id);
      const key = obs && isDated(obs) ? obs.observedAt.slice(0, 7) : '';
      const title = key
        ? `${names[Number(key.slice(5)) - 1]} ${key.slice(0, 4)}`
        : formatDay('', lang);
      const month = out.get(key) ?? { title, data: [] };
      month.data.push(e);
      out.set(key, month);
    }
    return [...out.values()];
  }, [list, observationById, t, lang]);
  const weekday = useMemo(() => new Intl.DateTimeFormat(lang, { weekday: 'short' }), [lang]);

  const aside = (
    <>
      <View accessible accessibilityLabel={t('journal.speciesCount', { count: list.length })}>
        <BigNumber value={list.length} />
        <Text variant="secondary">{t('stats.unit.species', { count: list.length })}</Text>
      </View>
      {years.length > 0 && (
        <View style={styles.years}>
          <Chip
            label={t('journal.allYears')}
            selected={year == null}
            onPress={() => setYear(null)}
          />
          {years.map((y) => (
            <Chip key={y} label={String(y)} selected={year === y} onPress={() => setYear(y)} />
          ))}
        </View>
      )}
      {/* On the web the way to the settings is always there. */}
      {Platform.OS !== 'web' && (
        <View style={styles.settings}>
          <Button label={t('settings.title')} onPress={() => router.push('/settings')} />
        </View>
      )}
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
    </>
  );

  return (
    <Page title={t('journal.title')} kind="list" aside={aside}>
      <SectionList
        sections={months}
        keyExtractor={(e) => e.speciesId}
        stickySectionHeadersEnabled={false}
        contentContainerStyle={styles.list}
        ListEmptyComponent={
          <View style={styles.empty}>
            <Text variant="title">{t('journal.emptyTitle')}</Text>
            <Text variant="secondary">{t('journal.emptyBody')}</Text>
          </View>
        }
        renderSectionHeader={({ section }) => (
          <Text variant="title" accessibilityRole="header" style={styles.month}>
            {section.title}
          </Text>
        )}
        renderItem={({ item }) => {
          const taxon = taxa.get(item.speciesId);
          const names = taxon ? displayNames(taxon, lang) : null;
          const obs = observationById.get(item.first.id);
          const day = obs && isDated(obs) ? obs.observedAt.slice(0, 10) : null;
          return (
            <SpeciesRow
              speciesId={item.speciesId}
              name={names?.primary ?? item.speciesId}
              latin={names?.latin}
              start={
                <View style={styles.day}>
                  {day && (
                    <>
                      <Text variant="title" style={styles.num}>
                        {Number(day.slice(8))}
                      </Text>
                      <Text variant="caption">{weekday.format(new Date(`${day}T12:00:00`))}</Text>
                    </>
                  )}
                </View>
              }
              end={<Ring label={t('journal.ring', { n: item.ring })} />}
            />
          );
        }}
      />
    </Page>
  );
}

const styles = StyleSheet.create({
  years: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: space.l },
  settings: { alignSelf: 'flex-start' },
  reminder: { minHeight: minTouchTarget, justifyContent: 'center', marginTop: space.s },
  list: { paddingHorizontal: GUTTER, paddingTop: space.s, paddingBottom: space.xl },
  month: { paddingTop: space.l, paddingBottom: space.s },
  day: { width: 48, alignItems: 'center' },
  num: { fontVariant: ['tabular-nums'] },
  empty: { paddingVertical: space.xl, gap: space.s },
});
