/** 取り消しで遡れる回数。 */
const LIMIT = 100;

/**
 * 元に戻す・やり直すための履歴。状態は文字列（JSON など）で受け取り、
 * 前と同じなら記録しない。
 */
export class History {
  private past: string[] = [];
  private future: string[] = [];
  private current: string;

  constructor(initial: string) {
    this.current = initial;
  }

  get canUndo(): boolean {
    return this.past.length > 0;
  }

  get canRedo(): boolean {
    return this.future.length > 0;
  }

  /** 新しい状態を記録する。変わっていなければ何もせず false を返す。 */
  commit(state: string): boolean {
    if (state === this.current) return false;
    this.past.push(this.current);
    if (this.past.length > LIMIT) this.past.shift();
    this.future = [];
    this.current = state;
    return true;
  }

  /** ひとつ前の状態。なければ undefined。 */
  undo(): string | undefined {
    const previous = this.past.pop();
    if (previous === undefined) return undefined;
    this.future.push(this.current);
    this.current = previous;
    return previous;
  }

  /** 取り消した状態をやり直す。なければ undefined。 */
  redo(): string | undefined {
    const next = this.future.pop();
    if (next === undefined) return undefined;
    this.past.push(this.current);
    this.current = next;
    return next;
  }

  /** 履歴を捨てて、state から始め直す。 */
  reset(state: string): void {
    this.past = [];
    this.future = [];
    this.current = state;
  }
}
