export const DEFAULT_LENGTH = 3;
export const MIN_LENGTH = 1;
export const MAX_LENGTH = 100;

const COOKIE_NAME = 'random-number-length';
/** cookie を残す期間（秒）。1 年。 */
const COOKIE_MAX_AGE = 60 * 60 * 24 * 365;

/** 桁数を範囲内の整数にそろえる。数でなければ既定の桁数にする。 */
export function clampLength(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_LENGTH;
  return Math.min(MAX_LENGTH, Math.max(MIN_LENGTH, Math.round(value)));
}

/**
 * 0〜9 の数字を length 個並べた文字列を作る。先頭が 0 になることもある。
 * fill には crypto.getRandomValues を渡す。偏りが出ないよう、250 以上の値は捨てて引き直す。
 */
export function generateDigits(
  length: number,
  fill: (array: Uint8Array<ArrayBuffer>) => void = (array) => crypto.getRandomValues(array),
): string {
  let digits = '';
  const buffer = new Uint8Array(Math.max(length, 16));
  while (digits.length < length) {
    fill(buffer);
    for (const byte of buffer) {
      if (byte >= 250) continue;
      digits += String(byte % 10);
      if (digits.length === length) break;
    }
  }
  return digits;
}

/** document.cookie の文字列から、保存した桁数を読む。なければ既定の桁数。 */
export function readLength(cookie: string): number {
  for (const part of cookie.split(';')) {
    const [name, value] = part.trim().split('=');
    if (name === COOKIE_NAME && value) return clampLength(Number(value));
  }
  return DEFAULT_LENGTH;
}

/** 桁数を保存する cookie の文字列。document.cookie に代入する。 */
export function lengthCookie(length: number): string {
  return `${COOKIE_NAME}=${clampLength(length)}; Max-Age=${COOKIE_MAX_AGE}; Path=/; SameSite=Lax`;
}
