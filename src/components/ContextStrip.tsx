import { getPokemonName } from '../data';
import { contextNeighborIds, formatDexId } from '../lib/display';
import type { Pokemon } from '../types';
import Sprite from './Sprite';

export interface ContextStripProps {
  targetId: number;
  sprites: ReadonlyMap<number, Pokemon>;
}

/**
 * Immediate Pokédex neighbourhood: previous, target and next ids. The target
 * is highlighted and out-of-range neighbours are omitted by `contextNeighborIds`.
 */
export default function ContextStrip({
  targetId,
  sprites,
}: ContextStripProps) {
  const ids = contextNeighborIds(targetId);

  return (
    <ol className="context-strip" aria-label="Contexto inmediato de la Pokédex">
      {ids.map((id) => {
        const pokemon = getPokemonName(id);
        const isTarget = id === targetId;
        const name = pokemon?.name ?? `Pokémon ${id}`;

        return (
          <li
            key={id}
            className={`context-strip__item${isTarget ? ' is-target' : ''}`}
            aria-current={isTarget ? 'true' : undefined}
          >
            <Sprite
              pokemon={sprites.get(id)}
              size="sm"
              label={`${formatDexId(id)} ${name}${isTarget ? ', objetivo' : ''}`}
            />
            <span className="context-strip__id">{formatDexId(id)}</span>
            {isTarget && <span className="context-strip__flag">Objetivo</span>}
          </li>
        );
      })}
    </ol>
  );
}
