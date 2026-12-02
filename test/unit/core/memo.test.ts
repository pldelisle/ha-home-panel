// lastOf (src/core/memo.ts): a function remembered for its last arguments, by identity.
import {describe, expect, test} from 'vitest';
import {lastOf} from '../../../src/core/memo.ts';

describe('lastOf', () => {
  test('answers again from memory while its arguments are the very same objects', () => {
    let calls = 0;
    const read = lastOf((a: {n: number}, b: {m: number}) => {
      calls++;
      return a.n + b.m;
    });
    const a = {n: 1};
    const b = {m: 2};
    expect(read(a, b)).toBe(3);
    expect(read(a, b)).toBe(3);
    expect(calls).toBe(1);
  });

  test('works it out again when any argument is another object, even an equal one', () => {
    let calls = 0;
    const read = lastOf((a: {n: number}, b: {m: number}) => {
      calls++;
      return a.n + b.m;
    });
    const a = {n: 1};
    const b = {m: 2};
    read(a, b);
    expect(read({n: 1}, b)).toBe(3);
    expect(read({n: 1}, {m: 5})).toBe(6);
    expect(calls).toBe(3);
    read(a, b);
    expect(calls).toBe(4);
  });

  test('remembers an answer that is undefined, and holds one answer only', () => {
    let calls = 0;
    const read = lastOf((a: object): undefined => {
      calls += a === undefined ? 0 : 1;
      return undefined;
    });
    const a = {};
    read(a);
    read(a);
    expect(calls).toBe(1);
    read({});
    read(a);
    expect(calls).toBe(3);
  });
});
