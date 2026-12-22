import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { router, useFocusEffect } from 'expo-router';
import { type ReactNode, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, View } from 'react-native';

import type { RarityLevel } from '@/domain/rarity/score';
import { useShell } from '@/shell/context';

import { Text } from './Text';
import { useTheme } from './theme';
import { minTouchTarget, space } from './tokens';
import { Pressable } from '@/ui/touch';

export interface PageProps {
  title?: string;
  /** Reached from another page: it has a way back. */
  back?: boolean;
  /** The smaller window on the web; above the rest on a phone. */
  aside?: ReactNode;
  /**
   * `flow` scrolls as a whole, `list` holds something that scrolls by itself, `whole` is filled to
   * the edge (a map).
   */
  kind?: 'flow' | 'list' | 'whole';
  /** `photo`: the aside is a photo. `story`: one narrow window on the web. */
  layout?: 'photo' | 'story';
  /** The height of the sky behind the page. Null: the page moves the sky itself. */
  level?: RarityLevel | null;
  children: ReactNode;
}

/** Space between the edge of a page and what is on it. The web windows bring their own. */
export const GUTTER = space.m;

/** A page: on a phone one column, on the web one or two glass windows in front of the sky. */
export function Page({
  title,
  back = false,
  aside,
  kind = 'flow',
  layout,
  level = 'common',
  children,
}: PageProps) {
  const { t } = useTranslation();
  const theme = useTheme();
  const { setLevel } = useShell();
  useFocusEffect(
    useCallback(() => {
      if (level) setLevel(level);
    }, [level, setLevel]),
  );

  const over = back && title == null;
  const button = back && (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('common.back')}
      onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
      style={[
        styles.back,
        { backgroundColor: over ? theme.surface : theme.well },
        over && styles.over,
      ]}
    >
      <MaterialIcons name="arrow-back" size={22} color={theme.ink} />
    </Pressable>
  );
  const top = (
    <>
      {title != null && (
        <View style={styles.head}>
          {button}
          <Text variant="title" accessibilityRole="header" style={styles.title}>
            {title}
          </Text>
        </View>
      )}
      {aside}
    </>
  );
  return (
    <View style={styles.root}>
      {kind === 'flow' ? (
        <ScrollView
          contentContainerStyle={[styles.flow, layout === 'photo' && styles.photo]}
          keyboardShouldPersistTaps="handled"
        >
          {top}
          {children}
        </ScrollView>
      ) : (
        <>
          <View style={styles.top}>{top}</View>
          <View style={styles.rest}>{children}</View>
        </>
      )}
      {over && button}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  flow: { padding: GUTTER, paddingBottom: space.xl, gap: space.m },
  // The photo follows the corners of the window.
  photo: { paddingTop: 10 },
  top: { paddingHorizontal: GUTTER, paddingTop: GUTTER, gap: space.s },
  rest: { flex: 1 },
  head: { flexDirection: 'row', alignItems: 'center', gap: space.s },
  title: { flex: 1 },
  back: {
    width: minTouchTarget,
    height: minTouchTarget,
    borderRadius: minTouchTarget / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  over: { position: 'absolute', top: space.m, left: space.m },
});
