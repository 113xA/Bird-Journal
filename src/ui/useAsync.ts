import { type DependencyList, useEffect, useState } from 'react';

/** `previous` is the last ready value from earlier deps, kept for stale-while-revalidate. */
export type AsyncState<T> =
  | { status: 'loading'; previous?: T | undefined }
  | { status: 'ready'; value: T }
  | { status: 'error'; error: Error; previous?: T | undefined };

const same = (a: DependencyList, b: DependencyList) =>
  a.length === b.length && a.every((v, i) => Object.is(v, b[i]));

/** The freshest value a state can offer: its ready value, else the one it carried over. */
export const latestValue = <T>(s: AsyncState<T> | undefined): T | undefined =>
  s?.status === 'ready' ? s.value : s?.previous;

/**
 * Runs an async function when deps change. Results from stale runs are ignored, and the
 * state reads as loading until the run for the current deps settles. Loading and error
 * states carry the last ready value as `previous`, so callers can keep showing it.
 */
export function useAsync<T>(fn: () => Promise<T>, deps: DependencyList): AsyncState<T> {
  const [result, setResult] = useState<{ deps: DependencyList; state: AsyncState<T> } | null>(null);
  useEffect(() => {
    let live = true;
    fn().then(
      (value) => live && setResult({ deps, state: { status: 'ready', value } }),
      (e: unknown) =>
        live &&
        setResult((r) => ({
          deps,
          state: {
            status: 'error',
            error: e instanceof Error ? e : new Error(String(e)),
            previous: latestValue(r?.state),
          },
        })),
    );
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return result && same(result.deps, deps)
    ? result.state
    : { status: 'loading', previous: latestValue(result?.state) };
}
