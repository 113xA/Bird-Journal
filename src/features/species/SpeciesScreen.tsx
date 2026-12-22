import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { eq } from 'drizzle-orm';
import { useLiveQuery } from '@/db/useLiveQuery';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, Platform, StyleSheet, View } from 'react-native';

import { useJournal, useReference } from '@/db/DataProvider';
import { setting } from '@/db/journal/schema';
import { rarityIn } from '@/db/reference/birdList';
import { loadProfile } from '@/db/reference/profile';
import { getTaxon, presenceFor, sources, subspeciesOf } from '@/db/reference/queries';
import { levelOf } from '@/domain/catalog/birdList';
import { COUNTRY_KEY } from '@/features/birds/useBirds';
import type { Lang } from '@/i18n';
import { observationsOf } from '@/features/journal/repo';
import { useRegionNames } from '@/features/places/useRegionNames';
import { useRarity } from '@/features/rarity/useRarity';
import { whyLine } from '@/features/rarity/why';
import { useLifeList } from '@/features/journal/useLifeList';
import { Button } from '@/ui/Button';
import { Hairline } from '@/ui/Hairline';
import { Page } from '@/ui/Page';
import { Ring } from '@/ui/Ring';
import { Text } from '@/ui/Text';
import { useTheme } from '@/ui/theme';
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
import { Pressable } from '@/ui/touch';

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
  const theme = useTheme();
  const journal = useJournal();
  const data = useAsync(async () => {
    const [here] = await journal.select().from(setting).where(eq(setting.key, COUNTRY_KEY));
    const [taxon, profile, presence, subs, src, rarity] = await Promise.all([
      getTaxon(db, id),
      loadProfile(db, id),
      presenceFor(db, id, 'WP'),
      subspeciesOf(db, id),
      sources(db),
      rarityIn(db, id, here?.value ?? null),
    ]);
    return {
      taxon,
      profile,
      presence,
      rarity,
      subIds: subs.map((s) => s.id),
      sourceNames: new Map(src.map((s) => [s.id, s.name])),
    };
  }, [db, journal, id]);
  const ids = data.status === 'ready' ? [id, ...data.value.subIds] : [id];
  const { data: mine } = useLiveQuery(observationsOf(journal, ids), [ids.join(',')]);
  const { list } = useLifeList();
  const ring = list.find((e) => e.speciesId === id)?.ring;
  const rarest = useRarity().rare.find((r) => r.speciesId === id);
  const rarestPlaces = useRegionNames(
    [rarest?.sighting.countryId, rarest?.rarity.homeId].flatMap((r) => (r ? [r] : [])),
  );
  const [open, setOpen] = useState<Set<string>>(() => new Set(['identification']));

  if (data.status !== 'ready' || !data.value.taxon) {
    return (
      <Page back layout="photo" aside={<View />} level={null}>
        <Text>
          {data.status === 'loading'
            ? t('common.loading')
            : data.status === 'error'
              ? data.error.message
              : t('common.notAvailable')}
        </Text>
      </Page>
    );
  }
  const { taxon, profile, presence, sourceNames } = data.value;
  // The page is as high in the sky as the bird is rare.
  const level = levelOf(rarest?.rarity.score ?? data.value.rarity) ?? 'common';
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

  const onMap = mine.some((o) => o.lat != null && o.lon != null);

  const aside = (
    <View style={styles.aside}>
      <Hero taxonId={id} media={hero} />
      <View style={styles.names}>
        <View style={styles.flex}>
          <Text variant="speciesName" accessibilityRole="header">
            {names.primary}
          </Text>
          <Text variant="latin" style={styles.latin}>
            {names.latin}
          </Text>
          {names.secondary && <Text variant="secondary">{names.secondary}</Text>}
        </View>
        {ring != null && <Ring label={t('journal.ring', { n: ring })} />}
      </View>
    </View>
  );
  return (
    <Page back layout="photo" aside={aside} level={level}>
      <View style={styles.body}>
        <Text variant="title">
          {mine.length ? t('species.yourSightings', { count: mine.length }) : t('species.notSeen')}
        </Text>
        {mine.length > 0 && <MySightings sightings={mine} />}
        {(rarest || onMap) && (
          <View style={styles.links}>
            {rarest && (
              <Button
                role="link"
                label={t('rarity.scoreWhy', {
                  score: rarest.rarity.score,
                  why: whyLine(
                    rarest.rarity,
                    rarestPlaces.get(rarest.sighting.countryId ?? ''),
                    rarestPlaces.get(rarest.rarity.homeId ?? ''),
                    t,
                  ),
                })}
                onPress={() => router.push({ pathname: '/stats', params: { view: 'rarities' } })}
              />
            )}
            {onMap && (
              <Button
                role="link"
                label={t('map.showOnMap')}
                onPress={() => router.push({ pathname: '/map', params: { species: id } })}
              />
            )}
          </View>
        )}
        <View style={styles.meta}>
          <Text variant="secondary" style={styles.flex}>
            {[taxon.orderSci, taxon.familySci].filter(Boolean).join(', ')}
          </Text>
          {taxon.iucn && <IucnBadge code={taxon.iucn} label={t('species.iucn')} />}
        </View>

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
                <Text variant="heading">{t(`species.sections.${key}`)}</Text>
                <MaterialIcons
                  name={isOpen ? 'expand-less' : 'expand-more'}
                  size={26}
                  color={theme.secondary}
                />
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

        <Text variant="heading" style={styles.subhead}>
          {t('species.sections.traits')}
        </Text>
        {numeric.length + textual.length === 0 ? (
          <Text variant="secondary">{t('common.notAvailable')}</Text>
        ) : (
          <View style={styles.traits}>
            <View style={styles.grid}>
              {[...numeric, ...textual].map((x) => (
                <View key={x.k} style={styles.trait}>
                  <Text variant="heading" style={styles.num}>
                    {x.v}
                  </Text>
                  <Text variant="caption">{t(`species.traits.${x.k}`)}</Text>
                </View>
              ))}
            </View>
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
    </Page>
  );
}

const styles = StyleSheet.create({
  aside: { flex: 1, padding: Platform.OS === 'web' ? 12 : 0 },
  names: {
    flexDirection: 'row',
    gap: space.m,
    alignItems: 'flex-start',
    paddingHorizontal: Platform.OS === 'web' ? space.m : 0,
    paddingBottom: space.m,
  },
  latin: { fontSize: 20, lineHeight: 28 },
  body: { gap: space.m },
  flex: { flex: 1 },
  meta: { flexDirection: 'row', alignItems: 'center', gap: space.m },
  sectionHead: {
    minHeight: 56,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  // Lines short enough to read.
  sectionBody: { gap: space.s, paddingBottom: space.l, maxWidth: 680 },
  links: { flexDirection: 'row', flexWrap: 'wrap', gap: space.s },
  link: { minHeight: minTouchTarget, justifyContent: 'center' },
  subhead: { marginTop: space.s },
  traits: { gap: space.m },
  grid: { flexDirection: 'row', flexWrap: 'wrap', columnGap: space.l, rowGap: space.m },
  trait: { flexGrow: 1, flexBasis: 150 },
  num: { fontVariant: ['tabular-nums'] },
});
