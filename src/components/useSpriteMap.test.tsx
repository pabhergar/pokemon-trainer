// @vitest-environment jsdom
import { act, cleanup, render, waitFor } from '@testing-library/react';
import { useEffect } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Pokemon } from '../types';
import { loadGenerations } from '../data';
import { useSpriteMap, type SpriteMapStore } from './useSpriteMap';

vi.mock('../data', () => ({
  loadGenerations: vi.fn(),
}));

const loadGenerationsMock = vi.mocked(loadGenerations);

interface HarnessProps {
  generations: number[];
  onStore: (store: SpriteMapStore) => void;
}

function Harness({ generations, onStore }: HarnessProps) {
  const store = useSpriteMap(generations);

  useEffect(() => {
    onStore(store);
  }, [store, onStore]);

  return null;
}

interface Deferred<T> {
  promise: Promise<T>;
  resolve: (value: T) => void;
  reject: (reason?: unknown) => void;
}

function deferred<T>(): Deferred<T> {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function pokemon(id: number, generation: number): Pokemon {
  return {
    id,
    name: `Pokemon ${id}`,
    generation,
    sprite: `data:image/png;base64,sprite-${id}`,
  };
}

function capture() {
  let latest: SpriteMapStore | undefined;
  const onStore = (store: SpriteMapStore) => {
    latest = store;
  };
  return {
    onStore,
    get store(): SpriteMapStore {
      if (!latest) throw new Error('store was not captured');
      return latest;
    },
  };
}

beforeEach(() => {
  loadGenerationsMock.mockReset();
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('useSpriteMap', () => {
  it('surfaces a failed generation without marking it resolved', async () => {
    const load = deferred<Pokemon[]>();
    loadGenerationsMock.mockReturnValueOnce(load.promise);
    const captured = capture();

    render(<Harness generations={[1]} onStore={captured.onStore} />);

    expect(loadGenerationsMock).toHaveBeenCalledTimes(1);
    expect(loadGenerationsMock).toHaveBeenCalledWith([1]);

    await act(async () => {
      load.reject(new Error('network failure'));
      await load.promise.catch(() => undefined);
    });

    await waitFor(() => expect(captured.store.failed.has(1)).toBe(true));
    expect(captured.store.resolved.has(1)).toBe(false);
    expect(captured.store.sprites.size).toBe(0);
    expect(loadGenerationsMock).toHaveBeenCalledTimes(1);
  });

  it('retries on an ids change, merges sprites and does not refetch resolved generations', async () => {
    const first = deferred<Pokemon[]>();
    const second = deferred<Pokemon[]>();
    loadGenerationsMock
      .mockReturnValueOnce(first.promise)
      .mockReturnValueOnce(second.promise);
    const captured = capture();

    const { rerender } = render(
      <Harness generations={[1]} onStore={captured.onStore} />,
    );

    await act(async () => {
      first.reject(new Error('first load failed'));
      await first.promise.catch(() => undefined);
    });
    await waitFor(() => expect(captured.store.failed.has(1)).toBe(true));

    // A new ids value retries the failed generation together with the new one.
    rerender(<Harness generations={[1, 2]} onStore={captured.onStore} />);
    await waitFor(() => expect(loadGenerationsMock).toHaveBeenCalledTimes(2));
    expect(loadGenerationsMock).toHaveBeenLastCalledWith([1, 2]);

    await act(async () => {
      second.resolve([pokemon(1, 1), pokemon(2, 2)]);
      await second.promise;
    });
    await waitFor(() =>
      expect(
        captured.store.resolved.has(1) && captured.store.resolved.has(2),
      ).toBe(true),
    );

    expect(captured.store.failed.size).toBe(0);
    expect(captured.store.sprites.get(1)).toEqual(pokemon(1, 1));
    expect(captured.store.sprites.get(2)).toEqual(pokemon(2, 2));

    // Re-requesting already resolved generations is a no-op.
    act(() => {
      captured.store.requestGenerations([1, 2]);
    });
    expect(loadGenerationsMock).toHaveBeenCalledTimes(2);

    // Rerendering with the same key does not trigger another request.
    rerender(<Harness generations={[1, 2]} onStore={captured.onStore} />);
    expect(loadGenerationsMock).toHaveBeenCalledTimes(2);

    // A new generation only requests the missing chunk; 1 and 2 stay cached.
    const third = deferred<Pokemon[]>();
    loadGenerationsMock.mockReturnValueOnce(third.promise);
    rerender(<Harness generations={[1, 2, 3]} onStore={captured.onStore} />);
    await waitFor(() => expect(loadGenerationsMock).toHaveBeenCalledTimes(3));
    expect(loadGenerationsMock).toHaveBeenLastCalledWith([3]);

    await act(async () => {
      third.resolve([pokemon(3, 3)]);
      await third.promise;
    });
    await waitFor(() => expect(captured.store.resolved.has(3)).toBe(true));

    expect(captured.store.sprites.get(2)).toEqual(pokemon(2, 2));
    // No runaway requests after the successful loads settle.
    expect(loadGenerationsMock).toHaveBeenCalledTimes(3);
  });
});
