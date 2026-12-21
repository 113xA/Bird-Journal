import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useJournal, useReference } from '@/db/DataProvider';
import { getRegion, getTaxon } from '@/db/reference/queries';
import { isDated, UNDATED } from '@/domain/lifelist/lifelist';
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
import { ConfirmSighting, type SightingDraft } from '@/features/observe/ConfirmSighting';
import type { LocationState } from '@/features/observe/useLocation';
import { MIN_BOTTOM } from '@/ui/bottomInset';
import { Button } from '@/ui/Button';
import { Text } from '@/ui/Text';
import { space } from '@/ui/tokens';
import { useAsync } from '@/ui/useAsync';

import { editedAt, wallClock } from './editedAt';

const leave = () => (router.canGoBack() ? router.back() : router.replace('/'));

/** One sighting: change its details and photos, or delete it. Species and position stay. */
export function SightingScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, i18n } = useTranslation();
  const lang = i18n.language as Lang;
  const ref = useReference();
  const journal = useJournal();
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const [asking, setAsking] = useState(false);

  const data = useAsync(async () => {
    const [o] = await observationById(journal, id);
    if (!o) return null;
    const placeId = o.admin2Id ?? o.admin1Id ?? o.countryId;
    const [taxon, place, photos, sites] = await Promise.all([
      o.taxonId ? getTaxon(ref, o.taxonId) : null,
      placeId ? getRegion(ref, placeId) : null,
      photosOf(journal, [id]),
      activeSites(journal),
    ]);
    return { o, taxon, place, photos, site: sites.find((s) => s.id === o.siteId) ?? null };
  }, [journal, ref, id]);

  if (data.status === 'loading') return <Text style={styles.pad}>{t('common.loading')}</Text>;
  if (data.status === 'error' || !data.value?.taxon)
    return <Text style={styles.pad}>{t('sighting.notFound')}</Text>;
  const { o, taxon, place, photos, site } = data.value;

  const pos = o.lat != null && o.lon != null ? { lat: o.lat, lon: o.lon } : null;
  const location: LocationState = pos
    ? { status: 'ready', fix: { ...pos, accuracyM: o.accuracyM } }
    : { status: 'unavailable' };

  const run = async (work: () => Promise<void>) => {
    setSaving(true);
    setFailed(false);
    try {
      await work();
      leave();
    } catch {
      setFailed(true);
      setSaving(false);
    }
  };

  const save = (d: SightingDraft) =>
    run(async () => {
      const sameSite = d.siteName.trim() === (site?.name ?? '');
      // An imported "present" without a number stays that way unless the count was changed.
      const count = o.count == null && d.count === 1 ? null : d.count;
      await updateObservation(journal, id, {
        observedAt: d.observedAt ? editedAt(o.observedAt, d.observedAt) : UNDATED,
        count,
        ...(count != null && { countPresent: false }),
        certainty: d.certainty,
        heardOnly: d.heardOnly,
        isEscape: d.isEscape,
        notes: d.notes.trim() || null,
        siteId: sameSite ? o.siteId : await siteFor(journal, d.siteName, pos),
      });
      // Last, so that a retry after a failure cannot add the new photos twice.
      await savePhotos(journal, id, d.photos);
    });

  const remove = async () => {
    await softDelete(journal, id);
    await savePhotos(journal, id, []);
  };

  return (
    <SafeAreaView style={styles.root} edges={{ bottom: 'maximum' }}>
      {failed && (
        <Text accessibilityRole="alert" style={styles.pad}>
          {t('sighting.failed')}
        </Text>
      )}
      <ConfirmSighting
        taxon={taxon}
        location={location}
        placeName={place ? (lang === 'fr' ? place.nameFr : place.nameEn) : null}
        siteName={site?.name ?? null}
        initial={{
          observedAt: isDated(o) ? wallClock(o.observedAt) : null,
          count: o.count ?? 1,
          certainty: o.certainty,
          heardOnly: o.heardOnly,
          isEscape: o.isEscape,
          notes: o.notes ?? '',
          siteName: site?.name ?? '',
          photos: photos.map((p) => ({
            id: p.id,
            uri: p.uri,
            width: p.width ?? 0,
            height: p.height ?? 0,
          })),
        }}
        saving={saving}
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
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, paddingBottom: MIN_BOTTOM },
  pad: { padding: space.m },
  ask: { gap: space.s },
  row: { flexDirection: 'row', gap: space.s },
});
