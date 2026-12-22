import { useOpenSound } from '@/features/sound/useOpenSound';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, Modal, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { normalizeName } from '@/domain/search/normalize';
import { Text } from '@/ui/Text';
import { fonts, useTheme } from '@/ui/theme';
import { minTouchTarget, space, typeScale } from '@/ui/tokens';
import { Pressable, TextInput } from '@/ui/touch';

interface Props {
  /** Id and name, in the order to show them. */
  countries: [string, string][];
  /** What the search field says; else that it searches a country. */
  hint?: string;
  /** Label of the answer "no country", when that is an answer. */
  none?: string;
  onPick: (id: string | null) => void;
  onClose: () => void;
}

/** Full-screen list to choose a country from. The web has the browser's own. */
export function CountryPicker({ countries, hint, none, onPick, onClose }: Props) {
  useOpenSound();
  const { t } = useTranslation();
  const theme = useTheme();
  const [query, setQuery] = useState('');
  const rows = useMemo<[string | null, string][]>(() => {
    const q = normalizeName(query);
    if (q) return countries.filter(([, name]) => normalizeName(name).includes(q));
    return none ? [[null, none], ...countries] : countries;
  }, [countries, none, query]);
  return (
    <Modal visible animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={[styles.flex, { backgroundColor: theme.surface }]}>
        <View style={styles.head}>
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder={hint ?? t('birds.searchCountry')}
            placeholderTextColor={theme.secondary}
            accessibilityLabel={hint ?? t('birds.searchCountry')}
            autoCorrect={false}
            style={[
              styles.flex,
              styles.input,
              { color: theme.ink, backgroundColor: theme.well, fontFamily: fonts.regular },
            ]}
          />
          <Pressable onPress={onClose} accessibilityRole="button" style={styles.row}>
            <Text tone="action" weight="bold">
              {t('common.cancel')}
            </Text>
          </Pressable>
        </View>
        <FlatList
          data={rows}
          keyExtractor={([id]) => id ?? ''}
          keyboardShouldPersistTaps="handled"
          renderItem={({ item: [id, name] }) => (
            <Pressable onPress={() => onPick(id)} accessibilityRole="button" style={styles.row}>
              <Text>{name}</Text>
            </Pressable>
          )}
        />
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  head: { flexDirection: 'row', alignItems: 'center', paddingLeft: space.m, paddingTop: space.m },
  input: {
    minHeight: minTouchTarget,
    borderRadius: minTouchTarget / 2,
    paddingHorizontal: space.m,
    fontSize: typeScale.body,
  },
  row: { minHeight: minTouchTarget, justifyContent: 'center', paddingHorizontal: space.m },
});
