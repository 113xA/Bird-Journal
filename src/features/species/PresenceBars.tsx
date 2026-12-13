import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { Text } from '@/ui/Text';
import { useTheme } from '@/ui/theme';
import { space } from '@/ui/tokens';

/** Twelve bars, one per month, height = share of the peak month. */
export function PresenceBars({ values, regionName }: { values: number[]; regionName: string }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const months = t('monthsShort', { returnObjects: true }) as string[];
  const full = t('months', { returnObjects: true }) as string[];
  return (
    <View style={styles.root}>
      <Text variant="secondary">{t('species.presence', { region: regionName })}</Text>
      <View style={styles.bars}>
        {values.map((v, i) => (
          <View key={i} style={styles.col} accessible accessibilityLabel={`${full[i]}: ${v}%`}>
            <View style={styles.track}>
              <View
                style={{
                  height: `${Math.max(v, 2)}%`,
                  backgroundColor: theme.action,
                  opacity: v ? 1 : 0.2,
                }}
              />
            </View>
            <Text variant="caption">{months[i]}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: space.s },
  bars: { flexDirection: 'row', gap: 4 },
  col: { flex: 1, alignItems: 'center', gap: 2 },
  track: { height: 48, width: '100%', justifyContent: 'flex-end' },
});
