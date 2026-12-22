import { playEffect } from '@/features/sound/effects';
import { Image } from 'expo-image';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, ScrollView, StyleSheet, View } from 'react-native';

import { Button } from '@/ui/Button';
import { Text } from '@/ui/Text';
import { minTouchTarget, space } from '@/ui/tokens';

import { type PhotoDraft, pickPhoto } from './pickPhoto';
import { Pressable } from '@/ui/touch';

interface Props {
  photos: PhotoDraft[];
  /** Leave out to only show the photos. */
  onChange?: (update: (photos: PhotoDraft[]) => PhotoDraft[]) => void;
}

/** The user's own photos of a sighting, with buttons to add and remove when editable. */
export function PhotoStrip({ photos, onChange }: Props) {
  const { t } = useTranslation();
  const [problem, setProblem] = useState<'denied' | 'failed' | null>(null);

  const add = async (source: 'camera' | 'library') => {
    setProblem(null);
    try {
      const p = await pickPhoto(source);
      if (p === 'denied') setProblem('denied');
      else if (p) {
        onChange?.((list) => [...list, p]);
        playEffect('done');
      }
    } catch {
      setProblem('failed');
    }
  };

  return (
    <View style={styles.root}>
      {photos.length > 0 && (
        <ScrollView horizontal contentContainerStyle={styles.strip}>
          {photos.map((p, i) => (
            <View key={p.id ?? `${i}-${p.uri.length}`}>
              <Image
                source={{ uri: p.uri }}
                style={styles.photo}
                contentFit="cover"
                accessibilityLabel={t('photos.a11y', { n: i + 1 })}
              />
              {onChange && (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t('photos.removeA11y', { n: i + 1 })}
                  onPress={() => {
                    onChange((list) => list.filter((x) => x !== p));
                    playEffect('remove');
                  }}
                  style={styles.remove}
                >
                  <Text tone="action">{t('photos.remove')}</Text>
                </Pressable>
              )}
            </View>
          ))}
        </ScrollView>
      )}
      {onChange && (
        <View style={styles.actions}>
          {/* In a browser the file picker already offers the phone's camera. */}
          {Platform.OS !== 'web' && (
            <Button label={t('photos.take')} onPress={() => void add('camera')} />
          )}
          <Button label={t('photos.choose')} onPress={() => void add('library')} />
        </View>
      )}
      {problem && (
        <Text accessibilityRole="alert" accessibilityLiveRegion="polite">
          {t(`photos.${problem}`)}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: space.s },
  strip: { gap: space.s },
  photo: { width: 144, height: 108, borderRadius: 4 },
  remove: { minHeight: minTouchTarget, justifyContent: 'center' },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: space.s },
});
