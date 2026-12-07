import { describe, expect, it } from 'vitest';
import {
  clampLength,
  DEFAULT_LENGTH,
  generateDigits,
  lengthCookie,
  MAX_LENGTH,
  readLength,
} from '../src/tools/random-number/digits.ts';

/** 決まった値を順に返す fill。 */
function sequence(values: number[]) {
  let index = 0;
  return (array: Uint8Array) => {
    for (let i = 0; i < array.length; i++) array[i] = values[index++ % values.length] ?? 0;
  };
}

describe('generateDigits', () => {
  it('指定した桁数の数字だけの文字列を作る', () => {
    for (const length of [1, 3, 20, MAX_LENGTH]) {
      expect(generateDigits(length)).toMatch(new RegExp(`^\\d{${length}}$`));
    }
  });

  it('250 以上の値は捨てて、偏らないようにする', () => {
    expect(generateDigits(4, sequence([255, 7, 250, 13, 249, 0]))).toBe('7390');
  });

  it('先頭の 0 も残す', () => {
    expect(generateDigits(3, sequence([0, 10, 5]))).toBe('005');
  });
});

describe('clampLength', () => {
  it('範囲の外や小数を整数の範囲内にそろえる', () => {
    expect(clampLength(0)).toBe(1);
    expect(clampLength(1000)).toBe(MAX_LENGTH);
    expect(clampLength(4.4)).toBe(4);
    expect(clampLength(Number.NaN)).toBe(DEFAULT_LENGTH);
  });
});

describe('cookie', () => {
  it('書いた桁数を読み戻せる', () => {
    const [pair = ''] = lengthCookie(8).split(';');
    expect(readLength(`theme=dark; ${pair}; other=1`)).toBe(8);
  });

  it('なければ既定の桁数、壊れていてもそろえる', () => {
    expect(readLength('')).toBe(DEFAULT_LENGTH);
    expect(readLength('random-number-length=abc')).toBe(DEFAULT_LENGTH);
    expect(readLength('random-number-length=999')).toBe(MAX_LENGTH);
  });
});
