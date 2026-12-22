import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import type { RarityLevel } from '@/domain/rarity/score';

import { MIN_BOTTOM } from './bottomInset';
import { Text } from './Text';
import { space } from './tokens';

export interface PageProps {
  title?: string;
  /** Reached from another page: it has a way back. On phones the title is then in the stack header. */
  back?: boolean;
  /** The smaller window on the web; above the rest on a phone. */
  aside?: ReactNode;
  /**
   * `flow` scrolls as a whole, `list` holds something that scrolls by itself, `whole` is filled to
   * the edge (a map).
   */
  kind?: 'flow' | 'list' | 'whole';
  /** How the windows are laid out on the web. */
  layout?: 'photo' | 'story';
  /** The height of the sky behind the page. Null: the page moves the sky itself. */
  level?: RarityLevel | null;
  children: ReactNode;
}

/** Space between the edge of a page and what is on it. The web windows bring their own. */
export const GUTTER = space.m;

/** A page: on a phone one column, on the web one or two glass windows in front of the sky. */
export function Page({ title, back = false, aside, kind = 'flow', children }: PageProps) {
  const top = (
    <>
      {title != null && !back && (
        <Text variant="title" accessibilityRole="header">
          {title}
        </Text>
      )}
      {aside}
    </>
  );
  return (
    <SafeAreaView
      style={[styles.root, back && kind === 'list' && styles.low]}
      edges={back ? { bottom: 'maximum' } : ['top']}
    >
      {kind === 'flow' ? (
        <ScrollView contentContainerStyle={styles.flow} keyboardShouldPersistTaps="handled">
          {top}
          {children}
        </ScrollView>
      ) : (
        <>
          <View style={styles.top}>{top}</View>
          <View style={styles.rest}>{children}</View>
        </>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  low: { paddingBottom: MIN_BOTTOM },
  flow: { padding: GUTTER, paddingBottom: GUTTER + MIN_BOTTOM, gap: space.m },
  top: { paddingHorizontal: GUTTER, paddingTop: space.s, gap: space.s },
  rest: { flex: 1 },
});
