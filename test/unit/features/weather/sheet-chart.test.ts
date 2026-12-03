// The geometry of the sheets' charts (sheet-chart.ts): the scale, the line and its gaps, the bars, the marks, the scrub's nearest hour and keys, and the rain's intensity bands.
import {describe, expect, test} from 'vitest';
import {
  BOX,
  boxX,
  chartModel,
  intensityBars,
  intensityHeight,
  nearestNode,
  niceScale,
  niceStep,
  scrubKey,
} from '../../../../src/features/weather/sheet-chart.ts';

const points = (values: number[], from = 0) => values.map((value, i) => ({hour: from + i, value}));

describe('the scale', () => {
  test('a step is 1, 2 or 5 times a power of ten', () => {
    expect(niceStep(10, 5)).toBe(2);
    expect(niceStep(40, 4)).toBe(10);
    expect(niceStep(0.9, 3)).toBe(0.5);
    expect(niceStep(1, 1)).toBe(1);
    expect(niceStep(100, 5)).toBe(20);
    expect(niceStep(3, 1)).toBe(5);
  });

  test('holds the data and the bounds on a round step; a flat range is opened a unit each way', () => {
    expect(niceScale(-1.2, 6.4, {})).toEqual({min: -2, max: 8, step: 2});
    expect(niceScale(10, 30, {min: 0, max: 100})).toEqual({min: 0, max: 100, step: 20});
    expect(niceScale(5, 5, {})).toEqual({min: 4, max: 6, step: 0.5});
  });
});

describe('a line chart', () => {
  const model = chartModel(points([2, 4, 3, 8, 1]), {shape: 'line'});

  test('lays each hour on the box, the highest and the lowest marked', () => {
    expect(model.nodes).toHaveLength(5);
    expect(model.nodes[0].x).toBeCloseTo(BOX.plotRight / 48, 1);
    expect(model.high?.value).toBe(8);
    expect(model.low?.value).toBe(1);
    expect(model.high!.y).toBeLessThan(model.low!.y);
    expect(model.line.startsWith('M')).toBe(true);
    expect(model.line.match(/M/g)).toHaveLength(1);
    expect(model.area.endsWith('Z')).toBe(true);
    expect(model.bars).toEqual([]);
  });

  test('the axes: a tick for each step of the scale and the hours at 0, 6, 12 and 18', () => {
    expect(model.yTicks.map(tick => tick.value)).toEqual([0, 2, 4, 6, 8]);
    expect(model.yTicks[0].position).toBe(model.baseline);
    expect(model.xTicks.map(tick => tick.value)).toEqual([0, 6, 12, 18]);
    expect(model.xTicks[1].position).toBe(140);
    expect(model.scale).toEqual({min: 0, max: 8});
  });

  test('a missing hour breaks the line in two; one hour alone is a point', () => {
    const broken = chartModel([...points([1, 2]), {hour: 5, value: 3}], {shape: 'line'});
    expect(broken.line.match(/M/g)).toHaveLength(2);
    expect(chartModel(points([5]), {shape: 'line'}).line).toMatch(/^M[\d.]+ [\d.]+$/);
  });

  test('the curve is monotone: a flat stretch stays flat and the curve never leaves its points', () => {
    const flat = chartModel(points([3, 3, 3, 9, 9, 9]), {shape: 'line'});
    const first = /C([\d.]+) ([\d.]+) ([\d.]+) ([\d.]+) ([\d.]+) ([\d.]+)/.exec(flat.line)!;
    // the control points of the first flat stretch are at its own height
    expect(Number(first[2])).toBeCloseTo(flat.nodes[0].y, 1);
    expect(Number(first[4])).toBeCloseTo(flat.nodes[0].y, 1);
  });

  test('a steep rise between gentle ones is limited, as Fritsch and Carlson say', () => {
    const steep = chartModel(points([0, 0.1, 10, 10.1]), {shape: 'line'});
    expect(steep.line).toContain('C');
    const controlYs = [...steep.line.matchAll(/C([\d.]+) ([\d.]+) ([\d.]+) ([\d.]+)/g)].flatMap(m => [
      Number(m[2]),
      Number(m[4]),
    ]);
    expect(Math.min(...controlYs)).toBeGreaterThanOrEqual(BOX.top - 1);
    expect(Math.max(...controlYs)).toBeLessThanOrEqual(BOX.height - BOX.bottom + 1);
  });

  test('no mark for a flat day, and none for no hours at all', () => {
    const flat = chartModel(points([4, 4, 4]), {shape: 'line'});
    expect(flat.high).toBeNull();
    expect(flat.low).toBeNull();
    const none = chartModel([], {shape: 'line'});
    expect(none.nodes).toEqual([]);
    expect(none.line).toBe('');
  });

  test('bands are laid on the scale', () => {
    const banded = chartModel(points([1, 5]), {
      shape: 'line',
      min: 0,
      max: 10,
      bands: [{from: 0, to: 3, tone: 'ok'}],
    });
    expect(banded.bands).toHaveLength(1);
    expect(banded.bands[0].tone).toBe('ok');
    expect(banded.bands[0].height).toBeGreaterThan(0);
  });
});

describe('a bar chart', () => {
  const model = chartModel(points([0, 50, 100]), {shape: 'bars', min: 0, max: 100});
  test('a bar for each hour, from the baseline up, no line and no marks', () => {
    expect(model.bars).toHaveLength(3);
    expect(model.bars[0].height).toBe(0);
    expect(model.bars[2].y).toBe(BOX.top);
    expect(model.bars[1].height).toBeCloseTo((model.baseline - BOX.top) / 2, 0);
    expect(model.line).toBe('');
    expect(model.area).toBe('');
    expect(model.high).toBeNull();
    expect(model.yTicks.map(tick => tick.value)).toEqual([0, 20, 40, 60, 80, 100]);
  });
});

describe('the scrub', () => {
  const nodes = chartModel(points([1, 2, 3, 4]), {shape: 'line'}).nodes;

  test('the nearest hour to an x, or none for a chart with no hours', () => {
    expect(nearestNode(nodes, 0)).toBe(0);
    expect(nearestNode(nodes, nodes[2].x + 1)).toBe(2);
    expect(nearestNode(nodes, 10_000)).toBe(3);
    expect(nearestNode([], 5)).toBe(-1);
  });

  test('a pointer is scaled to the box, a width of nothing to the left edge', () => {
    expect(boxX(160, 320)).toBe(BOX.width / 2);
    expect(boxX(10, 0)).toBe(0);
  });

  test('the keys: an hour, six hours, the ends; any other key none', () => {
    expect(scrubKey('ArrowRight', 3, 24)).toBe(4);
    expect(scrubKey('ArrowUp', 3, 24)).toBe(4);
    expect(scrubKey('ArrowLeft', 3, 24)).toBe(2);
    expect(scrubKey('ArrowDown', 3, 24)).toBe(2);
    expect(scrubKey('PageUp', 3, 24)).toBe(9);
    expect(scrubKey('PageDown', 3, 24)).toBe(0);
    expect(scrubKey('Home', 3, 24)).toBe(0);
    expect(scrubKey('End', 3, 24)).toBe(23);
    expect(scrubKey('ArrowRight', 23, 24)).toBe(23);
    expect(scrubKey('Enter', 3, 24)).toBeNull();
  });
});

describe('the rain’s intensity', () => {
  test('each band is a third of the height: light up to 2.5 mm an hour, moderate to 7.6, heavy above', () => {
    expect(intensityHeight(0)).toBe(0);
    expect(intensityHeight(-1)).toBe(0);
    expect(intensityHeight(2.5)).toBeCloseTo(1 / 3, 6);
    expect(intensityHeight(1.25)).toBeCloseTo(1 / 6, 6);
    expect(intensityHeight(7.6)).toBeCloseTo(2 / 3, 6);
    expect(intensityHeight(20)).toBeCloseTo(1, 6);
    expect(intensityHeight(500)).toBeCloseTo(1, 6);
  });

  test('the bars sit on the baseline and the bands are its thirds', () => {
    const {bars, baseline, bands} = intensityBars([
      {hour: 3, value: 0},
      {hour: 4, value: 20},
    ]);
    expect(bars[0].height).toBe(0);
    expect(bars[1].y).toBeCloseTo(BOX.top, 1);
    expect(bands).toHaveLength(4);
    expect(bands[0]).toBe(baseline);
    expect(bands[3]).toBeCloseTo(BOX.top, 1);
  });
});
