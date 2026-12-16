import { router, Stack } from 'expo-router';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, Pressable, StyleSheet, Switch, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useReference } from '@/db/DataProvider';
import {
  checklist,
  checklistSeenCounts,
  checklistSizes,
  childRegions,
  getRegion,
  wpCountryIds,
} from '@/db/reference/queries';
import type { Region } from '@/db/reference/types';
import { progress, seenPairs, speciesSeenByRegion, speciesSeenIn } from '@/domain/catalog/progress';
import type { Lang } from '@/i18n';
import { displayNames } from '@/features/species/names';
import { useTaxa } from '@/features/species/useTaxa';
import { Hairline } from '@/ui/Hairline';
import { Text } from '@/ui/Text';
import { useTheme } from '@/ui/theme';
import { minTouchTarget, space } from '@/ui/tokens';
import { useAsync } from '@/ui/useAsync';

import { usePlacedSightings } from './usePlacedSightings';

/** One place: progress against its checklist, seen / not yet seen, and its sub-regions. */
export function RegionScreen({ regionId }: { regionId: string | null }) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language as Lang;
  const theme = useTheme();
  const db = useReference();
  const [year, setYear] = useState<number | null>(null);
  const [vagrants, setVagrants] = useState(false);
  const [tab, setTab] = useState<'seen' | 'missing'>('seen');
  const { sightings, lookup, observations } = usePlacedSightings();

  const data = useAsync(async () => {
    const [region, children, list, wp] = await Promise.all([
      regionId ? getRegion(db, regionId) : Promise.resolve(null),
      childRegions(db, regionId),
      regionId ? checklist(db, regionId) : Promise.resolve([]),
      wpCountryIds(db),
    ]);
    return { region, children, list, wp };
  }, [db, regionId]);
  const ready = data.status === 'ready' ? data.value : null;
  const sizes = useAsync(
    () => checklistSizes(db, ready?.children.map((c) => c.id) ?? [], vagrants),
    [db, ready, vagrants],
  );

  const wp = useMemo(() => ready?.wp ?? new Set<string>(), [ready]);
  const childSeen = useMemo(
    () => speciesSeenByRegion(sightings, ready?.children.map((c) => c.id) ?? [], year, lookup, wp),
    [sightings, ready, year, lookup, wp],
  );
  // Sub-region numerator: species seen there that are on its checklist, same vagrant filter.
  const onListSeen = useAsync(
    () => checklistSeenCounts(db, seenPairs(childSeen), vagrants),
    [db, childSeen, vagrants],
  );
  const seen = useMemo(
    () => speciesSeenIn(sightings, regionId, year, lookup, wp),
    [sightings, regionId, year, lookup, wp],
  );
  const prog = useMemo(() => progress(ready?.list ?? [], seen, vagrants), [ready, seen, vagrants]);
  const shown = tab === 'seen' ? [...prog.seen, ...prog.extra] : prog.missing;
  const taxa = useTaxa(shown);
  const years = useMemo(
    () =>
      [...new Set(observations.map((o) => Number(o.observedAt.slice(0, 4))))].sort((a, b) => b - a),
    [observations],
  );
  const name = (r: Region) => (lang === 'fr' ? r.nameFr : r.nameEn);
  // Virtual groupings (Western Palearctic) first, then alphabetical in the UI language.
  const children = useMemo(
    () =>
      [...(ready?.children ?? [])].sort(
        (a, b) =>
          Number(b.level === 'virtual') - Number(a.level === 'virtual') ||
          name(a).localeCompare(name(b), lang),
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [ready, lang],
  );
  const title = ready?.region ? name(ready.region) : t('places.world');
  const hasChecklist = prog.total > 0;

  const header = (
    <View style={styles.header}>
      {/* A region's name is already in the stack header. */}
      {!regionId && (
        <Text variant="title" accessibilityRole="header">
          {title}
        </Text>
      )}
      <View style={styles.controls}>
        <Pressable
          accessibilityRole="button"
          style={styles.btn}
          onPress={() => {
            const opts: (number | null)[] = [null, ...years];
            setYear(opts[(opts.indexOf(year) + 1) % opts.length] ?? null);
          }}
        >
          <Text tone="action">{year ?? t('places.allTime')}</Text>
        </Pressable>
        {hasChecklist && (
          <View style={styles.toggle}>
            <Text variant="secondary">{t('places.withVagrants')}</Text>
            <Switch
              accessibilityLabel={t('places.withVagrants')}
              value={vagrants}
              onValueChange={setVagrants}
              trackColor={{ true: theme.action }}
            />
          </View>
        )}
      </View>
      {hasChecklist ? (
        <>
          <Text>{t('places.regular', { seen: prog.seen.length, total: prog.total })}</Text>
          <View style={[styles.bar, { backgroundColor: theme.hairline }]}>
            <View
              style={{
                width: `${(prog.seen.length / prog.total) * 100}%`,
                backgroundColor: theme.action,
                height: '100%',
              }}
            />
          </View>
          <Text variant="caption">{t('common.derivedFromGbif')}</Text>
        </>
      ) : (
        <Text>{t('journal.speciesCount', { count: seen.size })}</Text>
      )}
      {children.length > 0 && (
        <View>
          <Text weight="medium" style={styles.subhead}>
            {t('places.subregions')}
          </Text>
          {children.map((c) => {
            const total = sizes.status === 'ready' ? sizes.value.get(c.id) : undefined;
            const onList =
              onListSeen.status === 'ready' ? (onListSeen.value.get(c.id) ?? 0) : undefined;
            const n = childSeen.get(c.id)?.size ?? 0;
            return (
              <Pressable
                key={c.id}
                accessibilityRole="button"
                onPress={() => router.push(`/region/${c.id}`)}
                style={styles.childRow}
              >
                <Text style={styles.flex}>{name(c)}</Text>
                <Text variant="secondary" style={styles.num}>
                  {total && onList !== undefined
                    ? t('places.subregionSeen', { seen: onList, total })
                    : n}
                </Text>
              </Pressable>
            );
          })}
        </View>
      )}
      {hasChecklist && (
        <View style={styles.tabs}>
          {(['seen', 'missing'] as const).map((k) => (
            <Pressable
              key={k}
              onPress={() => setTab(k)}
              accessibilityRole="tab"
              accessibilityState={{ selected: tab === k }}
              style={[styles.tab, tab === k && { borderBottomColor: theme.action }]}
            >
              <Text tone={tab === k ? 'action' : 'secondary'} weight="medium">
                {t(k === 'seen' ? 'places.seen' : 'places.notSeen')}
              </Text>
            </Pressable>
          ))}
        </View>
      )}
    </View>
  );

  return (
    <SafeAreaView style={styles.root} edges={regionId ? [] : ['top']}>
      {regionId && <Stack.Screen options={{ title }} />}
      <FlatList
        data={hasChecklist ? shown : []}
        keyExtractor={(x) => x}
        ListHeaderComponent={header}
        ItemSeparatorComponent={Hairline}
        renderItem={({ item }) => {
          const tx = taxa.get(item);
          const n = tx ? displayNames(tx, lang) : null;
          return (
            <Pressable
              accessibilityRole="button"
              onPress={() => router.push(`/species/${item}`)}
              style={styles.row}
            >
              <Text weight="medium">{n?.primary ?? item}</Text>
              <Text variant="latin" tone="secondary">
                {n?.latin}
              </Text>
            </Pressable>
          );
        }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: { padding: space.m, gap: space.s },
  controls: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
  },
  btn: { minHeight: minTouchTarget, justifyContent: 'center' },
  toggle: { flexDirection: 'row', alignItems: 'center', gap: space.s },
  bar: { height: 8, borderRadius: 4, overflow: 'hidden' },
  subhead: { marginTop: space.m, marginBottom: space.xs },
  childRow: { flexDirection: 'row', minHeight: minTouchTarget, alignItems: 'center', gap: space.m },
  flex: { flex: 1 },
  num: { fontVariant: ['tabular-nums'] },
  tabs: { flexDirection: 'row', gap: space.l, marginTop: space.m },
  tab: {
    minHeight: minTouchTarget,
    justifyContent: 'center',
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  row: {
    paddingHorizontal: space.m,
    paddingVertical: space.s,
    minHeight: 56,
    justifyContent: 'center',
  },
});
