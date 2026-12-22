import { router } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, FlatList, StyleSheet, View } from 'react-native';

import { useJournal } from '@/db/DataProvider';
import {
  countLevels,
  filterBirds,
  levelOf,
  listedName,
  type ListedBird,
  type Show,
  type SortBy,
} from '@/domain/catalog/birdList';
import { isDated } from '@/domain/lifelist/lifelist';
import { RARITY_LEVELS, type RarityLevel } from '@/domain/rarity/score';
import { formatDay } from '@/features/places/formatDay';
import { observationById, restore, softDelete } from '@/features/journal/repo';
import { playEffect } from '@/features/sound/effects';
import { useShell } from '@/shell/context';
import { BigNumber } from '@/ui/BigNumber';
import { Chip } from '@/ui/Chip';
import { Chips } from '@/ui/Chips';
import { Segmented } from '@/ui/Segmented';
import { tap } from '@/ui/tap';
import { Text } from '@/ui/Text';
import { fonts, useTheme } from '@/ui/theme';
import { minTouchTarget, space, typeScale } from '@/ui/tokens';

import { BirdLine, ROW_HEIGHT } from './BirdLine';
import { CountryPicker } from './CountryPicker';
import { TickSheet } from './TickSheet';
import type { Tick } from './tick';
import { type Notice, useAddBird } from './useAddBird';
import { type ListChoice, useBirds, useNotice } from './useBirds';
import { Pressable, TextInput } from '@/ui/touch';

const LISTS = ['here', 'neighbors', 'continent', 'world'] as const;
const SHOWS: Show[] = ['all', 'seen', 'missing'];
const SORTS: SortBy[] = ['common', 'rarity', 'family', 'name'];

/** The list of all birds: tick the ones you have met. */
export function BirdsScreen() {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const journal = useJournal();
  const [choice, setChoice] = useState<ListChoice>('here');
  const list = useBirds(choice);
  const { birds, seen, seenIds, scoreOf, lang, countryNames, listName } = list;
  const num = useMemo(() => new Intl.NumberFormat(i18n.language), [i18n.language]);

  const [level, setLevel] = useState<RarityLevel | null>(null);
  const [show, setShow] = useState<Show>('all');
  const [sort, setSort] = useState<SortBy>('common');
  const [query, setQuery] = useState('');
  /** The filters are behind a button, to leave the room to the birds. */
  const [filters, setFilters] = useState(false);
  const [choosing, setChoosing] = useState(false);
  const [ticking, setTicking] = useState<ListedBird | null>(null);
  const [notice, setNotice] = useNotice<Notice>();
  const add = useAddBird(list.ref, setNotice);

  const counts = useMemo(
    () => countLevels(birds ?? [], seenIds, scoreOf),
    [birds, seenIds, scoreOf],
  );
  const seenHere = useMemo(
    () => (birds ?? []).filter((b) => seenIds.has(b.id)).length,
    [birds, seenIds],
  );
  const shown = useMemo(
    () => filterBirds(birds ?? [], seenIds, scoreOf, { query, level, show, sort, lang }),
    [birds, seenIds, scoreOf, query, level, show, sort, lang],
  );

  const levelName = useCallback(
    (b: ListedBird) => {
      const l = levelOf(scoreOf(b));
      return l ? t(`rarity.levels.${l}`) : t('birds.unrated');
    },
    [scoreOf, t],
  );

  const { setFix, celebrate } = useShell();
  const { fix } = list;
  useEffect(() => {
    if (fix) setFix(fix);
  }, [fix, setFix]);

  const removeSighting = useCallback(
    async (bird: ListedBird, id: string) => {
      try {
        await softDelete(journal, id);
      } catch {
        playEffect('fail');
        Alert.alert(t('birds.remove.failed'));
        return;
      }
      playEffect('remove');
      setNotice({
        text: t('birds.removed', { name: listedName(bird, lang) }),
        undo: () => restore(journal, id),
      });
    },
    [journal, lang, t, setNotice],
  );

  /** One sighting only: asks before it is deleted. */
  const askRemove = useCallback(
    async (bird: ListedBird, id: string) => {
      const obs = (await observationById(journal, id))[0];
      const body =
        obs && isDated(obs)
          ? t('birds.remove.body', { day: formatDay(obs.observedAt, i18n.language) })
          : t('birds.remove.bodyUndated');
      Alert.alert(t('birds.remove.title', { name: listedName(bird, lang) }), body, [
        { text: t('common.cancel'), style: 'cancel' },
        { text: t('birds.edit'), onPress: () => router.push(`/sighting/${id}`) },
        {
          text: t('birds.remove.confirm'),
          style: 'destructive',
          onPress: () => void removeSighting(bird, id),
        },
      ]);
    },
    [journal, lang, i18n.language, t, removeSighting],
  );

  const press = useCallback(
    (bird: ListedBird) => {
      const sightings = seen.get(bird.id) ?? [];
      if (sightings.length === 0) setTicking(bird);
      else if (sightings.length === 1) void askRemove(bird, sightings[0] ?? '');
      // Several sightings: they are on the bird's page, to remove one by one.
      else router.push(`/species/${bird.id}`);
    },
    [seen, askRemove],
  );

  const openBird = useCallback((bird: ListedBird) => router.push(`/species/${bird.id}`), []);

  const saveNew = (bird: ListedBird, tick: Omit<Tick, 'speciesId'>) =>
    add({ id: bird.id, name: listedName(bird, lang) }, tick, () => {
      setTicking(null);
      celebrate();
      tap();
    });

  const go = (next: ListChoice) => {
    if (next === choice) return;
    setChoice(next);
    setLevel(null);
  };

  const isCountry = !LISTS.some((l) => l === choice);
  const countries = useMemo(
    () => [...countryNames].sort((a, b) => a[1].localeCompare(b[1], lang)),
    [countryNames, lang],
  );
  // Where the "places" link leads: the country of the list, else the places list.
  const placeId = choice === 'here' ? list.countryId : isCountry ? choice : null;

  const renderItem = useCallback(
    ({ item }: { item: ListedBird }) => {
      const home = item.homeId ? (countryNames.get(item.homeId) ?? null) : null;
      return (
        <BirdLine
          bird={item}
          name={listedName(item, lang)}
          level={levelName(item)}
          home={home}
          km={home && item.homeKm ? num.format(item.homeKm) : null}
          times={seen.get(item.id)?.length ?? 0}
          onOpen={openBird}
          onTick={press}
        />
      );
    },
    [countryNames, lang, levelName, num, seen, openBird, press],
  );

  // Rows start below the header, whose height depends on the text size.
  const [headerHeight, setHeaderHeight] = useState(0);
  const getItemLayout = useCallback(
    (_: unknown, index: number) => ({
      length: ROW_HEIGHT,
      offset: headerHeight + ROW_HEIGHT * index,
      index,
    }),
    [headerHeight],
  );

  const header = (
    <View style={styles.header} onLayout={(e) => setHeaderHeight(e.nativeEvent.layout.height)}>
      <View style={styles.count}>
        <View accessible style={styles.counted}>
          <BigNumber value={seenHere} />
          <Text variant="secondary">
            {t('birds.of', { count: birds?.length ?? 0, total: num.format(birds?.length ?? 0) })}
          </Text>
        </View>
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push(placeId ? `/region/${placeId}` : '/places')}
          style={styles.link}
        >
          <Text tone="action" weight="medium">
            {t('birds.places')}
          </Text>
        </Pressable>
      </View>

      <Chips>
        {LISTS.filter((l) => l !== 'neighbors' || list.hasNeighbors).map((l) => (
          <Chip
            key={l}
            label={l === 'neighbors' || l === 'world' ? t(`birds.${l}`) : (listName(l) ?? '…')}
            selected={choice === l}
            onPress={() => go(l)}
          />
        ))}
        <Chip
          label={(isCountry && listName(choice)) || t('birds.otherCountry')}
          selected={isCountry}
          onPress={() => setChoosing(true)}
        />
      </Chips>

      <View style={styles.search}>
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder={t('birds.search')}
          placeholderTextColor={theme.secondary}
          accessibilityLabel={t('birds.search')}
          autoCorrect={false}
          autoCapitalize="none"
          returnKeyType="search"
          style={[
            styles.flex,
            styles.input,
            { color: theme.ink, backgroundColor: theme.well, fontFamily: fonts.regular },
          ]}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded: filters }}
          onPress={() => setFilters(!filters)}
          style={[styles.filters, { backgroundColor: theme.well }]}
        >
          <Text weight={level || show !== 'all' ? 'bold' : 'medium'}>
            {`${t('birds.filters')}${level || show !== 'all' ? ' •' : ''}`}
          </Text>
        </Pressable>
      </View>
      {filters && (
        <>
          <Chips>
            {[...RARITY_LEVELS].reverse().map((l) => {
              const n = counts[l];
              const width = n.total ? Math.max(n.seen ? 2 : 0, (n.seen / n.total) * 100) : 0;
              return (
                <Pressable
                  key={l}
                  accessibilityRole="button"
                  accessibilityState={{ selected: level === l }}
                  onPress={() => setLevel(level === l ? null : l)}
                  style={[styles.level, level === l && { backgroundColor: theme.well }]}
                >
                  <View style={styles.levelLine}>
                    <Text variant="secondary" weight="medium">
                      {t(`rarity.levels.${l}`)}
                    </Text>
                    <Text variant="secondary">{`${num.format(n.seen)} / ${num.format(n.total)}`}</Text>
                  </View>
                  <View style={[styles.bar, { backgroundColor: theme.hairline }]}>
                    <View
                      style={{ width: `${width}%`, height: '100%', backgroundColor: theme.action }}
                    />
                  </View>
                </Pressable>
              );
            })}
          </Chips>

          <Text variant="caption">
            {t('birds.results', { count: shown.length, n: num.format(shown.length) })}
          </Text>
          <Segmented
            options={SHOWS.map((s) => ({ key: s, label: t(`birds.show.${s}`) }))}
            value={show}
            onChange={setShow}
            accessibilityLabel={t('birds.showLabel')}
          />
          <Pressable
            accessibilityRole="button"
            onPress={() => setSort(SORTS[(SORTS.indexOf(sort) + 1) % SORTS.length] ?? 'common')}
            style={styles.link}
          >
            <Text tone="action" weight="medium">
              {`${t('birds.sortLabel')}: ${t(`birds.sort.${sort}`)}`}
            </Text>
          </Pressable>
        </>
      )}
    </View>
  );

  return (
    <View style={styles.root}>
      <FlatList
        data={shown}
        keyExtractor={(b) => b.id}
        renderItem={renderItem}
        getItemLayout={getItemLayout}
        ListHeaderComponent={header}
        ListEmptyComponent={
          <View style={styles.empty}>
            <Text variant="secondary">{birds ? t('birds.none') : t('birds.loading')}</Text>
            {birds && (
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  setQuery('');
                  setLevel(null);
                  setShow('all');
                }}
                style={styles.link}
              >
                <Text tone="action">{t('birds.clear')}</Text>
              </Pressable>
            )}
          </View>
        }
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingBottom: notice ? 120 : space.l }}
      />

      {choosing && (
        <CountryPicker
          countries={countries}
          onPick={(id) => {
            go(id && id !== list.countryId ? id : 'here');
            setChoosing(false);
          }}
          onClose={() => setChoosing(false)}
        />
      )}

      {ticking && (
        <TickSheet
          name={listedName(ticking, lang)}
          fix={list.fix}
          here={list.hereId}
          countries={countries}
          onSave={(tick) => saveNew(ticking, tick)}
          onDetails={() => {
            const id = ticking.id;
            setTicking(null);
            router.push({ pathname: '/add', params: { taxon: id } });
          }}
          onClose={() => setTicking(null)}
        />
      )}

      {notice && (
        <View style={[styles.notice, { backgroundColor: theme.action }]}>
          <Text tone="onAction" style={styles.flex}>
            {notice.text}
          </Text>
          {notice.id && (
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                setNotice(null);
                router.push(`/sighting/${notice.id}`);
              }}
              style={styles.link}
            >
              <Text tone="onAction" weight="bold">
                {t('birds.edit')}
              </Text>
            </Pressable>
          )}
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              playEffect('undo');
              void notice.undo().finally(() => setNotice(null));
            }}
            style={styles.link}
          >
            <Text tone="onAction" weight="bold">
              {t('birds.undo')}
            </Text>
          </Pressable>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: { padding: space.m, gap: space.s },
  search: { flexDirection: 'row', gap: space.s },
  filters: {
    minHeight: minTouchTarget,
    justifyContent: 'center',
    paddingHorizontal: space.m,
    borderRadius: minTouchTarget / 2,
  },
  count: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  counted: { flexDirection: 'row', alignItems: 'baseline', gap: 10 },
  level: {
    minWidth: 118,
    minHeight: minTouchTarget,
    justifyContent: 'center',
    gap: space.xs,
    paddingHorizontal: 12,
    borderRadius: 16,
  },
  levelLine: { flexDirection: 'row', justifyContent: 'space-between', gap: space.s },
  bar: { height: 5, borderRadius: 3, overflow: 'hidden' },
  link: { minHeight: minTouchTarget, justifyContent: 'center' },
  input: {
    minHeight: minTouchTarget,
    borderRadius: minTouchTarget / 2,
    paddingHorizontal: space.m,
    fontSize: typeScale.body,
  },
  flex: { flex: 1 },
  empty: { padding: space.m, gap: space.s },
  notice: {
    position: 'absolute',
    left: space.s,
    right: space.s,
    bottom: space.s,
    borderRadius: 24,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.m,
    padding: space.m,
  },
});
