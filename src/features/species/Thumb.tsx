import { Image } from 'expo-image';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { useReference } from '@/db/DataProvider';
import { thumbUri } from '@/db/reference/profile';
import { useTheme } from '@/ui/theme';
import { radius } from '@/ui/tokens';
import { useAsync } from '@/ui/useAsync';

const SIZE = 64;

export function Thumb({ taxonId }: { taxonId: string }) {
  const db = useReference();
  const theme = useTheme();
  const uri = useAsync(() => thumbUri(db, taxonId), [db, taxonId]);
  const src = uri.status === 'ready' ? uri.value : null;
  // Web builds guess /data/thumbs/<id>.jpg; a missing file falls back to the placeholder.
  const [failed, setFailed] = useState<string | null>(null);
  return src && src !== failed ? (
    <Image
      source={{ uri: src }}
      style={styles.img}
      contentFit="cover"
      accessibilityIgnoresInvertColors
      onError={() => setFailed(src)}
    />
  ) : (
    <View style={[styles.img, { backgroundColor: theme.hairline }]} />
  );
}

const styles = StyleSheet.create({
  img: { width: SIZE, height: SIZE, borderRadius: radius.photo },
});
