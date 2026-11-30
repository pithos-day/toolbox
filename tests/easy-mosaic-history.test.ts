import { describe, expect, it } from 'vitest';
import { History } from '../src/tools/easy-mosaic/history.ts';

describe('History', () => {
  it('記録した順に戻し、戻した分をやり直せる', () => {
    const history = new History('a');
    history.commit('b');
    history.commit('c');
    expect(history.undo()).toBe('b');
    expect(history.undo()).toBe('a');
    expect(history.undo()).toBeUndefined();
    expect(history.redo()).toBe('b');
    expect(history.redo()).toBe('c');
    expect(history.redo()).toBeUndefined();
  });

  it('同じ状態は記録しない', () => {
    const history = new History('a');
    expect(history.commit('a')).toBe(false);
    expect(history.canUndo).toBe(false);
  });

  it('戻した後に記録すると、やり直しの分は消える', () => {
    const history = new History('a');
    history.commit('b');
    history.undo();
    history.commit('c');
    expect(history.canRedo).toBe(false);
    expect(history.undo()).toBe('a');
  });

  it('遡れるのは 100 回まで', () => {
    const history = new History('0');
    for (let i = 1; i <= 150; i++) history.commit(String(i));
    let last: string | undefined;
    while (history.canUndo) last = history.undo();
    expect(last).toBe('50');
  });

  it('reset で履歴を捨てる', () => {
    const history = new History('a');
    history.commit('b');
    history.reset('x');
    expect(history.canUndo).toBe(false);
    expect(history.canRedo).toBe(false);
  });
});
