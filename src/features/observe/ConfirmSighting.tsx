import { type ReactNode, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, Pressable, ScrollView, StyleSheet, Switch, TextInput, View } from 'react-native';

import type { TaxonSummary } from '@/db/reference/types';
import type { Certainty } from '@/domain/lifelist/lifelist';
import type { Lang } from '@/i18n';
import { PhotoStrip } from '@/features/photos/PhotoStrip';
import type { PhotoDraft } from '@/features/photos/pickPhoto';
import { displayNames } from '@/features/species/names';
import { Hairline } from '@/ui/Hairline';
import { Text } from '@/ui/Text';
import { fonts, useTheme } from '@/ui/theme';
import { formatDay } from '@/features/places/formatDay';
import { minTouchTarget, space, typeScale } from '@/ui/tokens';

import { dateField, parseLocal, timeField } from './time';
import { fixOf, type LocationState } from './useLocation';

export interface SightingDraft {
  /** Null only for a sighting that has no date and was not given one. */
  observedAt: Date | null;
  count: number;
  certainty: Certainty;
  heardOnly: boolean;
  isEscape: boolean;
  notes: string;
  siteName: string;
  photos: PhotoDraft[];
}

interface Props {
  taxon: TaxonSummary;
  location: LocationState;
  placeName: string | null;
  /** Name of the known site at this position, offered as the default. */
  siteName: string | null;
  /** An existing sighting to edit; its details start open. */
  initial?: SightingDraft;
  /** Shown under the details. */
  footer?: ReactNode;
  saving: boolean;
  onSave: (d: SightingDraft) => Promise<void>;
}

// The iOS number pad has no "-" or ":"; Android falls back to the full keyboard.
const dateKeyboard = Platform.OS === 'ios' ? 'numbers-and-punctuation' : 'default';

/** Step 2: where and when are filled in; Save is the third tap. Details are optional. */
export function ConfirmSighting({
  taxon,
  location,
  placeName,
  siteName,
  initial,
  footer,
  saving,
  onSave,
}: Props) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language as Lang;
  const theme = useTheme();
  const names = displayNames(taxon, lang);
  const [start] = useState(() => (initial ? initial.observedAt : new Date()));
  const [date, setDate] = useState(start ? dateField(start) : '');
  const [time, setTime] = useState(start ? timeField(start) : '');
  const [count, setCount] = useState(initial?.count ?? 1);
  const [certainty, setCertainty] = useState<Certainty>(initial?.certainty ?? 'certain');
  const [heardOnly, setHeardOnly] = useState(initial?.heardOnly ?? false);
  const [isEscape, setIsEscape] = useState(initial?.isEscape ?? false);
  const [notes, setNotes] = useState(initial?.notes ?? '');
  // Null until the user types: the known site can arrive after the position does.
  const [typedSite, setTypedSite] = useState<string | null>(initial?.siteName ?? null);
  const [photos, setPhotos] = useState<PhotoDraft[]>(initial?.photos ?? []);
  const [details, setDetails] = useState(initial != null);
  // A day without an hour is taken at noon when the sighting had no date at all.
  const when = parseLocal(date, time || (start ? '' : '12:00'));
  const undated = start == null && date.trim() === '' && time.trim() === '';
  const valid = when != null || undated;
  const fix = fixOf(location);

  const locationLine =
    location.status === 'denied'
      ? t('add.locationDenied')
      : location.status === 'unavailable'
        ? t('add.noLocation')
        : !fix
          ? t('add.locating')
          : [
              placeName,
              fix.accuracyM != null ? t('add.accuracy', { m: Math.round(fix.accuracyM) }) : null,
            ]
              .filter(Boolean)
              .join('  ');
  const input = [
    styles.input,
    {
      color: theme.ink,
      borderColor: theme.hairline,
      fontFamily: fonts.regular,
      outlineColor: theme.action,
    },
  ];

  return (
    <View style={styles.root}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View>
          <Text variant="title">{names.primary}</Text>
          <Text variant="latin" tone="secondary">
            {names.latin}
          </Text>
        </View>
        <Text variant="secondary">{locationLine}</Text>
        <Text variant="secondary">
          {undated
            ? formatDay('', i18n.language)
            : !initial && start && date === dateField(start) && time === timeField(start)
              ? t('add.now')
              : `${date} ${time}`}
        </Text>

        <View style={styles.stepper}>
          <Text>{t('add.count')}</Text>
          <View style={styles.stepperControls}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('add.decreaseCount')}
              onPress={() => setCount((c) => Math.max(1, c - 1))}
              style={styles.stepBtn}
            >
              <Text variant="title" tone="action">
                −
              </Text>
            </Pressable>
            <Text variant="title" style={styles.countText}>
              {count}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('add.increaseCount')}
              onPress={() => setCount((c) => c + 1)}
              style={styles.stepBtn}
            >
              <Text variant="title" tone="action">
                +
              </Text>
            </Pressable>
          </View>
        </View>
        <Hairline />

        <Pressable
          onPress={() => setDetails((d) => !d)}
          accessibilityRole="button"
          style={styles.detailsBtn}
        >
          <Text tone="action">
            {t('add.moreDetails')} {details ? '▾' : '▸'}
          </Text>
        </Pressable>
        {details && (
          <View style={styles.details}>
            <View style={styles.row}>
              <TextInput
                value={date}
                onChangeText={setDate}
                accessibilityLabel={t('add.date')}
                style={[input, styles.grow]}
                keyboardType={dateKeyboard}
              />
              <TextInput
                value={time}
                onChangeText={setTime}
                accessibilityLabel={t('add.time')}
                style={[input, styles.time]}
                keyboardType={dateKeyboard}
              />
            </View>
            {undated && <Text variant="secondary">{t('add.undated')}</Text>}
            {!valid && (
              <Text accessibilityLiveRegion="polite" accessibilityRole="alert">
                {t('add.invalidDate')}
              </Text>
            )}
            <Text variant="secondary">{t('add.certainty')}</Text>
            <View style={styles.row}>
              {(['certain', 'probable', 'possible'] as const).map((c) => (
                <Pressable
                  key={c}
                  onPress={() => setCertainty(c)}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: certainty === c }}
                  style={[
                    styles.chip,
                    { borderColor: certainty === c ? theme.action : theme.hairline },
                    certainty === c && { backgroundColor: theme.action },
                  ]}
                >
                  <Text tone={certainty === c ? 'onAction' : 'ink'}>{t(`add.${c}`)}</Text>
                </Pressable>
              ))}
            </View>
            <View style={styles.toggle}>
              <Text>{t('add.heardOnly')}</Text>
              <Switch
                accessibilityLabel={t('add.heardOnly')}
                value={heardOnly}
                onValueChange={setHeardOnly}
                trackColor={{ true: theme.action }}
              />
            </View>
            <View style={styles.toggle}>
              <Text>{t('add.escape')}</Text>
              <Switch
                accessibilityLabel={t('add.escape')}
                value={isEscape}
                onValueChange={setIsEscape}
                trackColor={{ true: theme.action }}
              />
            </View>
            <TextInput
              value={notes}
              onChangeText={setNotes}
              placeholder={t('add.notes')}
              placeholderTextColor={theme.secondary}
              multiline
              style={[input, styles.notes]}
            />
            {/* A site needs a position. */}
            {fix && (
              <TextInput
                value={typedSite ?? siteName ?? ''}
                onChangeText={setTypedSite}
                placeholder={t('add.site')}
                accessibilityLabel={t('add.site')}
                placeholderTextColor={theme.secondary}
                style={input}
              />
            )}
            <PhotoStrip photos={photos} onChange={setPhotos} />
            {footer}
          </View>
        )}
      </ScrollView>
      <Pressable
        accessibilityRole="button"
        disabled={!valid || saving}
        onPress={() =>
          valid &&
          void onSave({
            observedAt: when,
            count,
            certainty,
            heardOnly,
            isEscape,
            notes,
            siteName: typedSite ?? siteName ?? '',
            photos,
          })
        }
        style={[
          styles.save,
          { backgroundColor: theme.action, opacity: !valid || saving ? 0.5 : 1 },
        ]}
      >
        <Text tone="onAction" weight="bold">
          {t(initial ? 'add.saveChanges' : 'add.saveSighting')}
        </Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { padding: space.m, gap: space.m },
  stepper: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  stepperControls: { flexDirection: 'row', alignItems: 'center' },
  stepBtn: {
    minWidth: minTouchTarget,
    minHeight: minTouchTarget,
    alignItems: 'center',
    justifyContent: 'center',
  },
  countText: { minWidth: 40, textAlign: 'center', fontVariant: ['tabular-nums'] },
  detailsBtn: { minHeight: minTouchTarget, justifyContent: 'center' },
  details: { gap: space.m },
  row: { flexDirection: 'row', gap: space.s, flexWrap: 'wrap' },
  grow: { flex: 1 },
  time: { width: 90 },
  input: {
    minHeight: minTouchTarget,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: space.m,
    fontSize: typeScale.body,
  },
  notes: { minHeight: 96, paddingTop: space.s, textAlignVertical: 'top' },
  chip: {
    minHeight: minTouchTarget,
    borderWidth: 1,
    borderRadius: minTouchTarget / 2,
    paddingHorizontal: space.m,
    justifyContent: 'center',
  },
  toggle: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    minHeight: minTouchTarget,
  },
  save: {
    margin: space.m,
    minHeight: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
