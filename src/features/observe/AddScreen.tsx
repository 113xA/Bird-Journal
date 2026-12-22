import { playEffect } from '@/features/sound/effects';
import { useLiveQuery } from '@/db/useLiveQuery';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, StyleSheet, View } from 'react-native';

import { useJournal, useReference } from '@/db/DataProvider';
import { locate } from '@/db/reference/locate';
import { loadProfile } from '@/db/reference/profile';
import { getRegion, getTaxon, subspeciesOf } from '@/db/reference/queries';
import type { TaxonSummary } from '@/db/reference/types';
import type { RegionLevels } from '@/domain/geo/levels';
import { siteAt } from '@/domain/sites/sites';
import { isLifer, type TaxonRank } from '@/domain/lifelist/lifelist';
import type { Lang } from '@/i18n';
import { requestPersistentStorage } from '@/features/backup/files';
import {
  activeSites,
  addObservation,
  localIso,
  observationsOf,
  savePhotos,
  siteFor,
  softDelete,
} from '@/features/journal/repo';
import { toSighting, useLifeList } from '@/features/journal/useLifeList';
import { Hero } from '@/features/species/Hero';
import { displayNames } from '@/features/species/names';
import { Ring } from '@/ui/Ring';
import { GUTTER, Page } from '@/ui/Page';
import { Text } from '@/ui/Text';
import { space } from '@/ui/tokens';
import { latestValue, useAsync } from '@/ui/useAsync';

import { ConfirmSighting, type SightingDraft } from './ConfirmSighting';
import { SpeciesPicker } from './SpeciesPicker';
import { fixOf, useCurrentLocation } from './useLocation';

const NO_REGIONS: RegionLevels = {
  continentId: null,
  countryId: null,
  admin1Id: null,
  admin2Id: null,
};

export function AddScreen() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language as Lang;
  const ref = useReference();
  const journal = useJournal();
  const location = useCurrentLocation();
  const fix = fixOf(location);
  const [taxon, setTaxon] = useState<TaxonSummary | null>(null);
  // "More details" in the bird list opens this form with the species chosen.
  const params = useLocalSearchParams<{ taxon?: string }>();
  useEffect(() => {
    if (!params.taxon) return;
    let live = true;
    void getTaxon(ref, params.taxon).then((found) => live && found && setTaxon(found));
    return () => {
      live = false;
    };
  }, [ref, params.taxon]);
  const [saving, setSaving] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);
  const [done, setDone] = useState<{ name: string; lifer: boolean; speciesId: string } | null>(
    null,
  );
  const { list } = useLifeList();
  const { data: sites } = useLiveQuery(activeSites(journal));
  const knownSite = fix ? siteAt(sites, fix) : null;
  const ring = done ? list.find((e) => e.speciesId === done.speciesId)?.ring : undefined;

  // Rounded so small GPS jitter does not re-run the lookup.
  const key = fix ? `${fix.lat.toFixed(3)},${fix.lon.toFixed(3)}` : null;
  const regions = useAsync(
    async () => (fix ? locate(ref, fix.lat, fix.lon) : NO_REGIONS),
    [ref, key],
  );
  const levels = regions.status === 'ready' ? regions.value : NO_REGIONS;
  const placeId = levels.admin2Id ?? levels.admin1Id ?? levels.countryId;
  const place = useAsync(async () => (placeId ? getRegion(ref, placeId) : null), [ref, placeId]);
  const placeName =
    place.status === 'ready' && place.value
      ? lang === 'fr'
        ? place.value.nameFr
        : place.value.nameEn
      : null;

  useEffect(() => {
    if (!done) return;
    const close = () => (router.canGoBack() ? router.back() : router.replace('/'));
    const id = setTimeout(close, done.lifer ? 1800 : 900);
    return () => clearTimeout(id);
  }, [done]);

  const save = async (d: SightingDraft) => {
    if (!taxon) return;
    setSaving(true);
    setSaveFailed(false);
    try {
      const speciesId = taxon.rank === 'subspecies' && taxon.parentId ? taxon.parentId : taxon.id;
      const subspecies = await subspeciesOf(ref, speciesId);
      const related = [speciesId, ...subspecies.map((s) => s.id)];
      const previous = (await observationsOf(journal, related)).map(toSighting);
      const observedAt = localIso(d.observedAt ?? new Date());
      const today = observedAt.slice(0, 10) === localIso(new Date()).slice(0, 10);
      // A bird from another day was not seen where you are now, unless you name the site.
      const here = today || d.siteName !== (knownSite?.name ?? '') ? fix : null;
      // Region ids must come from the fix being saved: `regions` is only reused when it
      // settled for this fix's rounded key (useAsync reads as loading otherwise).
      const savedLevels = !fix
        ? NO_REGIONS
        : regions.status === 'ready'
          ? regions.value
          : await locate(ref, fix.lat, fix.lon).catch(() => NO_REGIONS);
      void requestPersistentStorage();
      const id = await addObservation(journal, {
        taxonId: taxon.id,
        observedAt,
        lat: here?.lat ?? null,
        lon: here?.lon ?? null,
        accuracyM: here?.accuracyM ?? null,
        ...savedLevels,
        ...(!here && { admin1Id: null, admin2Id: null }),
        siteId: await siteFor(journal, d.siteName, here),
        count: null,
        countPresent: true,
        certainty: d.certainty,
        heardOnly: d.heardOnly,
        isEscape: d.isEscape,
        notes: d.notes.trim() || null,
      });
      // All or nothing, so a retry does not add the sighting twice.
      await savePhotos(journal, id, d.photos).catch(async (e: unknown) => {
        await softDelete(journal, id);
        throw e;
      });
      // `previous` holds the species and all its subspecies, so every one must resolve.
      const ranks = new Map<string, TaxonRank>([
        [speciesId, { rank: 'species', parentId: null }],
        ...subspecies.map((s): [string, TaxonRank] => [
          s.id,
          { rank: 'subspecies', parentId: speciesId },
        ]),
        [taxon.id, taxon],
      ]);
      const lookup = (tid: string) => ranks.get(tid);
      const sighting = {
        id,
        taxonId: taxon.id,
        observedAt,
        certainty: d.certainty,
        isEscape: d.isEscape,
        deletedAt: null,
      };
      playEffect('add');
      setDone({
        name: displayNames(taxon, lang).primary,
        lifer: isLifer(sighting, previous, lookup),
        speciesId,
      });
    } catch {
      // Keep the draft on screen so the user can retry.
      setSaveFailed(true);
      playEffect('fail');
    } finally {
      setSaving(false);
    }
  };

  // On a computer there is room for the bird next to what is written about it.
  const photo = latestValue(
    useAsync(async () => {
      if (Platform.OS !== 'web' || !taxon) return undefined;
      const taxonId = taxon.rank === 'subspecies' && taxon.parentId ? taxon.parentId : taxon.id;
      const { media } = await loadProfile(ref, taxonId);
      return { taxonId, media: media.find((m) => m.kind === 'image' && m.role === 'hero') };
    }, [ref, taxon]),
  );

  if (done) {
    return (
      <Page>
        <View style={styles.done} accessibilityLiveRegion="polite">
          {done.lifer && ring != null && <Ring label={t('journal.ring', { n: ring })} isNew />}
          <Text variant="title">
            {t(done.lifer ? 'add.savedLifer' : 'add.saved', { name: done.name })}
          </Text>
        </View>
      </Page>
    );
  }
  return (
    <Page
      back
      title={photo ? undefined : t('tabs.add')}
      kind={taxon ? 'whole' : 'list'}
      layout={photo ? 'photo' : undefined}
      aside={
        photo && (
          <View style={styles.photo}>
            <Hero taxonId={photo.taxonId} media={photo.media} />
          </View>
        )
      }
    >
      {taxon && saveFailed && (
        <Text accessibilityLiveRegion="assertive" accessibilityRole="alert" style={styles.error}>
          {t('add.saveFailed')}
        </Text>
      )}
      {taxon ? (
        <ConfirmSighting
          taxon={taxon}
          location={location}
          placeName={placeName}
          siteName={knownSite?.name ?? null}
          saving={saving}
          onSave={save}
        />
      ) : (
        <SpeciesPicker regionId={levels.countryId} onPick={setTaxon} />
      )}
    </Page>
  );
}

const styles = StyleSheet.create({
  photo: { flex: 1, padding: 12 },
  done: { paddingVertical: 120, gap: space.m, alignItems: 'center' },
  error: { paddingHorizontal: GUTTER, paddingTop: space.m },
});
