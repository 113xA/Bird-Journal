import { type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, View } from 'react-native';

import type { BadgeGroup, BadgeStatus } from '@/domain/badges/badges';
import { GoalsSection } from '@/features/goals/GoalsSection';
import { formatDay } from '@/features/places/formatDay';
import { Hairline } from '@/ui/Hairline';
import { Text } from '@/ui/Text';
import { useTheme } from '@/ui/theme';
import { minTouchTarget, palette, space } from '@/ui/tokens';

import { useBadges, useMarkBadgesSeen } from './useBadges';

const GROUPS: BadgeGroup[] = [
  'life',
  'year',
  'country',
  'continents',
  'families',
  'habits',
  'rarity',
  'places',
];

/** Bilan > Badges: goals first, then every badge with its progress or the day it was earned. */
export function BadgesView({ header }: { header: ReactNode }) {
  const { t } = useTranslation();
  const { badges, fresh, sightings, lookup } = useBadges();
  useMarkBadgesSeen(badges, fresh);
  const earned = badges.filter((b) => b.earned).length;

  return (
    <ScrollView contentContainerStyle={styles.content}>
      {header}
      <GoalsSection sightings={sightings} lookup={lookup} />
      <Hairline />
      <View style={styles.section}>
        <Text weight="bold" accessibilityRole="header">
          {t('badges.heading')}
        </Text>
        <Text variant="secondary">{t('badges.count', { earned, total: badges.length })}</Text>
      </View>
      {GROUPS.map((g) => {
        const list = badges.filter((b) => b.group === g);
        if (list.length === 0) return null;
        return (
          <View key={g} style={styles.section}>
            <Text variant="secondary" weight="medium" accessibilityRole="header">
              {t(`badges.group.${g}`)}
            </Text>
            {list.map((b) => (
              <BadgeRow key={b.id} badge={b} isNew={fresh.has(b.id)} />
            ))}
          </View>
        );
      })}
    </ScrollView>
  );
}

function BadgeRow({ badge, isNew }: { badge: BadgeStatus; isNew: boolean }) {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const name = t(`badges.items.${badge.id}.name`, { count: badge.target });
  const desc = t(`badges.items.${badge.id}.desc`, { count: badge.target });
  const status = badge.earned
    ? badge.earned.at
      ? t('badges.earnedOn', { date: formatDay(badge.earned.at, i18n.language) })
      : formatDay('', i18n.language)
    : badge.target > 1
      ? t('badges.progress', { current: badge.current, target: badge.target })
      : t('badges.locked');
  const fill = isNew ? theme.lifer : badge.earned ? theme.action : 'transparent';
  return (
    <View
      accessible
      accessibilityLabel={[name, desc, status, isNew ? t('badges.new') : '']
        .filter(Boolean)
        .join('. ')}
      style={styles.row}
    >
      <View
        style={[
          styles.medal,
          { backgroundColor: fill, borderColor: badge.earned ? fill : theme.hairline },
        ]}
      >
        <Text
          variant="caption"
          weight="bold"
          tone={badge.earned && !isNew ? 'onAction' : badge.earned ? 'ink' : 'secondary'}
          style={isNew ? styles.onLifer : undefined}
        >
          {medalLabel(badge)}
        </Text>
      </View>
      <View style={styles.flex}>
        <View style={styles.nameRow}>
          <Text weight="medium">{name}</Text>
          {isNew && (
            <View style={[styles.pill, { backgroundColor: theme.lifer }]}>
              <Text variant="caption" weight="bold" style={styles.onLifer}>
                {t('badges.new')}
              </Text>
            </View>
          )}
        </View>
        <Text variant="secondary">{desc}</Text>
        <Text variant="caption" style={styles.num}>
          {status}
        </Text>
        {!badge.earned && badge.target > 1 && (
          <View style={[styles.track, { backgroundColor: theme.hairline }]}>
            <View
              style={[
                styles.fill,
                {
                  width: `${(badge.current / badge.target) * 100}%`,
                  backgroundColor: theme.action,
                },
              ]}
            />
          </View>
        )}
      </View>
    </View>
  );
}

/** A short mark inside the medal: the target, abbreviated. */
function medalLabel(b: BadgeStatus): string {
  if (b.target >= 1000) return `${b.target / 1000}k`;
  return b.target > 1 ? String(b.target) : '1';
}

const styles = StyleSheet.create({
  content: { padding: space.m, gap: space.l, width: '100%', maxWidth: 640, alignSelf: 'center' },
  section: { gap: space.s },
  row: { flexDirection: 'row', gap: space.m, alignItems: 'flex-start', minHeight: minTouchTarget },
  medal: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  nameRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.s },
  pill: { borderRadius: 10, paddingHorizontal: space.s },
  onLifer: { color: palette.choucas },
  flex: { flex: 1, gap: 2 },
  num: { fontVariant: ['tabular-nums'] },
  track: { height: 6, borderRadius: 3, overflow: 'hidden', marginTop: space.xs },
  fill: { height: 6, borderRadius: 3 },
});
