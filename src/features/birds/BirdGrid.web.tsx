import { router } from 'expo-router';
import { type CSSProperties, useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import type { BirdRow } from '@/db/reference/birdList';
import { takeOff } from '@/features/species/flight';
import { listedName } from '@/domain/catalog/birdList';
import { smallPhotoUrl } from '@/domain/data/photoUrl';
import type { RarityLevel } from '@/domain/rarity/score';
import type { Lang } from '@/i18n';

import type { Spot } from '@/shell/scene';

export type View = 'photos' | 'lines';

interface Props {
  birds: BirdRow[];
  view: View;
  /** Species seen, each with its sightings. */
  seen: ReadonlyMap<string, readonly string[]>;
  /** The species that was just ticked: its photo lights up. */
  fresh: string | null;
  levelOf: (b: BirdRow) => RarityLevel | null;
  countryNames: ReadonlyMap<string, string>;
  /** Called with the index of the first bird in view. */
  onTop: (index: number) => void;
  onPress: (b: BirdRow, at: Spot) => void;
}

/** Only the rows near the window exist, so 11,015 birds scroll like 20. */
export function BirdGrid({
  birds,
  view,
  seen,
  fresh,
  levelOf,
  countryNames,
  onTop,
  onPress,
}: Props) {
  const { i18n } = useTranslation();
  const num = useMemo(() => new Intl.NumberFormat(i18n.language), [i18n.language]);
  const box = useRef<HTMLDivElement>(null);
  const [m, setM] = useState({ cols: 4, row: 300, first: 0, last: 5 });
  const measure = useCallback(() => {
    const el = box.current;
    if (!el) return;
    const pad = getComputedStyle(el);
    const w = el.clientWidth - parseFloat(pad.paddingLeft) - parseFloat(pad.paddingRight);
    const cols = view === 'lines' ? 1 : Math.max(2, Math.floor(w / 176));
    const row = view === 'lines' ? 76 : Math.round((w - (cols - 1) * 16) / cols + 86);
    const first = Math.max(0, Math.floor(el.scrollTop / row) - 1);
    const last = first + Math.ceil(el.clientHeight / row) + 3;
    onTop(Math.round(el.scrollTop / row) * cols);
    setM((o) =>
      o.cols === cols && o.row === row && o.first === first && o.last === last
        ? o
        : { cols, row, first, last },
    );
  }, [onTop, view]);
  useLayoutEffect(() => {
    measure();
    const watch = new ResizeObserver(measure);
    if (box.current) watch.observe(box.current);
    return () => watch.disconnect();
  }, [measure]);

  const height = Math.ceil(birds.length / m.cols) * m.row;
  return (
    <div ref={box} className={`birds ${view}`} onScroll={measure} tabIndex={-1}>
      <div style={{ height, '--cols': m.cols, '--row': `${m.row}px` } as CSSProperties}>
        <div className="window" style={{ transform: `translateY(${m.first * m.row}px)` }}>
          {birds.slice(m.first * m.cols, m.last * m.cols).map((b, i) => (
            <Tile
              key={b.id}
              bird={b}
              index={i}
              level={levelOf(b)}
              home={b.homeId ? (countryNames.get(b.homeId) ?? null) : null}
              km={b.homeKm ? num.format(b.homeKm) : null}
              times={seen.get(b.id)?.length ?? 0}
              fresh={fresh === b.id}
              onPress={onPress}
            />
          ))}
        </div>
      </div>
    </div>
  );
}

function Tile(p: {
  bird: BirdRow;
  index: number;
  level: RarityLevel | null;
  home: string | null;
  km: string | null;
  times: number;
  fresh: boolean;
  onPress: Props['onPress'];
}) {
  const { t, i18n } = useTranslation();
  const { bird, level, home, km, times } = p;
  const name = listedName(bird, i18n.language as Lang);
  const photo = bird.photo && smallPhotoUrl(bird.photo, 330);
  const [origin, setOrigin] = useState('50% 100%');
  const label =
    times === 0
      ? t('birds.tick', { name })
      : times === 1
        ? t('birds.untick', { name })
        : t('birds.seenCount', { name, count: times });
  return (
    <article
      className={times ? 'tile seen' : 'tile'}
      data-level={level ?? undefined}
      style={{ '--i': p.index % 24, '--from': origin } as CSSProperties}
    >
      <button
        className="photo"
        aria-label={label}
        aria-pressed={times > 0}
        onClick={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          // From the keyboard there is no pointer position: the middle of the photo.
          const x = e.detail ? e.clientX : r.left + r.width / 2;
          const y = e.detail ? e.clientY : r.top + r.height / 2;
          setOrigin(`${x - r.left}px ${y - r.top}px`);
          p.onPress(bird, { x, y });
        }}
      >
        {photo && <img className="dim" src={photo} alt="" loading="lazy" decoding="async" />}
        {photo && times > 0 && (
          <img className={p.fresh ? 'lit fresh' : 'lit'} src={photo} alt="" decoding="async" />
        )}
        <span className="sheen" />
        <span className="ring" aria-hidden>
          <svg viewBox="0 0 24 24">
            <path d="M6.5 12.5l3.6 3.6 7.4-8" />
          </svg>
        </span>
      </button>
      <div className="words">
        <h2>
          <a
            href={`/species/${bird.id}`}
            onClick={(e) => {
              if (e.metaKey || e.ctrlKey || e.shiftKey) return;
              e.preventDefault();
              takeOff(bird.id, e.currentTarget.closest('.tile'));
              router.push(`/species/${bird.id}`);
            }}
          >
            {name}
          </a>
        </h2>
        <p className="sci">{bird.sci}</p>
        <p className="level">{level ? t(`rarity.levels.${level}`) : t('birds.unrated')}</p>
        {home && (
          <p className="away">
            {km ? t('birds.away', { home, km }) : t('birds.nextDoor', { home })}
          </p>
        )}
      </div>
      {photo && (
        <p className="credit" title={`${bird.photoBy ?? ''}, ${bird.photoLicense ?? ''}`}>
          {bird.photoBy ?? t('common.notAvailable')}, {bird.photoLicense}
        </p>
      )}
    </article>
  );
}
