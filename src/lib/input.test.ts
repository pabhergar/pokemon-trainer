import { describe, expect, it } from 'vitest';
import { getAnswerInputProps, type AnswerInputProps } from './input';

function expectSpreadable(props: AnswerInputProps): void {
  expect(props.type).toBe('text');
  expect(typeof props.spellCheck).toBe('boolean');

  for (const key of [
    'inputMode',
    'autoComplete',
    'autoCorrect',
    'autoCapitalize',
    'enterKeyHint',
  ] as const) {
    expect(typeof props[key], key).toBe('string');
    expect(props[key], key).not.toBe('');
  }

  for (const [key, value] of Object.entries(props)) {
    expect(value, key).toBeDefined();
  }
}

describe('getAnswerInputProps', () => {
  it('requests a numeric keyboard and numeric pattern for name-to-number', () => {
    const props = getAnswerInputProps('name-to-number');

    expect(props.inputMode).toBe('numeric');
    expect(props.pattern).toBe('[0-9#]*');

    const numericPattern = new RegExp(`^(?:${props.pattern})$`);
    expect(numericPattern.test('25')).toBe(true);
    expect(numericPattern.test('#0025')).toBe(true);
    expect(numericPattern.test('')).toBe(true);
    expect(numericPattern.test('Pikachu')).toBe(false);
  });

  it('disables mobile rewriting aids and asks for the send key in both directions', () => {
    for (const direction of ['name-to-number', 'number-to-name'] as const) {
      expect(getAnswerInputProps(direction)).toMatchObject({
        autoComplete: 'off',
        autoCorrect: 'off',
        autoCapitalize: 'off',
        spellCheck: false,
        enterKeyHint: 'send',
      });
    }
  });

  it('uses a plain text keyboard without a numeric pattern for number-to-name', () => {
    const props = getAnswerInputProps('number-to-name');

    expect(props.inputMode).toBe('text');
    expect(props.pattern).toBeUndefined();
    expect('pattern' in props).toBe(false);
  });

  it('returns only values that can be spread onto an input element', () => {
    expectSpreadable(getAnswerInputProps('name-to-number'));
    expectSpreadable(getAnswerInputProps('number-to-name'));
  });
});
