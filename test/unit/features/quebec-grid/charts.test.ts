// timeChartPicture and the axes: the geometry of the Québec grid's charts, as numbers and texts.
// Pattern: example-based tests over small literal charts (Meszaros, xUnit Test Patterns): the nice steps, the axis a set of values makes, each kind of chart's marks and the ticks of each range.
// Québec's days are tested through its two clock changes: a day is not always 24 hours.
import {describe, expect, test} from 'vitest';
import {
  axisLabel,
  axisOf,
  midnights,
  niceStep,
  rangeTicks,
  timeChartPicture,
  type TimeChart,
} from '../../../../src/features/quebec-grid/charts.ts';
import {DAY, HOUR, depsOf} from './support.ts';

const deps = depsOf('en');
const FROM = Date.parse('2026-12-12T00:00:00-05:00');

const chartOf = (patch: Partial<TimeChart>): TimeChart => ({
  kind: 'line',
  from: FROM,
  to: FROM + 2 * DAY,
  zero: false,
  series: [],
  rules: [],
  outside: null,
  band: null,
  marker: false,
  solidLast: false,
  ticks: [],
  ...patch,
});

describe('the axes', () => {
  test('take the nicest step that gives at most four intervals', () => {
    expect(niceStep(20000)).toBe(5000);
    expect(niceStep(10)).toBe(2.5);
    expect(niceStep(7)).toBe(2);
    expect(niceStep(0)).toBeGreaterThan(0);
  });

  test('reach the values, on whole steps, and zero when they must', () => {
    expect(axisOf([21000, 24400], false)).toEqual({lo: 21000, hi: 25000, ticks: [21000, 22000, 23000, 24000, 25000]});
    expect(axisOf([21000, 24400], true).lo).toBe(0);
    expect(axisOf([], false)).toMatchObject({lo: 0, hi: 1});
    expect(axisOf([5, 5], false).hi).toBeGreaterThan(5);
    expect(axisOf([-5, -5], false).hi).toBeGreaterThan(-5);
    // degrees keep whole steps, even over a span of a degree
    expect(axisOf([0.2, 0.6], false, true).ticks).toEqual([0, 1]);
  });

  test('say the thousands with a k, and zero as zero', () => {
    expect(axisLabel(0, deps)).toBe('0');
    expect(axisLabel(27500, deps)).toBe('27.5k');
    expect(axisLabel(25000, depsOf('fr'))).toBe('25\u00a0k');
  });
});

describe('the picture of a line chart', () => {
  const chart = chartOf({
    series: [
      {
        key: 'today',
        color: 'var(--c-home)',
        points: [
          [FROM, 20000],
          [FROM + DAY, 24000],
        ],
        area: true,
      },
      {
        key: 'average',
        color: 'var(--c-heat)',
        points: [
          [FROM, 21000],
          [FROM + DAY, 22000],
        ],
        dash: true,
      },
      {key: 'empty', color: 'var(--c-rest)', points: []},
    ],
    rules: [{value: 23000, color: 'var(--c-heat)', dash: true}],
    marker: true,
    ticks: [
      {at: FROM, label: 'Sat'},
      {at: FROM + DAY, label: 'Sun'},
      {at: FROM + 2 * DAY, label: 'Mon'},
    ],
  });
  const picture = timeChartPicture(chart, 400, 200, deps);

  test('has a plot, an axis with a label to the left of each line and the ticks anchored inside the plot', () => {
    expect(picture.plot).toEqual({x1: 44, x2: 392, y1: 10, y2: 180});
    expect(picture.lines.map(line => line.label.text)).toEqual(['20k', '21k', '22k', '23k', '24k']);
    expect(picture.lines.every(line => line.label.anchor === 'end')).toBe(true);
    expect(picture.ticks.map(tick => tick.label.anchor)).toEqual(['start', 'middle', 'end']);
    expect(picture.right).toEqual([]);
    expect(picture.bandText).toBeNull();
  });

  test('draws an area, a solid and a dashed line, a rule and a dot on the last point', () => {
    const ids = picture.marks.map(mark => mark.id);
    expect(ids).toEqual(['rule-23000', 'today-area', 'today', 'average', 'marker']);
    const average = picture.marks.find(mark => mark.id === 'average');
    expect(average).toMatchObject({type: 'path', dash: true, stroke: 'var(--c-heat)'});
    expect(picture.marks.find(mark => mark.id === 'today')).toMatchObject({dash: false, width: 2.2});
    expect(picture.marks.find(mark => mark.id === 'marker')).toMatchObject({type: 'dot', fill: 'var(--c-home)'});
  });

  test('has only its axes when there is nothing to draw', () => {
    const none = timeChartPicture(chartOf({}), 300, 120, deps);
    expect(none.marks).toEqual([]);
    expect(none.lines.length).toBeGreaterThan(1);
  });

  test('has no dot without a point', () => {
    const none = timeChartPicture(
      chartOf({marker: true, series: [{key: 'a', color: 'var(--c-home)', points: []}]}),
      300,
      120,
      deps,
    );
    expect(none.marks).toEqual([]);
  });
});

describe('the picture of a stack', () => {
  const chart = chartOf({
    kind: 'stack',
    zero: true,
    series: [
      {
        key: 'hydro',
        color: 'var(--c-water)',
        points: [
          [FROM, 20000],
          [FROM + HOUR, 21000],
        ],
      },
      {
        key: 'wind',
        color: 'var(--c-air)',
        points: [
          [FROM, 1000],
          [FROM + HOUR, 1500],
        ],
      },
      {key: 'solar', color: 'var(--c-light)', points: []},
    ],
    band: {from: FROM + DAY, text: 'Not published yet'},
  });
  const picture = timeChartPicture(chart, 400, 200, deps);

  test('stacks the series, the axis reaching zero and the sum of each hour', () => {
    expect(picture.marks.map(mark => mark.id)).toEqual(['band', 'hydro', 'wind']);
    expect(picture.lines[0].label.text).toBe('0');
    expect(picture.lines[picture.lines.length - 1].label.text).toBe('30k');
    expect(picture.marks[1]).toMatchObject({type: 'path', stroke: null, fill: 'var(--c-water)'});
  });

  test('draws the band under the marks from its time to the end, with its word in the middle', () => {
    const band = picture.marks[0];
    expect(band).toMatchObject({type: 'rect', fill: 'var(--glass-well-fill)'});
    expect(picture.bandText).toMatchObject({text: 'Not published yet', anchor: 'middle'});
  });

  test('holds a band that starts before the plot to the plot', () => {
    const early = timeChartPicture({...chart, band: {from: FROM - DAY, text: 'x'}}, 400, 200, deps);
    expect(early.marks[0]).toMatchObject({x: 44, width: 348});
  });

  test('has no sum to hold with no series', () => {
    expect(timeChartPicture(chartOf({kind: 'stack', zero: true}), 300, 120, deps).marks).toEqual([]);
  });
});

describe('the picture of bars', () => {
  const chart = chartOf({
    kind: 'bars',
    zero: true,
    from: FROM,
    to: FROM + 3 * DAY,
    solidLast: true,
    series: [
      {
        key: 'daily',
        color: 'var(--c-home)',
        points: [
          [FROM, 480000],
          [FROM + DAY, 500000],
          [FROM + 2 * DAY, 510000],
        ],
      },
    ],
    rules: [{value: 496000, color: 'var(--c-heat)', dash: true}],
  });
  const picture = timeChartPicture(chart, 400, 200, deps);

  test('draws a bar a day from the zero line, the last one solid', () => {
    const bars = picture.marks.filter(mark => mark.type === 'rect');
    expect(bars).toHaveLength(3);
    expect(bars.map(bar => bar.opacity)).toEqual([0.55, 0.55, 1]);
    expect(bars.every(bar => bar.type === 'rect' && bar.height > 0 && bar.width > 1)).toBe(true);
    expect(picture.marks.at(-1)).toMatchObject({type: 'path', dash: true});
  });

  test('lets every bar be as light when none is the last', () => {
    const light = timeChartPicture({...chart, solidLast: false}, 400, 200, deps);
    expect(light.marks.filter(mark => mark.type === 'rect').map(mark => mark.opacity)).toEqual([0.55, 0.55, 0.55]);
  });
});

describe('the outside temperature', () => {
  const chart = chartOf({
    series: [
      {
        key: 'today',
        color: 'var(--c-home)',
        points: [
          [FROM, 20000],
          [FROM + DAY, 24000],
        ],
      },
    ],
    outside: {
      color: 'var(--c-air)',
      points: [
        [FROM, -12],
        [FROM + DAY, -2],
      ],
    },
  });

  test('is a line under the others with the degrees on a right axis', () => {
    const picture = timeChartPicture(chart, 400, 200, deps);
    expect(picture.plot.x2).toBe(366);
    expect(picture.marks.map(mark => mark.id)).toEqual(['outside', 'today']);
    expect(picture.right.map(label => label.text)).toEqual(['-15°', '-10°', '-5°', '0°']);
    expect(picture.right.every(label => label.anchor === 'start')).toBe(true);
  });

  test('takes the room of its axis, and draws nothing when it has no point', () => {
    const none = timeChartPicture({...chart, outside: {color: 'var(--c-air)', points: []}}, 400, 200, deps);
    expect(none.plot.x2).toBe(366);
    expect(none.right).toEqual([]);
    expect(none.marks.map(mark => mark.id)).toEqual(['today']);
  });
});

describe('the days', () => {
  const fmt = deps.fmt;

  test('start at their midnight in Québec, 23 hours long when the clocks go forward and 25 when they go back', () => {
    const spring = midnights(Date.parse('2026-03-07T12:00:00-05:00'), Date.parse('2026-03-10T12:00:00-04:00'), fmt);
    expect(spring).toEqual([
      Date.parse('2026-03-08T00:00:00-05:00'),
      Date.parse('2026-03-09T00:00:00-04:00'),
      Date.parse('2026-03-10T00:00:00-04:00'),
    ]);
    expect(spring[1] - spring[0]).toBe(23 * HOUR);
    const autumn = midnights(Date.parse('2026-10-31T12:00:00-04:00'), Date.parse('2026-11-03T00:00:00-05:00'), fmt);
    expect(autumn[1] - autumn[0]).toBe(25 * HOUR);
    expect(autumn).toHaveLength(3);
  });

  test('include a start that is a midnight', () => {
    const at = Date.parse('2026-12-12T00:00:00-05:00');
    expect(midnights(at, at + DAY, fmt)).toEqual([at, at + DAY]);
  });
});

describe('the ticks of a range', () => {
  const fmt = deps.fmt;
  const t = (range: 'day' | 'week' | 'month' | 'year', from: string, to: string) =>
    rangeTicks(range, Date.parse(from), Date.parse(to), fmt).map(tick => tick.label);

  test('are, for two days, each day and its noon, but no noon after the end', () => {
    expect(t('day', '2026-12-12T00:00:00-05:00', '2026-12-14T00:00:00-05:00')).toEqual([
      'Sat',
      '12 pm',
      'Sun',
      '12 pm',
      'Mon',
    ]);
  });

  test('are, for a week, a weekday a day', () => {
    expect(t('week', '2026-12-07T12:00:00-05:00', '2026-12-14T12:00:00-05:00')).toEqual([
      'Tue',
      'Wed',
      'Thu',
      'Fri',
      'Sat',
      'Sun',
      'Mon',
    ]);
  });

  test('are, for a month, a date every fifth day', () => {
    expect(t('month', '2026-11-14T00:00:00-05:00', '2026-12-14T00:00:00-05:00')).toEqual([
      'Nov 14',
      'Nov 19',
      'Nov 24',
      'Nov 29',
      'Dec 4',
      'Dec 9',
      'Dec 14',
    ]);
  });

  test('are, for a year, the months', () => {
    expect(t('year', '2025-12-14T00:00:00-05:00', '2026-12-14T00:00:00-05:00')).toEqual([
      'Jan',
      'Feb',
      'Mar',
      'Apr',
      'May',
      'Jun',
      'Jul',
      'Aug',
      'Sep',
      'Oct',
      'Nov',
      'Dec',
    ]);
  });
});
