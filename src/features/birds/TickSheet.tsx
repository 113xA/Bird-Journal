import { useOpenSound } from '@/features/sound/useOpenSound';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Modal, Platform, StyleSheet, View } from 'react-native';

import type { Fix } from '@/features/observe/useLocation';
import { dateField, parseLocal } from '@/features/observe/time';
import { Button } from '@/ui/Button';
import { Segmented } from '@/ui/Segmented';
import { Text } from '@/ui/Text';
import { fonts, useTheme } from '@/ui/theme';
import { minTouchTarget, radius, space, typeScale } from '@/ui/tokens';

import { CountryPicker } from './CountryPicker';
import type { Seen, Tick } from './tick';
import { Pressable, Switch, TextInput } from '@/ui/touch';

type When = Seen['when'];
const WHENS: When[] = ['now', 'day', 'unknown'];
const dateKeyboard = Platform.OS === 'ios' ? 'numbers-and-punctuation' : 'default';

interface Props {
  name: string;
  fix: Fix | null;
  /** The country you are in, for a bird seen another day. */
  here: string | null;
  countries: [string, string][];
  /** Rejects when the sighting is not saved; the sheet then stays open. */
  onSave: (tick: Omit<Tick, 'speciesId'>) => Promise<void>;
  onDetails: () => void;
  onClose: () => void;
}

/** Bottom sheet to tick a bird: when it was seen, in which country, heard only. */
export function TickSheet({ name, fix, here, countries, onSave, onDetails, onClose }: Props) {
  useOpenSound();
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const [when, setWhen] = useState<When>('now');
  const [day, setDay] = useState('');
  const [countryId, setCountryId] = useState(here);
  const [choosing, setChoosing] = useState(false);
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
          ? { when, day, countryId }
          : { when, countryId };
    try {
      await onSave({ seen, heardOnly });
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
          {when !== 'now' && (
            <Pressable
              accessibilityRole="button"
              onPress={() => setChoosing(true)}
              style={styles.row}
            >
              <Text style={styles.flex}>{t('birds.card.country')}</Text>
              <Text tone="action" weight="medium">
                {countries.find(([id]) => id === countryId)?.[1] ?? t('birds.card.noCountry')}
              </Text>
            </Pressable>
          )}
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
      {choosing && (
        <CountryPicker
          countries={countries}
          none={t('birds.card.noCountry')}
          onPick={(id) => {
            setCountryId(id);
            setChoosing(false);
          }}
          onClose={() => setChoosing(false)}
        />
      )}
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
    borderRadius: radius.field,
    paddingHorizontal: space.m,
    fontFamily: fonts.regular,
    fontSize: typeScale.body,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.m, minHeight: minTouchTarget },
  flex: { flex: 1 },
});
