// The chart card's curve layout: which readings are drawn, where the line, the area, the hour marks and the labelled points fall, and which points are labelled.
import {describe, expect, test} from 'vitest';
import {
  cleanPoints,
  curveLayout,
  hourMarks,
  markStep,
  pickLabels,
  type CurvePoint,
} from '../../../src/ui/curve-layout.ts';

const HOUR = 3_600_000;
const BOX = {width: 200, height: 80, margin: 0.2};
// a day of readings every hour from midnight UTC: a hill that peaks at 15:00
const day: CurvePoint[] = Array.from({length: 25}, (_, h) => ({
  t: h * HOUR,
  v: 10 + 8 * Math.sin(((h - 9) / 24) * 2 * Math.PI),
}));

describe('which readings are drawn', () => {
  test('they are put left to right, one for each time, and a reading that is no number is left out', () => {
    const clean = cleanPoints([
      {t: 3, v: 3},
      {t: 1, v: 1},
      {t: 2, v: Number.NaN},
      {t: 1, v: 9},
      {t: Number.POSITIVE_INFINITY, v: 5},
    ]);
    expect(clean.map(p => p.t)).toEqual([1, 3]);
  });
});

describe('the curve', () => {
  test('fewer than two readings are no curve', () => {
    expect(curveLayout([], undefined, BOX).empty).toBe(true);
    expect(curveLayout([{t: 0, v: 1}], undefined, BOX)).toMatchObject({empty: true, line: '', area: '', labels: []});
  });

  test('the line runs from the left edge to the right, and the area is closed down to the floor', () => {
    const l = curveLayout(day, undefined, BOX);
    expect(l.empty).toBe(false);
    expect(l.line.startsWith('M0,')).toBe(true);
    expect(l.line.endsWith(`${BOX.width},${Number(l.line.split(',').pop())}`)).toBe(true);
    expect(l.area.startsWith(l.line)).toBe(true);
    expect(l.area.endsWith(`L${BOX.width},${BOX.height}L0,${BOX.height}Z`)).toBe(true);
  });

  test('the highest reading is at the top margin and the lowest at the bottom one', () => {
    const l = curveLayout(
      [
        {t: 0, v: 5},
        {t: 1, v: 15},
        {t: 2, v: 10},
      ],
      undefined,
      BOX,
      {maxLabels: 3},
    );
    const top = l.labels.find(p => p.v === 15);
    const bottom = l.labels.find(p => p.v === 5);
    expect(top?.y).toBe(BOX.height * BOX.margin);
    expect(bottom?.y).toBe(BOX.height * (1 - BOX.margin));
  });

  test('a flat curve is drawn through the middle', () => {
    const l = curveLayout(
      [
        {t: 0, v: 7},
        {t: 1, v: 7},
      ],
      undefined,
      BOX,
    );
    expect(l.labels.every(p => p.y === BOX.height / 2)).toBe(true);
  });

  test('a second series takes the first one’s scale, so the two are read against each other', () => {
    const l = curveLayout(
      [
        {t: 0, v: 10},
        {t: 10, v: 20},
      ],
      [
        {t: 0, v: 0},
        {t: 10, v: 10},
      ],
      BOX,
      {maxLabels: 2},
    );
    // the second series' low sets the floor: the first's 10 is half way
    expect(l.labels.find(p => p.v === 10)?.y).toBe(BOX.height / 2);
    expect(l.second.startsWith('M0,')).toBe(true);
  });

  test('a second series of one reading has no span and is not drawn', () => {
    const l = curveLayout(day, [{t: 0, v: 1}], BOX);
    expect(l.second).toBe('');
  });
});

describe('the hour marks', () => {
  test('a day takes a mark every two hours at most twelve', () => {
    expect(markStep(24 * HOUR, 12)).toBe(2);
    expect(markStep(12 * HOUR, 12)).toBe(1);
    expect(markStep(7 * 24 * HOUR, 12)).toBe(24);
    expect(markStep(400 * 24 * HOUR, 12)).toBe(24);
  });

  test('they fall on whole hours of the zone, not of UTC', () => {
    // a zone half an hour ahead: its whole hours are at :30 UTC
    const marks = hourMarks(0, 3 * HOUR, 1, 30);
    expect(marks).toEqual([HOUR / 2, 1.5 * HOUR, 2.5 * HOUR]);
  });

  test('a mark at either end of the span is kept', () => {
    expect(hourMarks(0, 2 * HOUR, 1)).toEqual([0, HOUR, 2 * HOUR]);
  });

  test('the layout places them across the box', () => {
    const l = curveLayout(day, undefined, BOX, {maxMarks: 6});
    expect(l.marks[0]).toBe(0);
    expect(l.marks.at(-1)).toBe(BOX.width);
    expect(l.marks.length).toBeLessThanOrEqual(7);
  });
});

describe('the labelled points', () => {
  test('the latest, the highest and the lowest come first, and the rest are spread between', () => {
    const picked = pickLabels(day, 5);
    expect(picked).toHaveLength(5);
    expect(picked.map(p => p.t)).toEqual([...picked.map(p => p.t)].sort((a, b) => a - b));
    expect(picked.at(-1)).toEqual(day[24]);
    expect(picked).toContainEqual(day.reduce((a, b) => (b.v > a.v ? b : a)));
    expect(picked).toContainEqual(day.reduce((a, b) => (b.v < a.v ? b : a)));
  });

  test('no two are closer than a tenth of the span', () => {
    const picked = pickLabels(day, 5, 0.1);
    for (const [i, p] of picked.entries())
      if (i > 0) expect((p.t - picked[i - 1].t) / (24 * HOUR)).toBeGreaterThanOrEqual(0.1);
  });

  test('fewer readings than the most labelled are all labelled that are not crowded', () => {
    expect(
      pickLabels(
        [
          {t: 0, v: 1},
          {t: 100, v: 2},
        ],
        5,
      ),
    ).toHaveLength(2);
    expect(pickLabels([], 5)).toEqual([]);
    expect(pickLabels(day, 0)).toEqual([]);
  });

  test('a label near either edge sits inside the card', () => {
    const l = curveLayout(day, undefined, BOX);
    expect(l.labels.at(-1)?.align).toBe('end');
    const left = curveLayout(day, undefined, BOX, {maxLabels: 5}).labels[0];
    expect(['start', 'middle']).toContain(left.align);
  });
});

describe('a series on a scale of its own, under the curves', () => {
  const power: CurvePoint[] = day.map((p, i) => ({t: p.t, v: i % 6 < 3 ? 1.5 : 0}));

  test('it is drawn from the floor up, its highest reading a share of the height', () => {
    const l = curveLayout(day, undefined, BOX, {under: power});
    expect(l.under.line).not.toBe('');
    expect(l.under.area.startsWith(l.under.line)).toBe(true);
    expect(l.under.area.endsWith(`L${BOX.width},${BOX.height}L0,${BOX.height}Z`)).toBe(true);
    // the highest reading is 38 % of the way up, whatever its unit: 80 - 0.38 * 80, to the tenth
    expect(l.under.line).toContain(',49.6');
    // and a reading of nothing is on the floor
    expect(l.under.line).toContain(`,${BOX.height}`);
  });

  test('its own scale leaves the temperature scale alone', () => {
    expect(curveLayout(day, undefined, BOX, {under: power}).line).toBe(curveLayout(day, undefined, BOX).line);
  });

  test('a series of nothing, or of one reading, or none, draws nothing', () => {
    expect(curveLayout(day, undefined, BOX, {under: power.map(p => ({...p, v: 0}))}).under).toEqual({
      line: '',
      area: '',
    });
    expect(curveLayout(day, undefined, BOX, {under: [power[0]]}).under).toEqual({line: '', area: ''});
    expect(curveLayout(day, undefined, BOX).under).toEqual({line: '', area: ''});
  });

  test('a reading outside the curves’ span is not drawn', () => {
    const wide = [{t: -5 * HOUR, v: 9}, ...power, {t: 40 * HOUR, v: 9}];
    expect(curveLayout(day, undefined, BOX, {under: wide}).under).toEqual(
      curveLayout(day, undefined, BOX, {under: power}).under,
    );
  });
});

describe('readings that land on one x', () => {
  test('two readings a few seconds apart are one point of the line, whichever series they are in', () => {
    const near = [...day, {t: 24 * HOUR + 3_000, v: 12}];
    for (const l of [
      curveLayout(near, near, BOX, {under: near.map(p => ({t: p.t, v: 1}))}),
      curveLayout(near, undefined, BOX),
    ]) {
      expect(l.line).not.toContain('NaN');
      expect(l.second).not.toContain('NaN');
      expect(l.under.line).not.toContain('NaN');
    }
  });
});

describe('the moment marked on the line', () => {
  test('is where `now` falls: its x across the box, and the line’s height there', () => {
    const l = curveLayout(day, undefined, BOX, {now: 12 * HOUR});
    expect(l.now!.x).toBeCloseTo(BOX.width / 2, 5);
    expect(l.now!.y).toBeGreaterThan(0);
    expect(l.now!.y).toBeLessThan(BOX.height);
  });

  test('between two readings it is on the straight line between them', () => {
    const at = curveLayout(day, undefined, BOX, {now: 12 * HOUR + HOUR / 2}).now!;
    const [before, after] = [12, 13].map(h => curveLayout(day, undefined, BOX, {now: h * HOUR}).now!);
    expect(at.y).toBeCloseTo((before.y + after.y) / 2, 5);
  });

  test('the ends of the span are marked, and a moment outside it, or none given, is not', () => {
    expect(curveLayout(day, undefined, BOX, {now: 0}).now?.x).toBe(0);
    expect(curveLayout(day, undefined, BOX, {now: 24 * HOUR}).now?.x).toBe(BOX.width);
    expect(curveLayout(day, undefined, BOX, {now: 25 * HOUR}).now).toBeNull();
    expect(curveLayout(day, undefined, BOX, {now: -1}).now).toBeNull();
    expect(curveLayout(day, undefined, BOX).now).toBeNull();
    expect(curveLayout([], undefined, BOX, {now: 0}).now).toBeNull();
  });
});
