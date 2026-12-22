import './birds.css';

import { AtkinsonHyperlegibleNext_600SemiBold } from '@expo-google-fonts/atkinson-hyperlegible-next/600SemiBold';
import { AtkinsonHyperlegibleNext_800ExtraBold } from '@expo-google-fonts/atkinson-hyperlegible-next/800ExtraBold';
import { useFonts } from 'expo-font';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useJournal } from '@/db/DataProvider';
import type { BirdRow } from '@/db/reference/birdList';
import {
  birdsToFind,
  climbAt,
  countLevels,
  filterBirds,
  levelOf,
  listedName,
} from '@/domain/catalog/birdList';
import type { Show, SortBy } from '@/domain/catalog/birdList';
import { RARITY_LEVELS, type RarityLevel } from '@/domain/rarity/score';
import { restore, softDelete } from '@/features/journal/repo';
import { readLastSky } from '@/web/curtain.web';

import { FeatherCard, RemoveCard, type Spot, TickCard, VisitorCard } from './cards.web';
import { BirdGrid, type View } from './BirdGrid.web';
import { VISITORS } from './scene';
import { saveTick, type Tick } from './tick';
import { type ListChoice, useBirds, useNotice } from './useBirds';
import { useSky } from './useSky.web';
import { useWeather } from './useWeather.web';

const LISTS = ['here', 'neighbors', 'continent', 'world'] as const;
const SHOWS: Show[] = ['all', 'seen', 'missing'];
const VIEWS: View[] = ['photos', 'lines'];
const SORTS: SortBy[] = ['common', 'rarity', 'family', 'name'];
const WAYS = [
  { to: '/journal', label: 'tabs.journal' },
  { to: '/map', label: 'tabs.map' },
  { to: '/stats', label: 'tabs.stats' },
  { to: '/settings', label: 'settings.title' },
] as const;

interface Pick {
  bird: BirdRow;
  at: Spot;
}
interface Notice {
  text: string;
  undo: () => Promise<void>;
}

/** The list of all birds, on glass windows in front of the sky: tick the ones you have met. */
export function BirdsScreen() {
  const { t, i18n } = useTranslation();
  const journal = useJournal();
  const [choice, setChoice] = useState<ListChoice>('here');
  const list = useBirds(choice);
  const { birds, seen, seenIds, scoreOf, lang, countryNames, listName } = list;
  const num = useMemo(() => new Intl.NumberFormat(i18n.language), [i18n.language]);
  useFonts({ AtkinsonHyperlegibleNext_600SemiBold, AtkinsonHyperlegibleNext_800ExtraBold });

  const [level, setLevel] = useState<RarityLevel | null>(null);
  const [show, setShow] = useState<Show>('all');
  const [sort, setSort] = useState<SortBy>('common');
  const [view, setView] = useState<View>('photos');
  const [query, setQuery] = useState('');
  const [fresh, setFresh] = useState<string | null>(null);
  // Guessed from the clock until the scene knows where the sun is.
  const [dark, setDark] = useState(() => readLastSky()?.dark ?? new Date().getHours() % 19 < 7);
  const [ticking, setTicking] = useState<Pick | null>(null);
  const [removing, setRemoving] = useState<Pick | null>(null);
  const [met, setMet] = useState<{ visitor: number; at: Spot } | null>(null);
  const [falling, setFalling] = useState(false);
  const [caught, setCaught] = useState<BirdRow | null>(null);
  const [notice, setNotice] = useNotice<Notice>();

  const back = useRef<HTMLCanvasElement>(null);
  const front = useRef<HTMLCanvasElement>(null);
  const left = useRef<HTMLElement>(null);
  const right = useRef<HTMLElement>(null);
  const visitors = useRef<(HTMLButtonElement | null)[]>([]);
  const plume = useRef<HTMLButtonElement>(null);

  const {
    skyRef,
    open: sky3d,
    running,
    last,
  } = useSky(birds != null, back, front, {
    onTheme: setDark,
    onVisitors: (at) => {
      at.forEach((spot, i) => {
        const el = visitors.current[i];
        if (!el) return;
        el.hidden = !spot;
        if (spot) el.style.transform = `translate(${spot.x - 42}px, ${spot.y - 64}px)`;
      });
      setMet((m) => (m && !at[m.visitor] ? null : m));
    },
    onFeather: (at) => {
      setFalling(at != null);
      if (at && plume.current)
        plume.current.style.transform = `translate(${at.x - 45}px, ${at.y - 45}px)`;
    },
  });

  useEffect(() => {
    if (running) skyRef.current?.setWindows([left.current, right.current]);
  }, [skyRef, running]);
  // Whole degrees: enough for the sun and the stars, and the clouds do not jump with the GPS.
  const lat = list.fix ? Math.round(list.fix.lat) : null;
  const lon = list.fix ? Math.round(list.fix.lon) : null;
  useEffect(() => {
    if (running && lat != null && lon != null) skyRef.current?.setPlace(lat, lon);
  }, [skyRef, running, lat, lon]);
  const weather = useWeather(list.fix, running);
  useEffect(() => {
    if (running) skyRef.current?.setWeather(weather);
  }, [skyRef, running, weather]);
  // The flock is everything seen, wherever.
  useEffect(() => {
    if (running) skyRef.current?.setFlock(seenIds.size);
  }, [skyRef, running, seenIds]);
  useFocusEffect(
    useCallback(() => {
      const sky = skyRef.current;
      sky?.setPaused(false);
      return () => sky?.setPaused(true);
      // `running`: the scene that is there now.
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [skyRef, running]),
  );

  const counts = useMemo(
    () => countLevels(birds ?? [], seenIds, scoreOf),
    [birds, seenIds, scoreOf],
  );
  const seenHere = useMemo(
    () => (birds ?? []).filter((b) => seenIds.has(b.id)).length,
    [birds, seenIds],
  );
  const shown = useMemo(
    () => filterBirds(birds ?? [], seenIds, scoreOf, { query, level, show, sort, lang }),
    [birds, seenIds, scoreOf, query, level, show, sort, lang],
  );

  const top = useRef(0);
  const climb = useCallback(
    (index: number) => {
      top.current = index;
      const height = climbAt(shown, index, scoreOf, sort);
      if (height) skyRef.current?.climb(height.level, height.part);
    },
    [skyRef, shown, scoreOf, sort],
  );
  useEffect(() => climb(top.current), [climb, running]);

  const placeName = (l: ListChoice) =>
    l === 'neighbors' || l === 'world' ? t(`birds.${l}`) : (listName(l) ?? '…');
  const go = (next: ListChoice) => {
    if (next === choice) return;
    setChoice(next);
    setLevel(null);
    setCaught(null); // it belongs to the list that was there
    skyRef.current?.depart({ x: innerWidth * 0.15, y: innerHeight * 0.3 });
  };

  const press = (bird: BirdRow, at: Spot) => {
    const sightings = seen.get(bird.id) ?? [];
    if (sightings.length === 0) setTicking({ bird, at });
    else if (sightings.length === 1) setRemoving({ bird, at });
    // Several sightings: they are on the bird's page, to remove one by one.
    else router.push(`/species/${bird.id}`);
  };

  const confirm = async ({ bird, at }: Pick, tick: Omit<Tick, 'speciesId'>) => {
    const id = await saveTick(journal, list.ref, { ...tick, speciesId: bird.id });
    setTicking(null);
    setFresh(bird.id);
    skyRef.current?.celebrate(at);
    setNotice({
      text: t('birds.added', { name: listedName(bird, lang) }),
      undo: () => softDelete(journal, id),
    });
  };

  const remove = async ({ bird }: Pick) => {
    const [id] = seen.get(bird.id) ?? [];
    if (id) {
      await softDelete(journal, id);
      setNotice({
        text: t('birds.removed', { name: listedName(bird, lang) }),
        undo: () => restore(journal, id),
      });
    }
    setRemoving(null);
  };

  const details = (id: string) => {
    setTicking(null); // a modal card would stay on top of the next page
    router.push({ pathname: '/add', params: { taxon: id } });
  };

  const catchFeather = () => {
    skyRef.current?.catchFeather();
    const near = birdsToFind(
      (birds ?? []).filter((b) => b.photo),
      seenIds,
    );
    setCaught(near[Math.floor(Math.random() * near.length)] ?? null);
  };

  const visiting = VISITORS.map((sci) => birds?.find((b) => b.sci === sci));
  const metBird = met ? visiting[met.visitor] : undefined;
  const levelName = (b: BirdRow) => {
    const l = levelOf(scoreOf(b));
    return l ? t(`rarity.levels.${l}`) : t('birds.unrated');
  };
  const isCountry = !LISTS.some((l) => l === choice);
  const others = useMemo(
    () =>
      [...countryNames]
        .filter(([id]) => id !== list.countryId)
        .sort((a, b) => a[1].localeCompare(b[1], lang)),
    [countryNames, list.countryId, lang],
  );
  const placeId = choice === 'here' ? list.countryId : isCountry ? choice : null;

  const open = birds != null;
  const classes = ['sky-page', open && 'open', dark && 'dark', !sky3d && 'plain'];

  return (
    <div
      className={classes.filter(Boolean).join(' ')}
      onPointerDown={(e) => {
        skyRef.current?.skip();
        setMet(null);
        // A click on the open sky lets go a pinch of seeds.
        const onSky = !(e.target as Element).closest('.pane, .card, .toast, .met, button, nav');
        if (sky3d && onSky) skyRef.current?.scatter({ x: e.clientX, y: e.clientY });
      }}
    >
      {last && <img className="last" src={last.image} alt="" />}
      <canvas ref={back} className="sky" aria-hidden />

      <aside ref={left} className="pane count">
        <nav className="lists" aria-label={t('birds.lists')}>
          {LISTS.filter((l) => l !== 'neighbors' || list.hasNeighbors).map((l) => (
            <button key={l} aria-pressed={choice === l} onClick={() => go(l)}>
              {placeName(l)}
            </button>
          ))}
          <select
            className={isCountry ? 'other on' : 'other'}
            aria-label={t('birds.otherCountry')}
            value={isCountry ? choice : ''}
            onChange={(e) => go(e.target.value || 'here')}
          >
            <option value="">{t('birds.otherCountry')}</option>
            {others.map(([id, name]) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
        </nav>
        <h1>
          <Roll value={seenHere} />
          <span className="of">
            {t('birds.of', { count: birds?.length ?? 0, total: num.format(birds?.length ?? 0) })}
          </span>
        </h1>
        <ul className="levels">
          {[...RARITY_LEVELS].reverse().map((l) => {
            const n = counts[l];
            const width = n.total ? Math.max(n.seen ? 2 : 0, (n.seen / n.total) * 100) : 0;
            return (
              <li key={l}>
                <button
                  aria-pressed={level === l}
                  data-level={l}
                  onClick={() => setLevel(level === l ? null : l)}
                >
                  <span className="label">{t(`rarity.levels.${l}`)}</span>
                  <span className="tally">
                    {num.format(n.seen)} / {num.format(n.total)}
                  </span>
                  <span className="bar">
                    <i style={{ width: `${width}%` }} />
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
        <button
          className="go"
          onClick={() => router.push(placeId ? `/region/${placeId}` : '/places')}
        >
          {t('birds.places')}
        </button>
      </aside>

      <main ref={right} className="pane list">
        <header className="tools">
          <input
            type="search"
            value={query}
            placeholder={t('birds.search')}
            aria-label={t('birds.search')}
            onChange={(e) => setQuery(e.target.value)}
          />
          <span className="results" role="status">
            {t('birds.results', { count: shown.length, n: num.format(shown.length) })}
          </span>
          <Choice
            label={t('birds.showLabel')}
            value={show}
            options={SHOWS.map((s) => [s, t(`birds.show.${s}`)])}
            onChange={setShow}
          />
          <Choice
            label={t('birds.viewLabel')}
            value={view}
            options={VIEWS.map((v) => [v, t(`birds.view.${v}`)])}
            onChange={setView}
          />
          <select
            value={sort}
            aria-label={t('birds.sortLabel')}
            onChange={(e) => setSort(e.target.value as SortBy)}
          >
            {SORTS.map((s) => (
              <option key={s} value={s}>
                {t(`birds.sort.${s}`)}
              </option>
            ))}
          </select>
        </header>
        {birds && shown.length === 0 && (
          <p className="none">
            {t('birds.none')}
            <button
              onClick={() => {
                setQuery('');
                setLevel(null);
                setShow('all');
              }}
            >
              {t('birds.clear')}
            </button>
          </p>
        )}
        <BirdGrid
          key={`${choice}-${view}-${level}-${sort}`}
          birds={shown as BirdRow[]}
          view={view}
          seen={seen}
          fresh={fresh}
          levelOf={(b) => levelOf(scoreOf(b))}
          countryNames={countryNames}
          onTop={climb}
          onPress={press}
        />
      </main>

      <nav className="ways" aria-label={t('birds.title')}>
        <button className="main" onClick={() => router.push('/add')}>
          {t('tabs.add')}
        </button>
        {WAYS.map((w) => (
          <button key={w.to} onClick={() => router.push(w.to)}>
            {t(w.label)}
          </button>
        ))}
      </nav>

      <canvas ref={front} className="air" aria-hidden />
      {VISITORS.map((sci, i) => (
        <button
          key={sci}
          ref={(el) => {
            visitors.current[i] = el;
          }}
          className="percher"
          hidden
          aria-label={visiting[i] ? listedName(visiting[i], lang) : sci}
          onPointerDown={(e) => e.stopPropagation()}
          onClick={() => {
            const at = skyRef.current?.greet(i);
            if (at) setMet({ visitor: i, at });
          }}
        />
      ))}
      {met && metBird && (
        <VisitorCard
          name={listedName(metBird, lang)}
          sci={metBird.sci}
          at={met.at}
          seen={seenIds.has(metBird.id)}
          level={levelName(metBird)}
          onSeeds={() => {
            const side = met.at.x > innerWidth / 2 ? -60 : 60;
            skyRef.current?.scatter({ x: met.at.x + side, y: met.at.y - 60 });
            setMet(null);
          }}
          onSaw={() => {
            setMet(null);
            setTicking({ bird: metBird, at: met.at });
          }}
        />
      )}
      <button
        ref={plume}
        className="plume"
        hidden={!falling || caught != null || ticking != null}
        aria-label={t('birds.feather.catch')}
        onClick={catchFeather}
      />
      {caught && (
        <FeatherCard
          bird={caught}
          name={listedName(caught, lang)}
          level={levelName(caught)}
          place={placeName(choice)}
          onClose={() => setCaught(null)}
          onSaw={() => {
            setCaught(null);
            setTicking({ bird: caught, at: { x: innerWidth / 2, y: innerHeight / 2 } });
          }}
        />
      )}
      {ticking && (
        <TickCard
          name={listedName(ticking.bird, lang)}
          at={ticking.at}
          fix={list.fix}
          countries={[...countryNames].sort((a, b) => a[1].localeCompare(b[1], lang))}
          onConfirm={(tick) => confirm(ticking, tick)}
          onDetails={() => details(ticking.bird.id)}
          onClose={() => setTicking(null)}
        />
      )}
      {removing && (
        <RemoveCard
          name={listedName(removing.bird, lang)}
          observationId={seen.get(removing.bird.id)?.[0] ?? null}
          onConfirm={() => remove(removing)}
          onClose={() => setRemoving(null)}
        />
      )}
      {notice && (
        <div className="toast" role="status">
          {notice.text}
          <button
            onClick={() => {
              setNotice(null);
              setFresh(null);
              void notice.undo();
            }}
          >
            {t('birds.undo')}
          </button>
        </div>
      )}
    </div>
  );
}

function Choice<K extends string>(p: {
  label: string;
  value: K;
  options: [K, string][];
  onChange: (k: K) => void;
}) {
  return (
    <div className="choice" role="group" aria-label={p.label}>
      {p.options.map(([k, text]) => (
        <button key={k} type="button" aria-pressed={p.value === k} onClick={() => p.onChange(k)}>
          {text}
        </button>
      ))}
    </div>
  );
}

/** A counter whose digits turn like the wheels of an odometer. */
function Roll({ value }: { value: number }) {
  const digits = String(value).split('');
  return (
    <span className="number" aria-label={String(value)} role="text">
      {digits.map((d, i) => (
        <span key={digits.length - i} className="wheel" aria-hidden>
          <span style={{ transform: `translateY(${-Number(d) * 10}%)` }}>
            {Array.from({ length: 10 }, (_, n) => (
              <b key={n}>{n}</b>
            ))}
          </span>
        </span>
      ))}
    </span>
  );
}
