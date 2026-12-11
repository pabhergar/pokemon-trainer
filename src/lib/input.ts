import type { InputHTMLAttributes } from 'react';
import type { Direction } from '../types';

/** The subset of `<input>` props that shape the mobile answer field. */
export type AnswerInputProps = Pick<
  InputHTMLAttributes<HTMLInputElement>,
  | 'type'
  | 'inputMode'
  | 'autoComplete'
  | 'autoCorrect'
  | 'autoCapitalize'
  | 'spellCheck'
  | 'enterKeyHint'
  | 'pattern'
>;

/**
 * Answer-field attributes for one prompt direction. `name-to-number` answers
 * are numeric, so they request the numeric keyboard and a numeric pattern;
 * `number-to-name` answers are text. Autocorrect/autocapitalize stay disabled in
 * both cases so mobile keyboards do not rewrite Pokémon names.
 */
export function getAnswerInputProps(direction: Direction): AnswerInputProps {
  const numeric = direction === 'name-to-number';

  return {
    type: 'text',
    inputMode: numeric ? 'numeric' : 'text',
    autoComplete: 'off',
    autoCorrect: 'off',
    autoCapitalize: 'off',
    spellCheck: false,
    enterKeyHint: 'send',
    ...(numeric ? { pattern: '[0-9#]*' } : {}),
  };
}
