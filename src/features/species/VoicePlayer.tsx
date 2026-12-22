import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, StyleSheet, View } from 'react-native';

import type { Media } from '@/db/reference/types';
import { setListening } from '@/features/sound/session';
import { Text } from '@/ui/Text';
import { useTheme } from '@/ui/theme';
import { minTouchTarget, space } from '@/ui/tokens';
import { Pressable } from '@/ui/touch';

/** One xeno-canto recording, streamed. Recordist and license always shown. */
export function VoicePlayer({ media }: { media: Media }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const player = useAudioPlayer({ uri: media.url });
  const status = useAudioPlayerStatus(player);
  const { playing } = status;
  useEffect(() => {
    if (playing) return () => setListening(false);
  }, [playing]);
  const toggle = () => {
    if (status.playing) player.pause();
    else {
      if (status.didJustFinish || (status.duration > 0 && status.currentTime >= status.duration)) {
        void player.seekTo(0);
      }
      setListening(true);
      player.play();
    }
  };
  const label = t(media.role === 'call' ? 'species.call' : 'species.song');
  return (
    <View style={styles.row}>
      <Pressable
        onPress={toggle}
        accessibilityRole="button"
        accessibilityLabel={label}
        style={[styles.play, { borderColor: theme.action }]}
      >
        <MaterialIcons
          name={status.playing ? 'pause' : 'play-arrow'}
          size={28}
          color={theme.action}
        />
      </Pressable>
      <View style={styles.text}>
        <Text weight="medium">{label}</Text>
        <Pressable
          onPress={() => Linking.openURL(media.sourceUrl)}
          accessibilityRole="link"
          style={styles.credit}
        >
          <Text variant="caption">
            {t('species.recordedBy', {
              author: media.author ?? t('common.notAvailable'),
              license: media.license,
            })}
            {media.isNc ? ` · ${t('species.nonCommercial')}` : ''}
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.m },
  play: {
    width: minTouchTarget,
    height: minTouchTarget,
    borderRadius: minTouchTarget / 2,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: { flex: 1 },
  credit: { minHeight: minTouchTarget, justifyContent: 'center' },
});
