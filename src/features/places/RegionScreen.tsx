import { router, Stack } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, Platform, StyleSheet, View } from 'react-native';

import { useReference } from '@/db/DataProvider';
import {
  checklist,
  checklistSeenCounts,
  checklistSizes,
  childRegions,
  getRegion,
  worldChecklist,
  wpCountryIds,
} from '@/db/reference/queries';
import type { Region } from '@/db/reference/types';
import { progress, seenPairs, speciesSeenByRegion, speciesSeenIn } from '@/domain/catalog/progress';
import { isDated } from '@/domain/lifelist/lifelist';
import type { Lang } from '@/i18n';
import type { Observation } from '@/features/journal/repo';
import { SiteRows } from '@/features/sites/SiteRows';
import { useSites } from '@/features/sites/useSites';
import { SpeciesRow } from '@/features/species/SpeciesRow';
import { displayNames } from '@/features/species/names';
import { useTaxa } from '@/features/species/useTaxa';
import { BigNumber } from '@/ui/BigNumber';
import { Chip } from '@/ui/Chip';
import { GUTTER, Page } from '@/ui/Page';
import { Segmented } from '@/ui/Segmented';
import { Text } from '@/ui/Text';
import { useTheme } from '@/ui/theme';
import { minTouchTarget, space } from '@/ui/tokens';
import { useAsync } from '@/ui/useAsync';

import { usePlacedSightings } from './usePlacedSightings';
import { Pressable, Switch } from '@/ui/touch';

/** Longer lists of sub-regions start folded (Slovenia has 192). */
const FOLD_ABOVE = 12;
const FOLDED = 8;

/** One place: progress against its checklist, seen / not yet seen, and its sub-regions. */
export function RegionScreen({ regionId }: { regionId: string | null }) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language as Lang;
  const theme = useTheme();
  const db = useReference();
  const [year, setYear] = useState<number | null>(null);
  const [unfolded, setUnfolded] = useState(false);
  const [vagrants, setVagrants] = useState(false);
  const [tab, setTab] = useState<'seen' | 'missing'>('seen');
  const { sightings, lookup, observations } = usePlacedSightings();

  // Sites sit under the most precise place only: a whole country would repeat every one of them.
  const inRegion = useCallback(
    (o: Observation) =>
      (o.admin2Id ?? o.admin1Id ?? o.countryId) === regionId &&
      (year == null || o.observedAt.startsWith(String(year))),
    [regionId, year],
  );
  const sites = useSites(inRegion);

  const data = useAsync(async () => {
    const [region, children, list, wp] = await Promise.all([
      regionId ? getRegion(db, regionId) : Promise.resolve(null),
      childRegions(db, regionId),
      regionId ? checklist(db, regionId) : worldChecklist(db),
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
  const hasChecklist = prog.total > 0;
  // Without a checklist there is nothing to miss: only the species seen here.
  const shown = !hasChecklist || tab === 'seen' ? [...prog.seen, ...prog.extra] : prog.missing;
  const taxa = useTaxa(shown);
  const years = useMemo(
    () =>
      [...new Set(observations.filter(isDated).map((o) => Number(o.observedAt.slice(0, 4))))].sort(
        (a, b) => b - a,
      ),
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
  // Folded: the visited ones, filled up with the first others.
  const visited = children.filter((c) => childSeen.get(c.id)?.size);
  const shownChildren =
    unfolded || children.length <= FOLD_ABOVE
      ? children
      : [...visited, ...children.filter((c) => !visited.includes(c))].slice(
          0,
          Math.max(FOLDED, visited.length),
        );
  const title = ready?.region ? name(ready.region) : t('places.world');

  const header = (
    <View style={styles.header}>
      <View style={styles.controls}>
        {[null, ...years].map((y) => (
          <Chip
            key={y ?? 'all'}
            label={y == null ? t('places.allTime') : String(y)}
            selected={year === y}
            onPress={() => setYear(y)}
          />
        ))}
        {hasChecklist && regionId && (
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
          <View>
            <BigNumber value={prog.seen.length} />
          </View>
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
          <Text variant="caption">
            {t(regionId ? 'common.derivedFromGbif' : 'places.worldSource')}
          </Text>
        </>
      ) : (
        <Text>{t('journal.speciesCount', { count: seen.size })}</Text>
      )}
      {children.length > 0 && (
        <View>
          <Text variant="heading" style={styles.subhead}>
            {t('places.subregions')}
          </Text>
          {shownChildren.map((c) => {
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
          {shownChildren.length < children.length && (
            <Pressable
              accessibilityRole="button"
              onPress={() => setUnfolded(true)}
              style={styles.childRow}
            >
              <Text tone="action" weight="medium">
                {t('places.allSubregions', { n: children.length })}
              </Text>
            </Pressable>
          )}
        </View>
      )}
      {regionId && sites.length > 0 && (
        <View>
          <Text variant="heading" style={styles.subhead}>
            {t('places.sites')}
          </Text>
          <SiteRows rows={sites} />
        </View>
      )}
    </View>
  );

  const tabs = hasChecklist && (
    <View style={styles.tabs}>
      <Segmented
        accessibilityLabel={title}
        value={tab}
        onChange={setTab}
        options={[
          { key: 'seen', label: t('places.seen') },
          { key: 'missing', label: t('places.notSeen') },
        ]}
      />
    </View>
  );
  // A phone has one column: everything above the list scrolls with it.
  const split = Platform.OS === 'web';

  return (
    <Page back title={title} kind="list" aside={split ? header : undefined}>
      {regionId && <Stack.Screen options={{ title }} />}
      <FlatList
        data={shown}
        keyExtractor={(x) => x}
        ListHeaderComponent={
          <>
            {!split && header}
            {tabs}
          </>
        }
        contentContainerStyle={styles.list}
        renderItem={({ item }) => {
          const tx = taxa.get(item);
          const n = tx ? displayNames(tx, lang) : null;
          return <SpeciesRow speciesId={item} name={n?.primary ?? item} latin={n?.latin} />;
        }}
      />
    </Page>
  );
}

const styles = StyleSheet.create({
  header: { gap: space.s },
  list: { paddingHorizontal: GUTTER, paddingTop: space.l, paddingBottom: space.xl },
  controls: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6 },
  toggle: { flexDirection: 'row', alignItems: 'center', gap: space.s, minHeight: minTouchTarget },
  bar: { height: 6, borderRadius: 3, overflow: 'hidden' },
  subhead: { marginTop: space.m, marginBottom: space.xs },
  childRow: { flexDirection: 'row', minHeight: 42, alignItems: 'center', gap: space.m },
  flex: { flex: 1 },
  num: { fontVariant: ['tabular-nums'] },
  tabs: { paddingBottom: space.m },
});
