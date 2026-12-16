import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, Pressable, StyleSheet, TextInput, View } from 'react-native';

import { useReference } from '@/db/DataProvider';
import { likelySpecies, searchTaxa } from '@/db/reference/queries';
import type { TaxonSummary } from '@/db/reference/types';
import type { Lang } from '@/i18n';
import { displayNames } from '@/features/species/names';
import { Thumb } from '@/features/species/Thumb';
import { Hairline } from '@/ui/Hairline';
import { Text } from '@/ui/Text';
import { fonts, useTheme } from '@/ui/theme';
import { space, typeScale } from '@/ui/tokens';
import { latestValue, useAsync } from '@/ui/useAsync';

interface Props {
  regionId: string | null;
  onPick: (t: TaxonSummary) => void;
  initialQuery?: string;
}

/** Step 1 of the add flow: type a name, or pick from species likely here this month. */
export function SpeciesPicker({ regionId, onPick, initialQuery = '' }: Props) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language as Lang;
  const theme = useTheme();
  const db = useReference();
  const [query, setQuery] = useState(initialQuery);
  const [debounced, setDebounced] = useState(initialQuery);
  useEffect(() => {
    const id = setTimeout(() => setDebounced(query), 120);
    return () => clearTimeout(id);
  }, [query]);

  const month = new Date().getMonth() + 1;
  const results = useAsync(
    () =>
      debounced.trim().length >= 2
        ? searchTaxa(db, debounced)
        : likelySpecies(db, regionId ?? 'WP', month),
    [db, debounced, regionId, month],
  );
  // Keep the previous list while reloading so rows don't vanish under the user's finger.
  const items = latestValue(results) ?? [];
  const searching = debounced.trim().length >= 2;
  const monthName = (t('months', { returnObjects: true }) as string[])[month - 1];

  return (
    <View style={styles.root}>
      <TextInput
        autoFocus
        value={query}
        onChangeText={setQuery}
        placeholder={t('add.searchPlaceholder')}
        placeholderTextColor={theme.secondary}
        autoCorrect={false}
        autoCapitalize="none"
        returnKeyType="search"
        accessibilityLabel={t('add.searchPlaceholder')}
        style={[
          styles.input,
          {
            color: theme.ink,
            borderColor: theme.hairline,
            fontFamily: fonts.regular,
            outlineColor: theme.action,
          },
        ]}
      />
      {!searching && items.length > 0 && (
        <View style={styles.caption}>
          <Text variant="secondary">{t('add.likelyHere', { month: monthName })}</Text>
          <Text variant="caption">{t('common.derivedFromGbif')}</Text>
        </View>
      )}
      {searching && results.status === 'ready' && items.length === 0 && (
        <Text variant="secondary" style={styles.caption}>
          {t('add.noResults', { q: debounced })}
        </Text>
      )}
      <FlatList
        data={items}
        keyboardShouldPersistTaps="handled"
        keyExtractor={(x) => x.id}
        ItemSeparatorComponent={Hairline}
        renderItem={({ item }) => {
          const n = displayNames(item, lang);
          return (
            <Pressable onPress={() => onPick(item)} accessibilityRole="button" style={styles.row}>
              <Thumb
                taxonId={item.rank === 'subspecies' && item.parentId ? item.parentId : item.id}
              />
              <View style={styles.rowText}>
                <Text weight="medium">{n.primary}</Text>
                <Text variant="latin" tone="secondary">
                  {n.latin}
                </Text>
              </View>
            </Pressable>
          );
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  input: {
    margin: space.m,
    minHeight: 52,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: space.m,
    fontSize: typeScale.body,
  },
  caption: { paddingHorizontal: space.m, paddingBottom: space.s },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.m,
    paddingHorizontal: space.m,
    minHeight: 72,
  },
  rowText: { flex: 1, gap: 2 },
});
