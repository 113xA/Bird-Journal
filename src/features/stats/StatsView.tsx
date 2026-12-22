import { router } from 'expo-router';
import { type ReactNode, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { useReference } from '@/db/DataProvider';
import { getRegion } from '@/db/reference/queries';
import { byMonth, byYear, liferCurve, topCountries, totals } from '@/domain/stats/stats';
import { useLifeList } from '@/features/journal/useLifeList';
import { usePlacedSightings } from '@/features/places/usePlacedSightings';
import { SiteRows } from '@/features/sites/SiteRows';
import { useSites } from '@/features/sites/useSites';
import { BigNumber } from '@/ui/BigNumber';
import { Columns } from '@/ui/Columns';
import { Hairline } from '@/ui/Hairline';
import { Page } from '@/ui/Page';
import { Text } from '@/ui/Text';
import { useTheme } from '@/ui/theme';
import { minTouchTarget, palette, radius, space } from '@/ui/tokens';
import { latestValue, useAsync } from '@/ui/useAsync';

/** Bilan > Chiffres: totals, years, months of one year, life list growth and top countries. */
export function StatsView({ header }: { header: ReactNode }) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language.startsWith('en') ? 'en' : 'fr';
  const db = useReference();
  const theme = useTheme();
  const { list } = useLifeList();
  const { sightings, lookup } = usePlacedSightings();
  const sites = useSites();

  const sum = useMemo(() => totals(sightings, lookup), [sightings, lookup]);
  const years = useMemo(() => byYear(sightings, list, lookup), [sightings, list, lookup]);
  const [picked, setPicked] = useState<number | null>(null);
  const year = picked ?? years[0]?.year ?? null;
  const months = useMemo(
    () => (year == null ? [] : byMonth(sightings, year, lookup)),
    [sightings, year, lookup],
  );
  // Life list size at the end of each year that added species.
  const growth = useMemo(() => {
    const end = new Map<string, number>();
    for (const p of liferCurve(list)) end.set(p.month.slice(0, 4), p.total);
    return [...end].map(([y, total]) => ({ key: y, label: y, spoken: y, value: total }));
  }, [list]);
  const top = useMemo(() => topCountries(sightings, lookup, 10), [sightings, lookup]);
  const names = latestValue(
    useAsync(async () => {
      const regions = await Promise.all(top.map((r) => getRegion(db, r.countryId)));
      return new Map(
        regions.flatMap((r) => (r ? [[r.id, lang === 'fr' ? r.nameFr : r.nameEn] as const] : [])),
      );
    }, [db, top, lang]),
  );

  if (sum.sightings === 0) {
    return (
      <Page title={t('stats.title')} aside={header}>
        <Text>{t('stats.empty')}</Text>
      </Page>
    );
  }

  const short = t('monthsShort', { returnObjects: true }) as string[];
  const full = t('months', { returnObjects: true }) as string[];
  const aside = (
    <>
      {header}
      <View
        style={styles.big}
        accessible
        accessibilityLabel={`${sum.species} ${t('stats.unit.species', { count: sum.species })}`}
      >
        <BigNumber value={sum.species} />
        <Text variant="secondary">{t('stats.unit.species', { count: sum.species })}</Text>
      </View>
      <View style={styles.totals}>
        <Total value={sum.sightings} unit={t('stats.unit.sightings', { count: sum.sightings })} />
        <Total value={sum.countries} unit={t('stats.unit.countries', { count: sum.countries })} />
        <Total value={sum.days} unit={t('stats.unit.days', { count: sum.days })} />
      </View>
      {year != null && (
        <Pressable
          accessibilityRole="link"
          onPress={() =>
            router.push({ pathname: '/wrapped/[year]', params: { year: String(year) } })
          }
          style={[styles.wrapped, { backgroundColor: theme.lifer }]}
        >
          <Text variant="heading" style={styles.onLifer}>
            {t('wrapped.open', { year })}
          </Text>
          <Text variant="secondary" style={styles.onLifer}>
            {t('wrapped.openHint')}
          </Text>
        </Pressable>
      )}
    </>
  );
  return (
    <Page title={t('stats.title')} aside={aside}>
      <Columns>
        <Section title={t('stats.byYear')}>
          {years.map((y) => (
            <Pressable
              key={y.year}
              accessibilityRole="button"
              accessibilityState={{ selected: y.year === year }}
              accessibilityLabel={t('stats.yearRow', { ...y })}
              onPress={() => setPicked(y.year)}
              style={styles.yearRow}
            >
              <Text weight="medium" tone={y.year === year ? 'action' : 'ink'} style={styles.year}>
                {y.year}
              </Text>
              <Text style={[styles.flex, styles.num]}>
                {t('stats.species', { count: y.species })}
              </Text>
              <Text variant="secondary" style={styles.num}>
                {t('stats.lifers', { count: y.lifers })}
              </Text>
            </Pressable>
          ))}
        </Section>

        {year != null && (
          <Section title={t('stats.byMonth', { year })}>
            <Bars
              rows={months.map((value, i) => ({
                key: String(i),
                label: short[i] ?? String(i + 1),
                spoken: full[i] ?? String(i + 1),
                value,
              }))}
              unit={(n) => t('stats.species', { count: n })}
            />
          </Section>
        )}

        <Section title={t('stats.growth')}>
          <Bars rows={growth} unit={(n) => t('stats.species', { count: n })} />
        </Section>

        {top.length > 0 && (
          <Section title={t('stats.topCountries')}>
            {top.map((r, i) => (
              <View key={r.countryId}>
                {i > 0 && <Hairline />}
                <Pressable
                  accessibilityRole="button"
                  onPress={() => router.push(`/region/${r.countryId}`)}
                  style={styles.countryRow}
                >
                  <Text style={styles.flex}>{names?.get(r.countryId) ?? r.countryId}</Text>
                  <Text variant="secondary" style={styles.num}>
                    {t('stats.species', { count: r.species })}
                  </Text>
                </Pressable>
              </View>
            ))}
          </Section>
        )}

        {sites.length > 0 && (
          <Section title={t('stats.topSites')}>
            <SiteRows rows={sites.slice(0, 10)} />
          </Section>
        )}
      </Columns>
    </Page>
  );
}

function Total({ value, unit }: { value: number; unit: string }) {
  return (
    <View style={styles.total} accessible accessibilityLabel={`${value} ${unit}`}>
      <Text variant="title" style={styles.num}>
        {value}
      </Text>
      <Text variant="caption">{unit}</Text>
    </View>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={styles.section}>
      <Text variant="heading" accessibilityRole="header">
        {title}
      </Text>
      {children}
    </View>
  );
}

/** Horizontal bars, readable as a list by screen readers (each row says its value). */
function Bars({
  rows,
  unit,
}: {
  rows: { key: string; label: string; spoken: string; value: number }[];
  unit: (n: number) => string;
}) {
  const theme = useTheme();
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <View style={styles.bars}>
      {rows.map((r) => (
        <View
          key={r.key}
          style={styles.barRow}
          accessible
          accessibilityLabel={`${r.spoken}: ${unit(r.value)}`}
        >
          <Text variant="secondary" style={styles.barLabel}>
            {r.label}
          </Text>
          <View style={styles.barTrack}>
            {r.value > 0 && (
              <View
                style={[
                  styles.barFill,
                  { width: `${(r.value / max) * 100}%`, backgroundColor: theme.action },
                ]}
              />
            )}
          </View>
          <Text variant="secondary" style={[styles.num, styles.barValue]}>
            {r.value}
          </Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: space.s },
  big: { marginTop: space.m },
  totals: { flexDirection: 'row', flexWrap: 'wrap', gap: space.m, marginTop: space.m },
  total: { flexGrow: 1 },
  wrapped: {
    borderRadius: radius.card,
    marginTop: space.l,
    paddingHorizontal: space.m,
    paddingVertical: 14,
    gap: 2,
  },
  onLifer: { color: palette.ink },
  yearRow: { flexDirection: 'row', alignItems: 'center', gap: space.m, minHeight: minTouchTarget },
  year: { width: 56 },
  countryRow: { flexDirection: 'row', alignItems: 'center', minHeight: minTouchTarget },
  flex: { flex: 1 },
  num: { fontVariant: ['tabular-nums'] },
  bars: { gap: space.xs },
  barRow: { flexDirection: 'row', alignItems: 'center', gap: space.s, minHeight: 28 },
  barLabel: { width: 48 },
  barTrack: { flex: 1, height: 12 },
  barFill: { height: 12, borderRadius: 2 },
  barValue: { width: 40, textAlign: 'right' },
});
