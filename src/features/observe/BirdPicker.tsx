import { useTranslation } from 'react-i18next';
import { Modal, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import type { TaxonSummary } from '@/db/reference/types';
import { useOpenSound } from '@/features/sound/useOpenSound';
import { Text } from '@/ui/Text';
import { useTheme } from '@/ui/theme';
import { minTouchTarget, space } from '@/ui/tokens';
import { Pressable } from '@/ui/touch';

import { SpeciesPicker } from './SpeciesPicker';

interface Props {
  title: string;
  /** Where the birds to begin with are likely. */
  regionId?: string | null;
  initialQuery?: string;
  onPick: (taxon: TaxonSummary) => void;
  onClose: () => void;
}

/** Full-screen search for one bird. */
export function BirdPicker({ title, regionId = null, initialQuery, onPick, onClose }: Props) {
  useOpenSound();
  const { t } = useTranslation();
  const theme = useTheme();
  return (
    <Modal visible animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={[styles.fill, { backgroundColor: theme.surface }]}>
        <View style={styles.head}>
          <Text weight="bold" style={styles.fill} accessibilityRole="header">
            {title}
          </Text>
          <Pressable onPress={onClose} accessibilityRole="button" style={styles.close}>
            <Text tone="action" weight="bold">
              {t('common.cancel')}
            </Text>
          </Pressable>
        </View>
        <SpeciesPicker regionId={regionId} initialQuery={initialQuery} onPick={onPick} />
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  head: { flexDirection: 'row', alignItems: 'center', padding: space.m, gap: space.m },
  close: { minHeight: minTouchTarget, justifyContent: 'center', paddingHorizontal: space.s },
});
