import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Modal, Platform, Pressable, StyleSheet, Switch, TextInput, View } from 'react-native';

import type { Fix } from '@/features/observe/useLocation';
import { dateField, parseLocal } from '@/features/observe/time';
import { Button } from '@/ui/Button';
import { Segmented } from '@/ui/Segmented';
import { Text } from '@/ui/Text';
import { fonts, useTheme } from '@/ui/theme';
import { minTouchTarget, space, typeScale } from '@/ui/tokens';

import type { Seen, Tick } from './tick';

type When = Seen['when'];
const WHENS: When[] = ['now', 'day', 'unknown'];
const dateKeyboard = Platform.OS === 'ios' ? 'numbers-and-punctuation' : 'default';

interface Props {
  name: string;
  fix: Fix | null;
  /** Rejects when the sighting is not saved; the sheet then stays open. */
  onSave: (tick: Omit<Tick, 'speciesId'>) => Promise<void>;
  onDetails: () => void;
  onClose: () => void;
}

/** Bottom sheet to tick a bird: when it was seen, how many, heard only. No country on Android yet. */
export function TickSheet({ name, fix, onSave, onDetails, onClose }: Props) {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const [when, setWhen] = useState<When>('now');
  const [day, setDay] = useState('');
  const [count, setCount] = useState(1);
  const [heardOnly, setHeardOnly] = useState(false);
  const [state, setState] = useState<'idle' | 'saving' | 'failed'>('idle');

  const today = dateField(new Date());
  const dayValid =
    /^\d{4}-\d{2}-\d{2}$/.test(day) && parseLocal(day, '12:00') !== null && day <= today;

  const save = async () => {
    if (state === 'saving' || (when === 'day' && !dayValid)) return;
    setState('saving');
    const seen: Seen =
      when === 'now'
        ? { when, fix }
        : when === 'day'
          ? { when, day, countryId: null }
          : { when, countryId: null };
    try {
      await onSave({ seen, count, heardOnly });
    } catch {
      setState('failed');
    }
  };

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.scrim}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={[styles.sheet, { backgroundColor: theme.surface }]}>
          <Text variant="title" accessibilityRole="header">
            {name}
          </Text>
          <Segmented
            options={WHENS.map((w) => ({ key: w, label: t(`birds.card.when.${w}`) }))}
            value={when}
            onChange={setWhen}
            accessibilityLabel={t('birds.card.whenLabel')}
          />
          {when === 'now' && (
            <View>
              <Text variant="secondary">
                {new Intl.DateTimeFormat(i18n.language, {
                  dateStyle: 'long',
                  timeStyle: 'short',
                }).format(new Date())}
              </Text>
              <Text variant="secondary">
                {fix ? t('birds.card.placeHere') : t('birds.card.noPlace')}
              </Text>
            </View>
          )}
          {when === 'day' && (
            <View>
              <Text variant="secondary">{t('birds.card.day')}</Text>
              <TextInput
                value={day}
                onChangeText={setDay}
                placeholder={t('add.date')}
                accessibilityLabel={t('add.date')}
                keyboardType={dateKeyboard}
                autoCorrect={false}
                style={[styles.input, { color: theme.ink, borderColor: theme.hairline }]}
              />
            </View>
          )}
          {when === 'unknown' && <Text variant="secondary">{t('birds.card.undated')}</Text>}
          <View style={styles.row}>
            <Text style={styles.flex}>{t('birds.card.count')}</Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('birds.card.less')}
              disabled={count <= 1}
              onPress={() => setCount(Math.max(1, count - 1))}
              style={styles.step}
            >
              <Text tone="action" weight="bold">
                −
              </Text>
            </Pressable>
            <Text weight="bold" style={styles.count}>
              {count}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('birds.card.more')}
              onPress={() => setCount(count + 1)}
              style={styles.step}
            >
              <Text tone="action" weight="bold">
                +
              </Text>
            </Pressable>
          </View>
          <View style={styles.row}>
            <Text style={styles.flex}>{t('birds.card.heard')}</Text>
            <Switch
              accessibilityLabel={t('birds.card.heard')}
              value={heardOnly}
              onValueChange={setHeardOnly}
              trackColor={{ true: theme.action }}
            />
          </View>
          {state === 'failed' && <Text accessibilityRole="alert">{t('birds.card.failed')}</Text>}
          <Button
            label={t('birds.card.confirm')}
            primary
            disabled={state === 'saving' || (when === 'day' && !dayValid)}
            onPress={() => void save()}
          />
          <Button label={t('birds.card.details')} onPress={onDetails} />
          <Button label={t('birds.card.cancel')} onPress={onClose} />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  scrim: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.35)' },
  sheet: {
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    padding: space.l,
    gap: space.m,
  },
  input: {
    minHeight: 52,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: space.m,
    fontFamily: fonts.regular,
    fontSize: typeScale.body,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.m, minHeight: minTouchTarget },
  flex: { flex: 1 },
  step: {
    width: minTouchTarget,
    height: minTouchTarget,
    alignItems: 'center',
    justifyContent: 'center',
  },
  count: { minWidth: 24, textAlign: 'center' },
});
