import { Image } from 'expo-image';
import { StyleSheet, View } from 'react-native';

import { useReference } from '@/db/DataProvider';
import { thumbUri } from '@/db/reference/profile';
import { useTheme } from '@/ui/theme';
import { useAsync } from '@/ui/useAsync';

const SIZE = 56;

export function Thumb({ taxonId }: { taxonId: string }) {
  const db = useReference();
  const theme = useTheme();
  const uri = useAsync(() => thumbUri(db, taxonId), [db, taxonId]);
  const src = uri.status === 'ready' ? uri.value : null;
  return src ? (
    <Image
      source={{ uri: src }}
      style={styles.img}
      contentFit="cover"
      accessibilityIgnoresInvertColors
    />
  ) : (
    <View style={[styles.img, { backgroundColor: theme.hairline, opacity: 0.25 }]} />
  );
}

const styles = StyleSheet.create({ img: { width: SIZE, height: SIZE, borderRadius: 4 } });
