// The edit controller's undo stack (src/shell/undo-stack.ts): the last twenty entries, newest first out. Entries are literals.
import {describe, expect, test} from 'vitest';
import {UndoStack, UNDO_LIMIT} from '../../../src/shell/undo-stack.ts';

describe('UndoStack', () => {
  test('starts empty, and takes back the newest entry first', () => {
    const stack = new UndoStack<string>();
    expect(stack.size).toBe(0);
    expect(stack.pop()).toBeUndefined();
    stack.push('a');
    stack.push('b');
    expect(stack.peek()).toBe('b');
    expect(stack.pop()).toBe('b');
    expect(stack.pop()).toBe('a');
    expect(stack.size).toBe(0);
  });

  test('keeps the last twenty: the twenty-first pushes the oldest out', () => {
    const stack = new UndoStack<number>();
    for (let i = 1; i <= 21; i++) stack.push(i);
    expect(UNDO_LIMIT).toBe(20);
    expect(stack.size).toBe(20);
    const all: number[] = [];
    for (let e = stack.pop(); e !== undefined; e = stack.pop()) all.push(e);
    expect(all[0]).toBe(21);
    expect(all.at(-1)).toBe(2);
  });

  test('clear empties it', () => {
    const stack = new UndoStack<string>();
    stack.push('a');
    stack.clear();
    expect(stack.size).toBe(0);
    expect(stack.peek()).toBeUndefined();
  });

  test('drop takes out the entries a test names, in any place, and keeps the order of the rest', () => {
    const stack = new UndoStack<number>();
    for (const n of [1, 2, 3, 4, 5, 6]) stack.push(n);
    expect(stack.drop(n => n % 2 === 0)).toBe(true);
    expect(stack.drop(n => n > 100)).toBe(false);
    expect(stack.size).toBe(3);
    expect(stack.pop()).toBe(5);
    expect(stack.pop()).toBe(3);
    expect(stack.pop()).toBe(1);
  });
});
