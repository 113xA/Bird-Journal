import { useLiveQuery } from 'drizzle-orm/expo-sqlite';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useJournal } from '@/db/DataProvider';
import type { BirdRow } from '@/db/reference/birdList';
import { smallPhotoUrl } from '@/domain/data/photoUrl';
import { localIso, observationById } from '@/features/journal/repo';
import type { Fix } from '@/features/observe/useLocation';
import { formatDay } from '@/features/places/formatDay';

import type { Spot } from '@/shell/scene';
import type { Tick } from './tick';

export type { Spot };

/** A modal card: closes with Escape or a click beside it. */
function Card(p: {
  label: string;
  className?: string;
  style?: React.CSSProperties;
  onClose: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  return (
    <dialog
      ref={ref}
      className={`card ${p.className ?? ''}`}
      style={p.style}
      aria-label={p.label}
      onClose={p.onClose}
      onClick={(e) => e.target === ref.current && p.onClose()}
    >
      {p.children}
    </dialog>
  );
}

const WHENS = ['now', 'day', 'unknown'] as const;
const WIDTH = 384;
const HEIGHT = 440;

/** Confirms a tick: date and place are filled in, everything else is optional. */
export function TickCard(p: {
  name: string;
  at: Spot;
  fix: Fix | null;
  countries: [string, string][];
  onConfirm: (tick: Omit<Tick, 'speciesId'>) => Promise<void>;
  onDetails: () => void;
  onClose: () => void;
}) {
  const { t, i18n } = useTranslation();
  const [when, setWhen] = useState<(typeof WHENS)[number]>('now');
  const [day, setDay] = useState('');
  const [countryId, setCountryId] = useState('');
  const [count, setCount] = useState(1);
  const [heardOnly, setHeardOnly] = useState(false);
  const [state, setState] = useState<'idle' | 'saving' | 'failed'>('idle');
  const today = localIso(new Date()).slice(0, 10);

  const save = async () => {
    if (state === 'saving') return;
    setState('saving');
    const country = countryId || null;
    try {
      await p.onConfirm({
        count,
        heardOnly,
        seen:
          when === 'now'
            ? { when, fix: p.fix }
            : when === 'day'
              ? { when, day, countryId: country }
              : { when, countryId: country },
      });
    } catch {
      setState('failed');
    }
  };

  return (
    <Card
      label={p.name}
      className="tick"
      style={{
        left: Math.max(16, Math.min(innerWidth - WIDTH - 16, p.at.x - WIDTH / 2)),
        top: Math.max(16, Math.min(innerHeight - HEIGHT - 16, p.at.y - 80)),
        width: Math.min(WIDTH, innerWidth - 32),
      }}
      onClose={p.onClose}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <h2>{p.name}</h2>
        <div className="choice" role="group" aria-label={t('birds.card.whenLabel')}>
          {WHENS.map((w) => (
            <button key={w} type="button" aria-pressed={when === w} onClick={() => setWhen(w)}>
              {t(`birds.card.when.${w}`)}
            </button>
          ))}
        </div>
        {when === 'now' && (
          <p className="auto">
            {new Intl.DateTimeFormat(i18n.language, {
              dateStyle: 'long',
              timeStyle: 'short',
            }).format(new Date())}
            <br />
            {p.fix ? t('birds.card.placeHere') : t('birds.card.noPlace')}
          </p>
        )}
        {when === 'day' && (
          <label className="field">
            <span>{t('birds.card.day')}</span>
            <input
              type="date"
              required
              max={today}
              value={day}
              onChange={(e) => setDay(e.target.value)}
            />
          </label>
        )}
        {when === 'unknown' && <p className="auto">{t('birds.card.undated')}</p>}
        {when !== 'now' && (
          <label className="field">
            <span>{t('birds.card.country')}</span>
            <select value={countryId} onChange={(e) => setCountryId(e.target.value)}>
              <option value="">{t('birds.card.noCountry')}</option>
              {p.countries.map(([id, name]) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </select>
          </label>
        )}
        <div className="field">
          <span>{t('birds.card.count')}</span>
          <span className="stepper">
            <button
              type="button"
              aria-label={t('birds.card.less')}
              onClick={() => setCount(Math.max(1, count - 1))}
            >
              −
            </button>
            <output>{count}</output>
            <button
              type="button"
              aria-label={t('birds.card.more')}
              onClick={() => setCount(count + 1)}
            >
              +
            </button>
          </span>
        </div>
        <label className="field">
          <span>{t('birds.card.heard')}</span>
          <input
            type="checkbox"
            checked={heardOnly}
            onChange={(e) => setHeardOnly(e.target.checked)}
          />
        </label>
        {state === 'failed' && (
          <p className="problem" role="alert">
            {t('birds.card.failed')}
          </p>
        )}
        <button className="confirm" autoFocus disabled={state === 'saving'}>
          {t('birds.card.confirm')}
        </button>
        <button type="button" className="more" onClick={p.onDetails}>
          {t('birds.card.details')}
        </button>
      </form>
    </Card>
  );
}

/** Asks before the bird's only sighting is deleted. */
export function RemoveCard(p: {
  name: string;
  observationId: string | null;
  onConfirm: () => Promise<void>;
  onClose: () => void;
}) {
  const { t, i18n } = useTranslation();
  const journal = useJournal();
  const { data } = useLiveQuery(observationById(journal, p.observationId ?? ''), [p.observationId]);
  const [failed, setFailed] = useState(false);
  const at = data[0]?.observedAt;
  return (
    <Card label={p.name} className="remove" onClose={p.onClose}>
      <div>
        <h2>{t('birds.remove.title', { name: p.name })}</h2>
        <p className="auto">
          {at
            ? t('birds.remove.body', { day: formatDay(at, i18n.language) })
            : t('birds.remove.bodyUndated')}
        </p>
        {failed && (
          <p className="problem" role="alert">
            {t('birds.remove.failed')}
          </p>
        )}
        <button className="confirm" onClick={() => p.onConfirm().catch(() => setFailed(true))}>
          {t('birds.remove.confirm')}
        </button>
        <button className="more" autoFocus onClick={p.onClose}>
          {t('birds.card.cancel')}
        </button>
      </div>
    </Card>
  );
}

/** A bird to go and look for, found by catching a feather. */
export function FeatherCard(p: {
  bird: BirdRow;
  name: string;
  level: string;
  /** The name of the list it comes from. */
  place: string;
  onSaw: () => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const photo = p.bird.photo && smallPhotoUrl(p.bird.photo, 330);
  return (
    <Card label={p.name} className="found" onClose={p.onClose}>
      <div>
        <p className="auto">{t('birds.feather.title')}</p>
        {photo && <img src={photo} alt="" />}
        <h2>{p.name}</h2>
        <p className="sci">{p.bird.sci}</p>
        <p className="auto">{t('birds.visitor.missing', { level: p.level })}</p>
        <p className="auto">{t('birds.feather.list', { place: p.place })}</p>
        {photo && (
          <p className="by">
            {p.bird.photoBy ?? t('common.notAvailable')}, {p.bird.photoLicense}
          </p>
        )}
        <button className="confirm" onClick={p.onSaw}>
          {t('birds.visitor.saw')}
        </button>
        <button className="more" onClick={p.onClose}>
          {t('birds.close')}
        </button>
      </div>
    </Card>
  );
}

/** Who that bird on the window is. */
export function VisitorCard(p: {
  name: string;
  sci: string;
  at: Spot;
  seen: boolean;
  level: string;
  onSeeds: () => void;
  onSaw: () => void;
}) {
  const { t } = useTranslation();
  return (
    <div
      className="met"
      role="group"
      aria-label={p.name}
      style={{
        left: Math.min(Math.max(p.at.x - 130, 12), innerWidth - 272),
        top: p.at.y + 14,
      }}
      onPointerDown={(e) => e.stopPropagation()}
    >
      <h2>{p.name}</h2>
      <p className="sci">{p.sci}</p>
      <p className="auto">
        {p.seen ? t('birds.visitor.seen') : t('birds.visitor.missing', { level: p.level })}
      </p>
      <button onClick={p.onSeeds}>{t('birds.visitor.seeds')}</button>
      {!p.seen && <button onClick={p.onSaw}>{t('birds.visitor.saw')}</button>}
    </div>
  );
}
