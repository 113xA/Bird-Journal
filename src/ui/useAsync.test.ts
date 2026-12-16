import { act, renderHook } from '@testing-library/react-native';

import { latestValue, useAsync } from './useAsync';

describe('latestValue', () => {
  it('prefers the ready value, else the carried-over one', () => {
    expect(latestValue<number>(undefined)).toBeUndefined();
    expect(latestValue<number>({ status: 'loading' })).toBeUndefined();
    expect(latestValue({ status: 'loading', previous: 1 })).toBe(1);
    expect(latestValue({ status: 'ready', value: 2 })).toBe(2);
    expect(latestValue({ status: 'error', error: new Error('x'), previous: 3 })).toBe(3);
  });
});

describe('useAsync', () => {
  // Promises settled by hand, so the loading state between deps changes is observable.
  const pending = new Map<number, { resolve: (v: number) => void; reject: (e: Error) => void }>();
  const load = (n: number) =>
    new Promise<number>((resolve, reject) => pending.set(n, { resolve, reject }));
  const settle = (n: number, ok: boolean) =>
    act(async () => {
      const p = pending.get(n);
      if (ok) p?.resolve(n * 10);
      else p?.reject(new Error('boom'));
    });

  it('keeps the last ready value while new deps load, and after they fail', async () => {
    const { result, rerender } = await renderHook(
      ({ n }: { n: number }) => useAsync(() => load(n), [n]),
      { initialProps: { n: 1 } },
    );
    expect(result.current).toEqual({ status: 'loading', previous: undefined });
    await settle(1, true);
    expect(result.current).toEqual({ status: 'ready', value: 10 });

    await rerender({ n: 2 });
    expect(result.current).toEqual({ status: 'loading', previous: 10 });
    await settle(2, true);
    expect(result.current).toEqual({ status: 'ready', value: 20 });

    await rerender({ n: 3 });
    expect(result.current).toEqual({ status: 'loading', previous: 20 });
    await settle(3, false);
    expect(result.current).toMatchObject({ status: 'error', previous: 20 });

    await rerender({ n: 4 });
    expect(result.current).toEqual({ status: 'loading', previous: 20 });
    await settle(4, false);
    expect(result.current).toMatchObject({ status: 'error', previous: 20 });
  });

  it('ignores a stale run that settles after deps changed', async () => {
    const { result, rerender } = await renderHook(
      ({ n }: { n: number }) => useAsync(() => load(n), [n]),
      { initialProps: { n: 5 } },
    );
    await rerender({ n: 6 });
    await settle(5, true);
    expect(result.current).toEqual({ status: 'loading', previous: undefined });
    await settle(6, true);
    expect(result.current).toEqual({ status: 'ready', value: 60 });
  });
});
