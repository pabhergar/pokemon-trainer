import type { Pokemon } from '../types';

export type SpriteSize = 'sm' | 'md' | 'lg' | 'xl';

export interface SpriteProps {
  pokemon?: Pokemon;
  size?: SpriteSize;
  /** Render the sprite as a solid black silhouette. */
  silhouette?: boolean;
  /** Accessible label. When omitted the sprite is treated as decorative. */
  label?: string;
  className?: string;
}

/**
 * Pixel-art sprite renderer. Uses the embedded data URI when available and a
 * stable placeholder otherwise so the layout never jumps.
 */
export default function Sprite({
  pokemon,
  size = 'md',
  silhouette = false,
  label,
  className,
}: SpriteProps) {
  const classes = [
    'sprite',
    `sprite--${size}`,
    silhouette ? 'sprite--silhouette' : '',
    className ?? '',
  ]
    .filter(Boolean)
    .join(' ');

  if (!pokemon) {
    return (
      <span
        className={`${classes} sprite--placeholder`}
        role={label ? 'img' : undefined}
        aria-label={label}
        aria-hidden={label ? undefined : true}
      >
        ?
      </span>
    );
  }

  return (
    <img
      className={classes}
      src={pokemon.sprite}
      alt={label ?? ''}
      aria-hidden={label ? undefined : true}
      style={silhouette ? { filter: 'brightness(0)' } : undefined}
      draggable={false}
      decoding="async"
    />
  );
}
