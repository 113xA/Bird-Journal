import { playEffect } from '@/features/sound/effects';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useJournal, useReference } from '@/db/DataProvider';
import { listCountries } from '@/db/reference/birdList';
import { getRegion, getTaxon } from '@/db/reference/queries';
import type { Region, TaxonSummary } from '@/db/reference/types';
import type { RegionLevels } from '@/domain/geo/levels';
import { isDated, UNDATED } from '@/domain/lifelist/lifelist';
import { siteAt } from '@/domain/sites/sites';
import { CountryPicker } from '@/features/birds/CountryPicker';
import type { Lang } from '@/i18n';
import {
  activeSites,
  observationById,
  photosOf,
  savePhotos,
  siteFor,
  softDelete,
  updateObservation,
} from '@/features/journal/repo';
import { BirdPicker } from '@/features/observe/BirdPicker';
import { ConfirmSighting, type SightingDraft } from '@/features/observe/ConfirmSighting';
import { currentFix, type Fix, type LocationState } from '@/features/observe/useLocation';
import { Button } from '@/ui/Button';
import { Page } from '@/ui/Page';
import { Text } from '@/ui/Text';
import { space } from '@/ui/tokens';
import { useAsync } from '@/ui/useAsync';

import { editedAt, wallClock } from './editedAt';
import { levelsOf } from './place';

const leave = () => (router.canGoBack() ? router.back() : router.replace('/'));

/** Where a sighting was: where it was saved, or where the reader says it was after all. */
interface Place {
  pos: Fix | null;
  siteId: string | null;
  siteName: string;
  name: string | null;
  /** Only for another place than the one saved. */
  levels?: RegionLevels;
}
const HERE = 'here';
const SITE = 'site:';

/** One sighting: put any of it right, the bird and the place too, or delete it. */
export function SightingScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, i18n } = useTranslation();
  const lang = i18n.language as Lang;
  const ref = useReference();
  const journal = useJournal();
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const [asking, setAsking] = useState(false);
  const [picking, setPicking] = useState<'bird' | 'place' | null>(null);
  const [otherBird, setOtherBird] = useState<TaxonSummary | null>(null);
  const [otherPlace, setOtherPlace] = useState<Place | null>(null);
  const [locating, setLocating] = useState(false);
  const [noFix, setNoFix] = useState(false);

  const data = useAsync(async () => {
    const [o] = await observationById(journal, id);
    if (!o) return null;
    const placeId = o.admin2Id ?? o.admin1Id ?? o.countryId;
    const [taxon, region, photos, sites, countries] = await Promise.all([
      o.taxonId ? getTaxon(ref, o.taxonId) : null,
      placeId ? getRegion(ref, placeId) : null,
      photosOf(journal, [id]),
      activeSites(journal),
      listCountries(ref),
    ]);
    return { o, taxon, region, photos, sites, countries };
  }, [journal, ref, id]);

  if (data.status === 'loading') return <Text style={styles.pad}>{t('common.loading')}</Text>;
  if (data.status === 'error' || !data.value?.taxon)
    return <Text style={styles.pad}>{t('sighting.notFound')}</Text>;
  const { o, region, photos, sites, countries } = data.value;
  const taxon = otherBird ?? data.value.taxon;
  const nameOf = (r: Pick<Region, 'nameFr' | 'nameEn'>) => (lang === 'fr' ? r.nameFr : r.nameEn);

  const place: Place = otherPlace ?? {
    pos: o.lat != null && o.lon != null ? { lat: o.lat, lon: o.lon, accuracyM: o.accuracyM } : null,
    siteId: o.siteId,
    siteName: sites.find((s) => s.id === o.siteId)?.name ?? '',
    name: region && nameOf(region),
  };
  const location: LocationState = locating
    ? { status: 'locating', fix: null }
    : place.pos
      ? { status: 'ready', fix: place.pos }
      : { status: 'unavailable' };

  const places: [string, string][] = [
    [HERE, t('sighting.here')],
    ...sites.map((s): [string, string] => [SITE + s.id, s.name]),
    ...countries
      .map((c): [string, string] => [c.id, nameOf(c)])
      .sort((a, b) => a[1].localeCompare(b[1], lang)),
  ];
  const movePlace = async (choice: string | null) => {
    setPicking(null);
    setNoFix(false);
    setLocating(true);
    try {
      const site = sites.find((s) => SITE + s.id === choice);
      const pos =
        choice === HERE
          ? await currentFix()
          : site
            ? { lat: site.lat, lon: site.lon, accuracyM: null }
            : null;
      if (choice === HERE && !pos) return setNoFix(true);
      const levels = await levelsOf(ref, pos, pos ? null : choice);
      const id = levels.admin2Id ?? levels.admin1Id ?? levels.countryId;
      const at = id ? await getRegion(ref, id) : null;
      const near = site ?? (pos && siteAt(sites, pos));
      setOtherPlace({
        pos,
        siteId: near?.id ?? null,
        siteName: near?.name ?? '',
        name: at ? nameOf(at) : null,
        levels,
      });
    } catch {
      setNoFix(true);
    } finally {
      setLocating(false);
    }
  };

  const run = async (work: () => Promise<void>) => {
    setSaving(true);
    setFailed(false);
    try {
      await work();
      leave();
    } catch {
      setFailed(true);
      playEffect('fail');
      setSaving(false);
    }
  };

  const save = (d: SightingDraft) =>
    run(async () => {
      const sameSite = d.siteName.trim() === place.siteName;
      await updateObservation(journal, id, {
        observedAt: d.observedAt ? editedAt(o.observedAt, d.observedAt) : UNDATED,
        certainty: d.certainty,
        heardOnly: d.heardOnly,
        isEscape: d.isEscape,
        notes: d.notes.trim() || null,
        siteId: sameSite ? place.siteId : await siteFor(journal, d.siteName, place.pos),
        ...(otherBird && { taxonId: otherBird.id }),
        ...(place.levels && {
          ...place.levels,
          lat: place.pos?.lat ?? null,
          lon: place.pos?.lon ?? null,
          accuracyM: place.pos?.accuracyM ?? null,
        }),
      });
      // Last, so that a retry after a failure cannot add the new photos twice.
      await savePhotos(journal, id, d.photos);
      playEffect('done');
    });

  const remove = async () => {
    await softDelete(journal, id);
    await savePhotos(journal, id, []);
    playEffect('remove');
  };

  return (
    <Page back title={t('sighting.title')} kind="whole">
      {failed && (
        <Text accessibilityRole="alert" style={styles.pad}>
          {t('sighting.failed')}
        </Text>
      )}
      {noFix && (
        <Text accessibilityRole="alert" style={styles.pad}>
          {t('sighting.noFix')}
        </Text>
      )}
      {picking === 'bird' && (
        <BirdPicker
          title={t('sighting.changeBird')}
          regionId={o.countryId}
          onPick={(bird) => {
            setOtherBird(bird);
            setPicking(null);
          }}
          onClose={() => setPicking(null)}
        />
      )}
      {picking === 'place' && (
        <CountryPicker
          countries={places}
          hint={t('sighting.searchPlace')}
          none={t('sighting.nowhere')}
          onPick={(choice) => void movePlace(choice)}
          onClose={() => setPicking(null)}
        />
      )}
      <ConfirmSighting
        taxon={taxon}
        location={location}
        onChangeBird={() => setPicking('bird')}
        onChangePlace={() => setPicking('place')}
        placeName={place.name}
        siteName={place.siteName}
        initial={{
          observedAt: isDated(o) ? wallClock(o.observedAt) : null,
          certainty: o.certainty,
          heardOnly: o.heardOnly,
          isEscape: o.isEscape,
          notes: o.notes ?? '',
          siteName: place.siteName,
          photos: photos.map((p) => ({
            id: p.id,
            uri: p.uri,
            width: p.width ?? 0,
            height: p.height ?? 0,
          })),
        }}
        saving={saving || locating}
        onSave={save}
        footer={
          asking ? (
            <View style={styles.ask}>
              <Text accessibilityLiveRegion="polite">{t('sighting.deleteAsk')}</Text>
              <View style={styles.row}>
                <Button
                  primary
                  disabled={saving}
                  label={t('sighting.delete')}
                  onPress={() => void run(remove)}
                />
                <Button label={t('sighting.keep')} onPress={() => setAsking(false)} />
              </View>
            </View>
          ) : (
            <View style={styles.row}>
              <Button label={t('sighting.delete')} onPress={() => setAsking(true)} />
            </View>
          )
        }
      />
    </Page>
  );
}

const styles = StyleSheet.create({
  pad: { padding: space.m },
  ask: { gap: space.s },
  row: { flexDirection: 'row', gap: space.s },
});
