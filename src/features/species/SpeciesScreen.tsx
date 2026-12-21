import { useLiveQuery } from 'drizzle-orm/expo-sqlite';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { useJournal, useReference } from '@/db/DataProvider';
import { loadProfile } from '@/db/reference/profile';
import { getTaxon, presenceFor, sources, subspeciesOf } from '@/db/reference/queries';
import type { Lang } from '@/i18n';
import { observationsOf } from '@/features/journal/repo';
import { useRegionNames } from '@/features/places/useRegionNames';
import { useRarity } from '@/features/rarity/useRarity';
import { whyLine } from '@/features/rarity/why';
import { useLifeList } from '@/features/journal/useLifeList';
import { Hairline } from '@/ui/Hairline';
import { Ring } from '@/ui/Ring';
import { Text } from '@/ui/Text';
import { minTouchTarget, space } from '@/ui/tokens';
import { useAsync } from '@/ui/useAsync';

import { Hero } from './Hero';
import { IucnBadge } from './IucnBadge';
import { MySightings } from './MySightings';
import { displayNames } from './names';
import { PresenceBars } from './PresenceBars';
import { formatRange, pickSection, SECTION_ORDER } from './profileText';
import { RangeMap } from './RangeMap';
import { VoicePlayer } from './VoicePlayer';

const NUMERIC_TRAITS = [
  'mass_g',
  'clutch',
  'incubation_d',
  'fledging_d',
  'broods_per_year',
  'longevity_y',
];
const TEXT_TRAITS = ['habitat', 'diet', 'lifestyle', 'migration'];

export function SpeciesScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, i18n } = useTranslation();
  const lang = i18n.language as Lang;
  const db = useReference();
  const journal = useJournal();
  const data = useAsync(async () => {
    const [taxon, profile, presence, subs, src] = await Promise.all([
      getTaxon(db, id),
      loadProfile(db, id),
      presenceFor(db, id, 'WP'),
      subspeciesOf(db, id),
      sources(db),
    ]);
    return {
      taxon,
      profile,
      presence,
      subIds: subs.map((s) => s.id),
      sourceNames: new Map(src.map((s) => [s.id, s.name])),
    };
  }, [db, id]);
  const ids = data.status === 'ready' ? [id, ...data.value.subIds] : [id];
  const { data: mine } = useLiveQuery(observationsOf(journal, ids), [ids.join(',')]);
  const { list } = useLifeList();
  const ring = list.find((e) => e.speciesId === id)?.ring;
  const rarest = useRarity().rare.find((r) => r.speciesId === id);
  const rarestPlaces = useRegionNames(
    [rarest?.sighting.countryId, rarest?.rarity.homeId].flatMap((r) => (r ? [r] : [])),
  );
  const [open, setOpen] = useState<Set<string>>(() => new Set(['identification']));

  if (data.status === 'loading') return <Text style={styles.pad}>{t('common.loading')}</Text>;
  if (data.status === 'error' || !data.value.taxon) {
    return (
      <Text style={styles.pad}>
        {data.status === 'error' ? data.error.message : t('common.notAvailable')}
      </Text>
    );
  }
  const { taxon, profile, presence, sourceNames } = data.value;
  const names = displayNames(taxon, lang);
  const hero = profile.media.find((m) => m.kind === 'image' && m.role === 'hero');
  const voices = profile.media.filter((m) => m.kind === 'audio');
  const srcName = (sid: string) => sourceNames.get(sid) ?? sid;
  const toggle = (k: string) =>
    setOpen((s) => {
      const n = new Set(s);
      if (n.has(k)) n.delete(k);
      else n.add(k);
      return n;
    });

  const numeric = NUMERIC_TRAITS.flatMap((k) => {
    const tr = profile.traits.find((x) => x.key === k);
    const units = t('species.units', { returnObjects: true }) as Record<string, string>;
    const v = tr ? formatRange(tr.min, tr.max, units[tr.unit ?? ''] ?? tr.unit ?? '') : null;
    return tr && v ? [{ k, v, src: tr.sourceId }] : [];
  });
  const textual = TEXT_TRAITS.flatMap((k) => {
    const tr = profile.traits.find((x) => x.key === k);
    return tr?.valueText
      ? [
          {
            k,
            v: t(`species.values.${tr.valueText}`, { defaultValue: tr.valueText }),
            src: tr.sourceId,
          },
        ]
      : [];
  });
  const traitSources = [...new Set([...numeric, ...textual].map((x) => srcName(x.src)))];

  return (
    <ScrollView contentContainerStyle={styles.scroll}>
      <Hero media={hero} />
      <View style={styles.body}>
        <View style={styles.titleRow}>
          <View style={styles.flex}>
            <Text variant="speciesName" accessibilityRole="header">
              {names.primary}
            </Text>
            <Text variant="latin">{names.latin}</Text>
            {names.secondary && <Text variant="secondary">{names.secondary}</Text>}
          </View>
          {ring != null && <Ring label={t('journal.ring', { n: ring })} />}
        </View>
        <View style={styles.meta}>
          <Text variant="secondary" style={styles.flex}>
            {[taxon.orderSci, taxon.familySci].filter(Boolean).join(', ')}
          </Text>
          {taxon.iucn && <IucnBadge code={taxon.iucn} label={t('species.iucn')} />}
        </View>
        <Text>
          {mine.length ? t('species.yourSightings', { count: mine.length }) : t('species.notSeen')}
        </Text>
        {mine.length > 0 && <MySightings sightings={mine} />}
        {rarest && (
          <Pressable
            accessibilityRole="link"
            style={styles.link}
            onPress={() => router.push({ pathname: '/stats', params: { view: 'rarities' } })}
          >
            <Text tone="action" weight="medium">
              {t('rarity.scoreWhy', {
                score: rarest.rarity.score,
                why: whyLine(
                  rarest.rarity,
                  rarestPlaces.get(rarest.sighting.countryId ?? ''),
                  rarestPlaces.get(rarest.rarity.homeId ?? ''),
                  t,
                ),
              })}
            </Text>
          </Pressable>
        )}
        {mine.some((o) => o.lat != null && o.lon != null) && (
          <Pressable
            accessibilityRole="link"
            style={styles.link}
            onPress={() => router.push({ pathname: '/map', params: { species: id } })}
          >
            <Text tone="action" weight="medium">
              {t('map.showOnMap')}
            </Text>
          </Pressable>
        )}

        {voices.map((v) => (
          <VoicePlayer key={v.id} media={v} />
        ))}
        <Hairline />

        {SECTION_ORDER.map((key) => {
          const picked = pickSection(profile.sections, key, lang);
          const isOpen = open.has(key);
          return (
            <View key={key}>
              <Pressable
                onPress={() => toggle(key)}
                accessibilityRole="button"
                accessibilityState={{ expanded: isOpen }}
                style={styles.sectionHead}
              >
                <Text weight="medium">{t(`species.sections.${key}`)}</Text>
                <Text tone="action">{isOpen ? '▾' : '▸'}</Text>
              </Pressable>
              {isOpen && (
                <View style={styles.sectionBody}>
                  {picked ? (
                    <>
                      {picked.otherLang && (
                        <Text variant="caption">
                          {t(`species.otherLang.${picked.section.lang}`)}
                        </Text>
                      )}
                      <Text>{picked.section.text}</Text>
                      <Pressable
                        disabled={!picked.section.sourceUrl}
                        onPress={() =>
                          picked.section.sourceUrl && Linking.openURL(picked.section.sourceUrl)
                        }
                        accessibilityRole="link"
                        style={styles.link}
                      >
                        <Text variant="caption">
                          {t('common.source', { name: srcName(picked.section.sourceId) })}
                        </Text>
                      </Pressable>
                    </>
                  ) : (
                    <Text variant="secondary">{t('common.notAvailable')}</Text>
                  )}
                </View>
              )}
              <Hairline />
            </View>
          );
        })}

        <Text weight="medium" style={styles.subhead}>
          {t('species.sections.traits')}
        </Text>
        {numeric.length + textual.length === 0 ? (
          <Text variant="secondary">{t('common.notAvailable')}</Text>
        ) : (
          <View style={styles.traits}>
            {[...numeric, ...textual].map((x) => (
              <View key={x.k} style={styles.trait}>
                <Text variant="secondary" style={styles.flex}>
                  {t(`species.traits.${x.k}`)}
                </Text>
                <Text style={styles.num}>{x.v}</Text>
              </View>
            ))}
            <Text variant="caption">{t('common.source', { name: traitSources.join(', ') })}</Text>
          </View>
        )}

        {profile.links.gbif && (
          <>
            <Hairline />
            <RangeMap gbifKey={profile.links.gbif} name={names.primary} />
          </>
        )}

        {presence && (
          <>
            <Hairline />
            <PresenceBars
              values={presence}
              regionName={lang === 'fr' ? 'Paléarctique occidental' : 'Western Palearctic'}
            />
            <Text variant="caption">{t('common.source', { name: srcName('gbif') })}</Text>
          </>
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  pad: { padding: space.m },
  scroll: { paddingBottom: space.xl },
  body: { padding: space.m, gap: space.m },
  titleRow: { flexDirection: 'row', gap: space.m, alignItems: 'flex-start' },
  flex: { flex: 1 },
  meta: { flexDirection: 'row', alignItems: 'center', gap: space.m },
  sectionHead: {
    minHeight: minTouchTarget,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  sectionBody: { gap: space.s, paddingBottom: space.m },
  link: { minHeight: minTouchTarget, justifyContent: 'center' },
  subhead: { marginTop: space.s },
  traits: { gap: space.xs },
  trait: { flexDirection: 'row', gap: space.m },
  num: { fontVariant: ['tabular-nums'], textAlign: 'right' },
});
