import { useCallback, useEffect, useRef, useState } from 'react';
import { loadGenerations } from '../data';
import type { Pokemon } from '../types';

interface SpriteStoreState {
  sprites: Map<number, Pokemon>;
  resolved: Set<number>;
  failed: Set<number>;
}

export interface SpriteMapStore {
  sprites: ReadonlyMap<number, Pokemon>;
  /** Generations loaded successfully. */
  resolved: ReadonlySet<number>;
  /** Generations whose last load failed; placeholders are shown meanwhile. */
  failed: ReadonlySet<number>;
  requestGenerations: (generations: number[]) => void;
}

/**
 * Lazily loads generation chunks and exposes their sprites as an id -> Pokémon
 * map. Requests are deduplicated. A failed generation is released from the
 * in-flight set so a later ids/question change can retry it, while the UI keeps
 * placeholders in the meantime.
 */
export function useSpriteMap(
  initialGenerations: readonly number[],
): SpriteMapStore {
  const [store, setStore] = useState<SpriteStoreState>(() => ({
    sprites: new Map(),
    resolved: new Set(),
    failed: new Set(),
  }));
  const requestedRef = useRef<Set<number>>(new Set());
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const requestGenerations = useCallback((generations: number[]) => {
    const pending: number[] = [];

    for (const generation of generations) {
      if (!Number.isInteger(generation) || generation < 1) continue;
      if (requestedRef.current.has(generation)) continue;
      requestedRef.current.add(generation);
      pending.push(generation);
    }

    if (pending.length === 0) return;

    loadGenerations(pending)
      .then((pokemon) => {
        if (!mountedRef.current) return;
        setStore((previous) => {
          const sprites = new Map(previous.sprites);
          for (const entry of pokemon) {
            sprites.set(entry.id, entry);
          }
          const resolved = new Set(previous.resolved);
          const failed = new Set(previous.failed);
          for (const generation of pending) {
            resolved.add(generation);
            failed.delete(generation);
          }
          return { sprites, resolved, failed };
        });
      })
      .catch(() => {
        for (const generation of pending) {
          requestedRef.current.delete(generation);
        }
        if (!mountedRef.current) return;
        setStore((previous) => {
          const failed = new Set(previous.failed);
          for (const generation of pending) {
            failed.add(generation);
          }
          return { sprites: previous.sprites, resolved: previous.resolved, failed };
        });
      });
  }, []);

  const generationKey = initialGenerations.join(',');
  useEffect(() => {
    const generations =
      generationKey === '' ? [] : generationKey.split(',').map(Number);
    requestGenerations(generations);
  }, [generationKey, requestGenerations]);

  return {
    sprites: store.sprites,
    resolved: store.resolved,
    failed: store.failed,
    requestGenerations,
  };
}
