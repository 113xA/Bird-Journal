import { useLiveQuery } from 'drizzle-orm/expo-sqlite';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';

import { useJournal } from '@/db/DataProvider';
import type { PlacedSighting } from '@/domain/catalog/progress';
import { type Goal, goalProgress, parseTarget } from '@/domain/goals/goals';
import type { TaxonLookup } from '@/domain/lifelist/lifelist';
import { useRegionNames } from '@/features/places/useRegionNames';
import { Text } from '@/ui/Text';
import { fonts, useTheme } from '@/ui/theme';
import { minTouchTarget, space } from '@/ui/tokens';

import { activeGoals, addGoal, removeGoal } from './repo';

interface Props {
  sightings: PlacedSighting[];
  lookup: TaxonLookup;
}

/** Objectifs: user targets with progress, and a short form to add one. */
export function GoalsSection({ sightings, lookup }: Props) {
  const { t } = useTranslation();
  const theme = useTheme();
  const journal = useJournal();
  const { data: goals } = useLiveQuery(activeGoals(journal));
  const [adding, setAdding] = useState(false);

  // Regions the user has sightings in: continents, then countries by number of sightings.
  const places = useMemo(() => {
    const count = new Map<string, number>();
    const continents = new Set<string>();
    for (const s of sightings) {
      if (s.countryId) count.set(s.countryId, (count.get(s.countryId) ?? 0) + 1);
      if (s.continentId) continents.add(s.continentId);
    }
    const countries = [...count].sort((a, b) => b[1] - a[1]).map(([id]) => id);
    return [...continents, ...countries];
  }, [sightings]);
  const names = useRegionNames([
    ...places,
    ...goals.flatMap((g) => (g.regionId ? [g.regionId] : [])),
  ]);

  const title = (g: Goal) => {
    const where = g.regionId ? (names.get(g.regionId) ?? g.regionId) : null;
    const key = g.year != null ? (where ? 'yearRegion' : 'year') : where ? 'region' : 'life';
    return t(`goals.title.${key}`, { count: g.target, year: g.year, region: where });
  };

  return (
    <View style={styles.section}>
      <Text weight="bold" accessibilityRole="header">
        {t('goals.heading')}
      </Text>
      {goals.length === 0 && !adding && <Text variant="secondary">{t('goals.empty')}</Text>}
      {goals.map((g) => {
        const p = goalProgress(g, sightings, lookup);
        const label = title(g);
        return (
          <View key={g.id} style={styles.goal}>
            <View style={styles.goalHead}>
              <Text weight="medium" style={styles.flex}>
                {label}
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('goals.removeA11y', { goal: label })}
                onPress={() => void removeGoal(journal, g.id)}
                style={styles.small}
              >
                <Text variant="secondary">{t('goals.remove')}</Text>
              </Pressable>
            </View>
            <View
              accessible
              accessibilityRole="progressbar"
              accessibilityLabel={label}
              accessibilityValue={{ min: 0, max: g.target, now: Math.min(p.species, g.target) }}
              style={[styles.track, { backgroundColor: theme.hairline }]}
            >
              <View
                style={[
                  styles.fill,
                  {
                    width: `${p.fraction * 100}%`,
                    backgroundColor: p.done ? theme.lifer : theme.action,
                  },
                ]}
              />
            </View>
            <Text variant="secondary" style={styles.num}>
              {p.done
                ? t('goals.done', { species: p.species })
                : t('goals.progress', { species: p.species, target: g.target })}
            </Text>
          </View>
        );
      })}
      {adding ? (
        <GoalForm places={places} names={names} onClose={() => setAdding(false)} />
      ) : (
        <Pressable accessibilityRole="button" onPress={() => setAdding(true)} style={styles.small}>
          <Text tone="action" weight="bold">
            {t('goals.add')}
          </Text>
        </Pressable>
      )}
    </View>
  );
}

function GoalForm({
  places,
  names,
  onClose,
}: {
  places: string[];
  names: ReadonlyMap<string, string>;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const theme = useTheme();
  const journal = useJournal();
  const [text, setText] = useState('');
  const [thisYear] = useState(() => new Date().getFullYear());
  const [year, setYear] = useState<number | null>(thisYear);
  const [regionId, setRegionId] = useState<string | null>(null);
  const target = parseTarget(text);

  const chip = (label: string, selected: boolean, onPress: () => void, key: string) => (
    <Pressable
      key={key}
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      onPress={onPress}
      style={[
        styles.chip,
        { borderColor: theme.hairline },
        selected && { backgroundColor: theme.action, borderColor: theme.action },
      ]}
    >
      <Text variant="secondary" tone={selected ? 'onAction' : 'ink'} weight="medium">
        {label}
      </Text>
    </Pressable>
  );

  const save = async () => {
    if (target == null) return;
    await addGoal(journal, { target, year, regionId });
    onClose();
  };

  return (
    <View style={styles.form}>
      <Text weight="medium" nativeID="goal-target">
        {t('goals.form.target')}
      </Text>
      <TextInput
        value={text}
        onChangeText={setText}
        keyboardType="number-pad"
        inputMode="numeric"
        accessibilityLabelledBy="goal-target"
        accessibilityLabel={t('goals.form.target')}
        placeholder="300"
        placeholderTextColor={theme.secondary}
        style={[styles.input, { borderColor: theme.hairline, color: theme.ink }]}
      />
      {text !== '' && target == null && (
        <Text accessibilityRole="alert" variant="secondary">
          {t('goals.form.invalid')}
        </Text>
      )}
      <Text weight="medium">{t('goals.form.when')}</Text>
      <View accessibilityRole="radiogroup" style={styles.chips}>
        {chip(t('goals.form.allTime'), year == null, () => setYear(null), 'all')}
        {[thisYear, thisYear + 1].map((y) =>
          chip(String(y), year === y, () => setYear(y), String(y)),
        )}
      </View>
      <Text weight="medium">{t('goals.form.where')}</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
        <View accessibilityRole="radiogroup" style={styles.chips}>
          {chip(
            t('goals.form.everywhere'),
            regionId == null,
            () => setRegionId(null),
            'everywhere',
          )}
          {places.map((id) =>
            chip(names.get(id) ?? id, regionId === id, () => setRegionId(id), id),
          )}
        </View>
      </ScrollView>
      <View style={styles.actions}>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ disabled: target == null }}
          disabled={target == null}
          onPress={() => void save()}
          style={[
            styles.primary,
            { backgroundColor: theme.action },
            target == null && styles.disabled,
          ]}
        >
          <Text tone="onAction" weight="bold">
            {t('goals.form.save')}
          </Text>
        </Pressable>
        <Pressable accessibilityRole="button" onPress={onClose} style={styles.small}>
          <Text tone="action" weight="medium">
            {t('goals.form.cancel')}
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: space.s },
  goal: { gap: space.xs, paddingVertical: space.xs },
  goalHead: { flexDirection: 'row', alignItems: 'center', gap: space.s },
  flex: { flex: 1 },
  small: { minHeight: minTouchTarget, justifyContent: 'center', alignSelf: 'flex-start' },
  track: { height: 8, borderRadius: 4, overflow: 'hidden' },
  fill: { height: 8, borderRadius: 4 },
  num: { fontVariant: ['tabular-nums'] },
  form: { gap: space.s },
  input: {
    minHeight: minTouchTarget,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: space.m,
    fontSize: 17,
    fontFamily: fonts.regular,
  },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.s },
  chip: {
    minHeight: minTouchTarget - 8,
    paddingHorizontal: space.m,
    borderRadius: 20,
    borderWidth: 1,
    justifyContent: 'center',
  },
  actions: { flexDirection: 'row', alignItems: 'center', gap: space.m },
  primary: {
    minHeight: minTouchTarget,
    borderRadius: 24,
    paddingHorizontal: space.l,
    justifyContent: 'center',
  },
  disabled: { opacity: 0.5 },
});
