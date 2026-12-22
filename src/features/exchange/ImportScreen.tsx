import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Modal, Pressable, StyleSheet, Switch, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useJournal, useReference } from '@/db/DataProvider';
import type { Columns, Table } from '@/domain/exchange/formats';
import type { Skip } from '@/domain/exchange/parse';
import type { UnmatchedName } from '@/domain/exchange/plan';
import { pickTable } from '@/features/backup/files';
import { SpeciesPicker } from '@/features/observe/SpeciesPicker';
import { formatDay } from '@/features/places/formatDay';
import { displayNames } from '@/features/species/names';
import type { Lang } from '@/i18n';
import { Button } from '@/ui/Button';
import { Hairline } from '@/ui/Hairline';
import { Page } from '@/ui/Page';
import { Text } from '@/ui/Text';
import { useTheme } from '@/ui/theme';
import { minTouchTarget, space } from '@/ui/tokens';
import { useAsync } from '@/ui/useAsync';

import { ColumnMapper } from './ColumnMapper';
import {
  ImportError,
  isUsable,
  openTable,
  type Review,
  reviewImport,
  runImport,
  saveMapping,
  suggestFor,
} from './importFile';
import { ImportHistory } from './ImportHistory';

interface Opened {
  fileName: string;
  table: Table;
  columns: Columns;
}

type State =
  | { kind: 'start'; error?: string }
  | { kind: 'busy'; text: string }
  | { kind: 'columns'; opened: Opened }
  | { kind: 'review'; opened: Opened; review: Review }
  | { kind: 'done'; count: number };

const SKIPS: Skip[] = ['notSpecies', 'absence', 'secondHand', 'date', 'name'];
const FIRST_NAMES = 20;

/** Import a table of sightings: pick a file, check what was understood, confirm. */
export function ImportScreen() {
  const { t } = useTranslation();
  const journal = useJournal();
  const reference = useReference();
  const [state, setState] = useState<State>({ kind: 'start' });

  const run = (text: string, task: () => Promise<State>) => {
    setState({ kind: 'busy', text });
    task().then(setState, (e: unknown) =>
      setState({
        kind: 'start',
        error:
          e instanceof ImportError
            ? t(`exchange.error.${e.reason}`)
            : t('exchange.error.failed', { message: e instanceof Error ? e.message : String(e) }),
      }),
    );
  };

  const toReview = async (opened: Opened): Promise<State> => ({
    kind: 'review',
    opened,
    review: await reviewImport(journal, reference, opened.table, opened.columns),
  });

  const pick = () =>
    run(t('exchange.reading'), async () => {
      const file = await pickTable();
      if (!file) return { kind: 'start' };
      const table = openTable(file.bytes);
      const opened = { fileName: file.name, table, columns: table.columns };
      return isUsable(table.columns) ? toReview(opened) : { kind: 'columns', opened };
    });

  const map = (opened: Opened, name: UnmatchedName, taxonId: string) =>
    run(t('exchange.reading'), async () => {
      await saveMapping(journal, opened.table.origin, name.key, taxonId);
      return toReview(opened);
    });

  const confirm = (opened: Opened, review: Review, withDuplicates: boolean) =>
    run(t('exchange.reading'), async () => {
      const count = await runImport(
        journal,
        reference,
        review,
        opened.fileName,
        withDuplicates,
        (done, total) => setState({ kind: 'busy', text: t('exchange.importing', { done, total }) }),
      );
      return { kind: 'done', count };
    });

  return (
    <Page back title={t('exchange.title')}>
      <View style={styles.root}>
        {state.kind === 'start' && (
          <>
            {state.error && (
              <Text accessibilityRole="alert" weight="bold">
                {state.error}
              </Text>
            )}
            <Text>{t('exchange.howEbird')}</Text>
            <Text>{t('exchange.howFaune')}</Text>
            <Text>{t('exchange.howOther')}</Text>
            <Text variant="secondary">{t('exchange.intro')}</Text>
            <Button label={t('exchange.pick')} onPress={pick} primary />
            <ImportHistory />
          </>
        )}
        {state.kind === 'busy' && <Text accessibilityLiveRegion="polite">{state.text}</Text>}
        {state.kind === 'columns' && (
          <ColumnMapper
            table={state.opened.table}
            onDone={(columns) =>
              run(t('exchange.reading'), () => toReview({ ...state.opened, columns }))
            }
            onCancel={() => setState({ kind: 'start' })}
          />
        )}
        {state.kind === 'review' && (
          <ReviewStep
            opened={state.opened}
            review={state.review}
            onMap={(name, taxonId) => map(state.opened, name, taxonId)}
            onConfirm={(withDuplicates) => confirm(state.opened, state.review, withDuplicates)}
            onPickOther={pick}
          />
        )}
        {state.kind === 'done' && (
          <>
            <Text variant="heading" accessibilityRole="header" accessibilityLiveRegion="polite">
              {t('exchange.done', { count: state.count })}
            </Text>
            <Button
              label={t('exchange.seeJournal')}
              onPress={() => router.dismissTo('/journal')}
              primary
            />
            <Button label={t('exchange.pickOther')} onPress={() => setState({ kind: 'start' })} />
          </>
        )}
      </View>
    </Page>
  );
}

interface ReviewProps {
  opened: Opened;
  review: Review;
  onMap: (name: UnmatchedName, taxonId: string) => void;
  onConfirm: (withDuplicates: boolean) => void;
  onPickOther: () => void;
}

function ReviewStep({ opened, review, onMap, onConfirm, onPickOther }: ReviewProps) {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const { file, plan } = review;
  const [withDuplicates, setWithDuplicates] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const [searching, setSearching] = useState<UnmatchedName | null>(null);

  const rows = withDuplicates ? [...plan.fresh, ...plan.duplicates] : plan.fresh;
  const unplaced = rows.filter((r) => r.lat == null).length;
  const names = showAll ? plan.unmatched : plan.unmatched.slice(0, FIRST_NAMES);
  const hidden = plan.unmatched.length - names.length;

  return (
    <>
      <Text variant="secondary">
        {t(`exchange.origin.${file.origin}`)}, {opened.fileName}
      </Text>
      <Text variant="heading" accessibilityRole="header">
        {t('exchange.fresh', { count: plan.fresh.length })}
      </Text>
      {file.severalObservers && (
        <Text weight="bold" accessibilityRole="alert">
          {t('exchange.severalObservers')}
        </Text>
      )}
      {unplaced > 0 && <Text>{t('exchange.noPosition', { count: unplaced })}</Text>}

      {rows.length > 0 && (
        <View style={styles.group}>
          <Text variant="secondary">{t('exchange.sample')}</Text>
          {rows.slice(0, 3).map((r) => (
            <View key={r.line}>
              <Text variant={r.sci ? 'latin' : 'body'}>{r.sci ?? r.name}</Text>
              <Text variant="caption">
                {[
                  formatDay(r.observedAt, i18n.language),
                  r.observedAt.slice(11, 16),
                  r.count != null ? t('exchange.sampleCount', { count: r.count }) : '',
                  r.place,
                ]
                  .filter(Boolean)
                  .join(', ')}
              </Text>
            </View>
          ))}
        </View>
      )}

      {plan.duplicates.length > 0 && (
        <View style={styles.group}>
          <Hairline />
          <Text weight="bold" accessibilityRole="header">
            {t('exchange.duplicates', { count: plan.duplicates.length })}
          </Text>
          <Text variant="secondary">{t('exchange.duplicatesWhy')}</Text>
          <View style={styles.switchRow}>
            <Text style={styles.fill}>{t('exchange.withDuplicates')}</Text>
            <Switch
              value={withDuplicates}
              onValueChange={setWithDuplicates}
              accessibilityLabel={t('exchange.withDuplicates')}
              trackColor={{ true: theme.action }}
            />
          </View>
        </View>
      )}

      {plan.unmatched.length > 0 && (
        <View style={styles.group}>
          <Hairline />
          <Text weight="bold" accessibilityRole="header">
            {t('exchange.unmatched', { count: plan.unmatched.length })}
          </Text>
          <Text variant="secondary">{t('exchange.unmatchedWhy')}</Text>
          {names.map((u) => (
            <UnmatchedRow
              key={u.key}
              name={u}
              onMap={(taxonId) => onMap(u, taxonId)}
              onSearch={() => setSearching(u)}
            />
          ))}
          {hidden > 0 && (
            <Button
              label={t('exchange.showAll', { count: hidden })}
              onPress={() => setShowAll(true)}
            />
          )}
        </View>
      )}

      {file.skipped.length > 0 && (
        <View style={styles.group}>
          <Hairline />
          <Text weight="bold" accessibilityRole="header">
            {t('exchange.skippedTitle')}
          </Text>
          {SKIPS.map((reason) => {
            const count = file.skipped.filter((s) => s.reason === reason).length;
            return count > 0 ? (
              <Text key={reason} variant="secondary">
                {t(`exchange.skipped.${reason}`, { count })}
              </Text>
            ) : null;
          })}
        </View>
      )}

      {rows.length > 0 ? (
        <Button
          label={t('exchange.confirm', { count: rows.length })}
          onPress={() => onConfirm(withDuplicates)}
          primary
        />
      ) : (
        <Text weight="bold">{t('exchange.nothing')}</Text>
      )}
      <Button label={t('exchange.pickOther')} onPress={onPickOther} />

      <Modal
        visible={searching != null}
        animationType="slide"
        onRequestClose={() => setSearching(null)}
      >
        <SafeAreaView style={[styles.fill, { backgroundColor: theme.surface }]}>
          <View style={styles.modalHead}>
            <Text weight="bold" style={styles.fill} accessibilityRole="header">
              {t('exchange.mapTitle', { name: searching?.key })}
            </Text>
            <Pressable
              onPress={() => setSearching(null)}
              accessibilityRole="button"
              style={styles.close}
            >
              <Text tone="action" weight="bold">
                {t('common.cancel')}
              </Text>
            </Pressable>
          </View>
          {searching && (
            <SpeciesPicker
              regionId={null}
              initialQuery={searching.name ?? searching.sci?.split(' ')[0]}
              onPick={(taxon) => {
                setSearching(null);
                onMap(searching, taxon.id);
              }}
            />
          )}
        </SafeAreaView>
      </Modal>
    </>
  );
}

interface UnmatchedRowProps {
  name: UnmatchedName;
  onMap: (taxonId: string) => void;
  onSearch: () => void;
}

/** An unknown name, with the species it most likely is now called. */
function UnmatchedRow({ name, onMap, onSearch }: UnmatchedRowProps) {
  const { t, i18n } = useTranslation();
  const reference = useReference();
  const found = useAsync(() => suggestFor(reference, name), [reference, name.key]);
  const suggestions = found.status === 'ready' ? found.value : [];
  return (
    <View style={styles.unmatched}>
      <Text variant={name.sci ? 'latin' : 'body'}>{name.key}</Text>
      <Text variant="caption">
        {[name.sci ? name.name : null, t('exchange.nameRows', { count: name.rows })]
          .filter(Boolean)
          .join(', ')}
      </Text>
      <View style={styles.choices}>
        {suggestions.map((s) => {
          const n = displayNames(s, i18n.language as Lang);
          return (
            <Button key={s.id} label={`${n.primary} (${n.latin})`} onPress={() => onMap(s.id)} />
          );
        })}
        <Pressable onPress={onSearch} accessibilityRole="button" style={styles.close}>
          <Text tone="action" weight="bold">
            {t('exchange.search')}
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: space.m },
  group: { gap: space.s },
  fill: { flex: 1 },
  switchRow: { flexDirection: 'row', alignItems: 'center', minHeight: minTouchTarget },
  unmatched: { paddingVertical: space.s },
  choices: { flexDirection: 'row', flexWrap: 'wrap', gap: space.s, paddingTop: space.xs },
  modalHead: { flexDirection: 'row', alignItems: 'center', padding: space.m, gap: space.m },
  close: { minHeight: minTouchTarget, justifyContent: 'center', paddingHorizontal: space.s },
});
