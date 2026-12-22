import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import {
  type Columns,
  type Field,
  isUsable,
  MAPPABLE,
  type Table,
} from '@/domain/exchange/formats';
import { Button } from '@/ui/Button';
import { Hairline } from '@/ui/Hairline';
import { Text } from '@/ui/Text';
import { useTheme } from '@/ui/theme';
import { minTouchTarget, space } from '@/ui/tokens';
import { Pressable } from '@/ui/touch';

interface Props {
  table: Table;
  onDone: (columns: Columns) => void;
  onCancel: () => void;
}

/** For a file we do not recognise: the user says which column holds what. */
export function ColumnMapper({ table, onDone, onCancel }: Props) {
  const { t } = useTranslation();
  const theme = useTheme();
  const [columns, setColumns] = useState<Columns>(table.columns);
  const [open, setOpen] = useState<Field | null>('sci');

  const example = (index: number) =>
    table.rows.map((r) => r[index]?.trim()).find(Boolean) ?? t('exchange.columns.none');
  const choose = (field: Field, index: number | undefined) => {
    setColumns((c) => ({ ...c, [field]: index }));
    setOpen(null);
  };

  return (
    <View style={styles.root}>
      <Text variant="heading" accessibilityRole="header">
        {t('exchange.columns.title')}
      </Text>
      <Text variant="secondary">{t('exchange.columns.intro')}</Text>
      {MAPPABLE.map((field) => {
        const index = columns[field];
        return (
          <View key={field}>
            <Hairline />
            <Pressable
              onPress={() => setOpen(open === field ? null : field)}
              accessibilityRole="button"
              accessibilityState={{ expanded: open === field }}
              style={styles.row}
            >
              <Text weight="medium" style={styles.fill}>
                {t(`exchange.field.${field}`)}
              </Text>
              <Text tone="action">
                {index === undefined ? t('exchange.columns.none') : table.header[index]}
              </Text>
            </Pressable>
            {open === field && (
              <View accessibilityRole="radiogroup" style={styles.options}>
                {[undefined, ...table.header.keys()].map((i) => (
                  <Pressable
                    key={i ?? 'none'}
                    onPress={() => choose(field, i)}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: index === i }}
                    style={[
                      styles.option,
                      { borderColor: index === i ? theme.action : 'transparent' },
                    ]}
                  >
                    <Text>{i === undefined ? t('exchange.columns.none') : table.header[i]}</Text>
                    {i !== undefined && (
                      <Text variant="caption" numberOfLines={1}>
                        {t('exchange.columns.example', { value: example(i) })}
                      </Text>
                    )}
                  </Pressable>
                ))}
              </View>
            )}
          </View>
        );
      })}
      <Button
        label={t('exchange.columns.continue')}
        onPress={() => onDone(columns)}
        disabled={!isUsable(columns)}
        primary
      />
      <Button label={t('common.cancel')} onPress={onCancel} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: space.s },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: minTouchTarget,
    gap: space.m,
  },
  fill: { flex: 1 },
  options: { paddingBottom: space.s },
  option: {
    minHeight: minTouchTarget,
    justifyContent: 'center',
    paddingHorizontal: space.m,
    borderLeftWidth: 3,
  },
});
