import { playEffect } from '@/features/sound/effects';
import { usePathname } from 'expo-router';
import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useNotice } from '@/features/birds/useBirds';
import { Float } from '@/shell/Float';
import { Text } from '@/ui/Text';
import { useTheme } from '@/ui/theme';
import { space, themes } from '@/ui/tokens';

import { useDriveArrivals } from './autoSave';

/** Says for a moment that sightings came in from another device. Settings has its own line. */
export function DriveNotice() {
  const { t } = useTranslation();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const path = usePathname();
  const arrived = useDriveArrivals();
  const seen = useRef(arrived);
  // An object, so that the same count twice still restarts the timer.
  const [notice, setNotice] = useNotice<{ count: number }>();

  useEffect(() => {
    if (arrived > seen.current) {
      setNotice({ count: arrived - seen.current });
      playEffect('done');
    }
    seen.current = arrived;
  }, [arrived, setNotice]);

  if (path.startsWith('/settings')) return null;
  // The live region stays mounted: screen readers miss one that appears with its text in it.
  return (
    <Float>
      <View
        style={[styles.top, { top: insets.top + space.s }]}
        pointerEvents="none"
        accessibilityLiveRegion="polite"
        role="status"
      >
        {notice && (
          <View
            style={[
              styles.card,
              { backgroundColor: themes[theme.dark ? 'dark' : 'light'].surface },
            ]}
          >
            <Text>{t('backup.drive.arrived', notice)}</Text>
          </View>
        )}
      </View>
    </Float>
  );
}

const styles = StyleSheet.create({
  top: {
    position: 'absolute',
    left: 0,
    right: 0,
    zIndex: 1,
    alignItems: 'center',
    paddingHorizontal: space.m,
  },
  card: { maxWidth: 420, borderRadius: 24, paddingHorizontal: space.l, paddingVertical: space.s },
});
