import { playEffect } from '@/features/sound/effects';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { Text } from '@/ui/Text';
import { useTheme } from '@/ui/theme';
import { minTouchTarget, space } from '@/ui/tokens';
import { latestValue, useAsync } from '@/ui/useAsync';

import { isManifest, MAPS_SITE, type PackInfo } from './manifest';
import { downloadPack, type InstalledPack, installedPacks, removePack } from './packs.web';
import { Pressable } from '@/ui/touch';

type Row = { pack: PackInfo; installed: InstalledPack | undefined };

/** Settings > Offline maps (web): download or remove detailed area packs. */
export function OfflineMapsSection() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language.startsWith('en') ? 'en' : 'fr';
  const theme = useTheme();
  const [version, setVersion] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState<{ id: string; fraction: number } | null>(null);
  const list = useAsync(async (): Promise<Row[]> => {
    const res = await fetch(`${MAPS_SITE}/manifest.json`, { cache: 'no-cache' });
    const json: unknown = await res.json();
    if (!isManifest(json)) throw new Error('manifest');
    const have = await installedPacks();
    return json.packs.map((pack) => ({ pack, installed: have.find((h) => h.id === pack.id) }));
  }, [version]);
  const rows = latestValue(list);
  const refresh = () => {
    setError(null);
    setVersion((v) => v + 1);
  };

  const download = async (pack: PackInfo) => {
    setProgress({ id: pack.id, fraction: 0 });
    try {
      await downloadPack(pack, (fraction) => setProgress({ id: pack.id, fraction }));
      playEffect('done');
    } catch {
      setError(t('offlineMaps.failed', { name: pack.name[lang] }));
      playEffect('fail');
    }
    setProgress(null);
    refresh();
  };
  const remove = async (pack: PackInfo) => {
    await removePack(pack.id);
    playEffect('remove');
    refresh();
  };

  const mb = (bytes: number) => Math.max(1, Math.round(bytes / 1e6));
  return (
    <View style={styles.section}>
      <Text variant="heading" accessibilityRole="header">
        {t('offlineMaps.title')}
      </Text>
      <Text variant="secondary">{t('offlineMaps.intro')}</Text>
      {rows?.length === 0 && <Text variant="secondary">{t('offlineMaps.none')}</Text>}
      {rows?.map(({ pack, installed }) => {
        const busy = progress?.id === pack.id;
        const outdated = installed && installed.build !== pack.build;
        const status = busy
          ? t('offlineMaps.downloading', { percent: Math.round(progress.fraction * 100) })
          : installed
            ? outdated
              ? t('offlineMaps.updateAvailable')
              : t('offlineMaps.installed')
            : t('offlineMaps.size', { mb: mb(pack.bytes) });
        return (
          <View key={pack.id} style={styles.row}>
            <View style={styles.flex}>
              <Text weight="medium">{pack.name[lang]}</Text>
              <Text variant="secondary" accessibilityLiveRegion={busy ? 'polite' : 'none'}>
                {status}
              </Text>
            </View>
            {!busy && (!installed || outdated) && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('offlineMaps.downloadA11y', { name: pack.name[lang] })}
                disabled={progress != null}
                onPress={() => void download(pack)}
                style={[styles.btn, progress != null && styles.disabled]}
              >
                <Text tone="action" weight="bold">
                  {outdated ? t('offlineMaps.update') : t('offlineMaps.download')}
                </Text>
              </Pressable>
            )}
            {!busy && installed && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('offlineMaps.removeA11y', { name: pack.name[lang] })}
                onPress={() => void remove(pack)}
                style={styles.btn}
              >
                <Text style={{ color: theme.secondary }} weight="bold">
                  {t('offlineMaps.remove')}
                </Text>
              </Pressable>
            )}
          </View>
        );
      })}
      {list.status === 'error' && !error && (
        <Text accessibilityRole="alert">{t('offlineMaps.unavailable')}</Text>
      )}
      {error && (
        <Text accessibilityRole="alert" accessibilityLiveRegion="polite">
          {error}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: space.s },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.s, minHeight: minTouchTarget },
  flex: { flex: 1 },
  btn: { minHeight: minTouchTarget, justifyContent: 'center', paddingHorizontal: space.s },
  disabled: { opacity: 0.5 },
});
