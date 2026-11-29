/** target に指数関数的に近づける。フレームレートに依存しない。 */
export function approach(current: number, target: number, dt: number, rate: number): number {
  return current + (target - current) * (1 - Math.exp(-rate * dt));
}

export function isSettled(current: number, target: number): boolean {
  return Math.abs(current - target) < 1e-3;
}

export function smoothstep(t: number): number {
  const x = Math.min(Math.max(t, 0), 1);
  return x * x * (3 - 2 * x);
}

/**
 * hover 中のアニメーションの進み具合。
 * hover を外すと blend が 0 に戻り、戻りきったら経過時間もリセットする。
 */
export function createHoverClock(rate = 7) {
  let blend = 0;
  let time = 0;
  return {
    get blend() {
      return blend;
    },
    get time() {
      return time;
    },
    /** @returns まだ動き続けるなら true */
    update(dt: number, active: boolean): boolean {
      const target = active ? 1 : 0;
      blend = approach(blend, target, dt, rate);
      if (active) {
        time += dt;
        return true;
      }
      if (isSettled(blend, 0)) {
        blend = 0;
        time = 0;
        return false;
      }
      time += dt;
      return true;
    },
  };
}
