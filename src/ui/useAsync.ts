import { type DependencyList, useEffect, useState } from 'react';

export type AsyncState<T> =
  { status: 'loading' } | { status: 'ready'; value: T } | { status: 'error'; error: Error };

const same = (a: DependencyList, b: DependencyList) =>
  a.length === b.length && a.every((v, i) => Object.is(v, b[i]));

/**
 * Runs an async function when deps change. Results from stale runs are ignored, and the
 * state reads as loading until the run for the current deps settles.
 */
export function useAsync<T>(fn: () => Promise<T>, deps: DependencyList): AsyncState<T> {
  const [result, setResult] = useState<{ deps: DependencyList; state: AsyncState<T> } | null>(null);
  useEffect(() => {
    let live = true;
    fn().then(
      (value) => live && setResult({ deps, state: { status: 'ready', value } }),
      (e: unknown) =>
        live &&
        setResult({
          deps,
          state: { status: 'error', error: e instanceof Error ? e : new Error(String(e)) },
        }),
    );
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return result && same(result.deps, deps) ? result.state : { status: 'loading' };
}
