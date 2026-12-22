import { playEffect } from '@/features/sound/effects';
import './birds.css';

import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';

import type { BirdRow } from '@/db/reference/birdList';
import { birdsToFind, levelOf, listedName } from '@/domain/catalog/birdList';
import { useShell } from '@/shell/context.web';

import { FeatherCard, TickCard } from './cards.web';
import { type Notice, useAddBird } from './useAddBird';
import { useBirds, useNotice } from './useBirds';

/** The falling feather can be caught on every page. It leads to a bird that was not seen yet. */
export function FeatherFinder() {
  const { t } = useTranslation();
  const { skyRef, overlay, listen } = useShell();
  const plume = useRef<HTMLButtonElement>(null);
  const [falling, setFalling] = useState(false);
  /** Counts the feathers caught; null while there is no card. */
  const [caught, setCaught] = useState<number | null>(null);

  useEffect(
    () =>
      listen({
        onFeather: (at) => {
          setFalling(at != null);
          if (at && plume.current)
            plume.current.style.transform = `translate(${at.x - 45}px, ${at.y - 45}px)`;
        },
      }),
    [listen],
  );

  if (!overlay) return null;
  return createPortal(
    <div className="sky-page over">
      <button
        ref={plume}
        className="plume"
        data-quiet
        hidden={!falling}
        aria-label={t('birds.feather.catch')}
        // A feather moves: it is caught where it is touched, not where the finger is lifted.
        onPointerDown={() => plume.current?.click()}
        onClick={() => {
          if (!falling) return;
          skyRef.current?.catchFeather();
          setFalling(false);
          setCaught(Date.now());
        }}
      />
      {caught != null && <Found key={caught} onDone={() => setCaught(null)} />}
    </div>,
    overlay,
  );
}

/** The bird a feather leads to. The list is only read once there is a feather. */
function Found({ onDone }: { onDone: () => void }) {
  const list = useBirds('here');
  return list.birds && <Lead list={list} birds={list.birds} onDone={onDone} />;
}

function pick(birds: BirdRow[], seen: ReadonlySet<string>): BirdRow | null {
  const near = birdsToFind(
    birds.filter((b) => b.photo),
    seen,
  );
  return near[Math.floor(Math.random() * near.length)] ?? null;
}

function Lead(p: { list: ReturnType<typeof useBirds>; birds: BirdRow[]; onDone: () => void }) {
  const { list, onDone } = p;
  const { t } = useTranslation();
  const { skyRef } = useShell();
  const { seenIds, scoreOf, lang, countryNames, listName } = list;
  // It stays the same bird when that bird is ticked.
  const [bird] = useState(() => pick(p.birds, seenIds));
  const [step, setStep] = useState<'card' | 'tick' | 'saved'>('card');
  const [notice, setNotice] = useNotice<Notice>();
  const add = useAddBird(list.ref, setNotice);

  useEffect(() => {
    if (step !== 'saved') return;
    const timer = setTimeout(onDone, 7000);
    return () => clearTimeout(timer);
  }, [step, onDone]);

  if (!bird) return null;
  const name = listedName(bird, lang);
  const level = levelOf(scoreOf(bird));
  if (step === 'saved')
    return (
      notice && (
        <div className="toast" role="status">
          {notice.text}
          {notice.id && (
            <button
              onClick={() => {
                router.push(`/sighting/${notice.id}`);
                onDone();
              }}
            >
              {t('birds.edit')}
            </button>
          )}
          <button
            onClick={() => {
              void notice.undo();
              playEffect('undo');
              onDone();
            }}
          >
            {t('birds.undo')}
          </button>
        </div>
      )
    );
  const middle = { x: innerWidth / 2, y: innerHeight / 2 };
  if (step === 'tick')
    return (
      <TickCard
        name={name}
        at={middle}
        fix={list.fix}
        here={list.hereId}
        countries={[...countryNames].sort((a, b) => a[1].localeCompare(b[1], lang))}
        onConfirm={(tick) =>
          add({ id: bird.id, name }, tick, () => {
            setStep('saved');
            skyRef.current?.celebrate(middle);
          })
        }
        onDetails={() => {
          onDone(); // a modal card would stay on top of the next page
          router.push({ pathname: '/add', params: { taxon: bird.id } });
        }}
        onClose={onDone}
      />
    );
  return (
    <FeatherCard
      bird={bird}
      name={name}
      level={level ? t(`rarity.levels.${level}`) : t('birds.unrated')}
      place={listName('here') ?? '…'}
      onClose={onDone}
      onSaw={() => setStep('tick')}
    />
  );
}
