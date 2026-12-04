// The rings' geometry at the pure-function seam (spec 38, ADR 0063): readings in, radii and dash strings out, as literals.
import {describe, expect, test} from 'vitest';
import {fractionOf, ringsLayout} from '../../../../src/features/energy/rings-layout.ts';
import type {RingKey, RingReading} from '../../../../src/features/energy/rings.ts';

const typical = (key: RingKey, today: number, kwh = 10): RingReading => ({key, today, goal: {kind: 'typical', kwh}});
/** One heating ring at a fraction of a 10 kWh goal. */
const at = (fraction: number) => ringsLayout([typical('heat', fraction * 10)]).arcs[0];

describe('fractionOf', () => {
  test('today over a typical goal; null while learning or with no goal', () => {
    expect(fractionOf(typical('heat', 12.8))).toBeCloseTo(1.28);
    expect(fractionOf({key: 'wh', today: 2, goal: {kind: 'learning', days: 3, needed: 7}})).toBeNull();
    expect(fractionOf({key: 'heat', today: 0.1, goal: {kind: 'none'}})).toBeNull();
  });
});

describe('ringsLayout', () => {
  test('three rings in a 132 box, a stroke of 12 and a gap of 3, outermost first', () => {
    const geometry = ringsLayout([typical('heat', 5), typical('wh', 5), typical('ev', 5)]);
    expect(geometry).toMatchObject({size: 132, center: 66, stroke: 12});
    expect(geometry.arcs.map(arc => [arc.key, arc.r, arc.around])).toEqual([
      ['heat', 60, 377],
      ['wh', 45, 282.7],
      ['ev', 30, 188.5],
    ]);
  });

  test('one and two rings take the outer places', () => {
    expect(ringsLayout([typical('wh', 1)]).arcs.map(arc => arc.r)).toEqual([60]);
    expect(ringsLayout([typical('heat', 1), typical('ev', 1)]).arcs.map(arc => arc.r)).toEqual([60, 45]);
  });

  test('another size scales the radii', () => {
    expect(ringsLayout([typical('heat', 1)], 200).arcs[0].r).toBe(94);
  });

  test('0 draws no lap, 1 % the 2 % minimum, 50 % half, 100 % a full lap and no second', () => {
    expect(at(0)).toMatchObject({first: null, second: null});
    expect(at(0.01)).toMatchObject({first: '7.5 377', second: null});
    expect(at(0.5)).toMatchObject({first: '188.5 377', second: null});
    expect(at(1)).toMatchObject({first: '377 377', second: null});
  });

  test('past 100 % the second lap starts; at two laps and beyond it is full', () => {
    expect(at(1.28)).toMatchObject({first: '377 377', second: '105.6 377'});
    expect(at(2.5)).toMatchObject({first: '377 377', second: '377 377'});
  });

  test('learning and no goal draw the track alone', () => {
    const arcs = ringsLayout([
      {key: 'heat', today: 4, goal: {kind: 'none'}},
      {key: 'wh', today: 4, goal: {kind: 'learning', days: 2, needed: 7}},
    ]).arcs;
    expect(arcs.map(arc => [arc.first, arc.second])).toEqual([
      [null, null],
      [null, null],
    ]);
  });

  test('the same input gives equal strings, so a render writes no attribute', () => {
    const a = ringsLayout([typical('heat', 6.9)]).arcs[0];
    const b = ringsLayout([typical('heat', 6.9)]).arcs[0];
    expect(a.first === b.first && a.around === b.around).toBe(true);
  });

  test('over fractions 0 to 3: no lap is longer than the ring, and the second is null up to and including 1', () => {
    for (let step = 0; step <= 300; step++) {
      const fraction = step / 100;
      const arc = at(fraction);
      const length = (dash: string | null) => (dash === null ? 0 : Number(dash.split(' ')[0]));
      expect(length(arc.first)).toBeLessThanOrEqual(arc.around);
      expect(length(arc.second)).toBeLessThanOrEqual(arc.around);
      if (fraction <= 1) expect(arc.second).toBeNull();
    }
  });
});
