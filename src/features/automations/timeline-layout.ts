// The Today card's line as geometry: one dot per run, or per runs closer together than a touch target (44 px), on a 24-hour axis,
// each with its class, its time label on one of two rows and the sentence a screen reader says.
// Pattern: a pure layout function (Bernhardt, functional core) the way the dial's and the gauge's geometry are, the rules
// of the legacy `renderAuto()`'s timeline: the grouping by proximity, which keeps the dots a touch target apart.
// Must not: read the clock (`now` is passed in) or the DOM (the width in pixels is passed in), or draw.
import type {TraceSummary} from '../../core/ha.ts';
import type {Formatters} from '../../core/i18n/format.ts';
import type {Translate} from '../../core/i18n/messages.ts';
import {minutesOfDay} from '../../providers/automations.ts';
import {outcomeKind} from './outcome.ts';
import {shortAlias} from './sentences.ts';

/**
 * A run of today, a run still to come (`up`), or a missed run (`miss`: a clock time that passed with no run stored): its
 * local minutes since midnight, its automation and that one's name.
 */
export type TimelineDot = RunDot | UpDot | MissDot;
export interface RunDot {
  up?: false;
  miss?: false;
  summary: TraceSummary;
  mins: number;
  item: string;
  name: string;
  /** Why it did not run, in words, when it did not and the reason is known: a screen reader says it after the dot. */
  reason?: string;
}
export interface UpDot {
  up: true;
  miss?: false;
  t: number;
  mins: number;
  item: string;
  name: string;
}
export interface MissDot {
  up?: false;
  miss: true;
  t: number;
  mins: number;
  item: string;
  name: string;
  reason?: string;
}

/** The dot is a run still to come. */
export const isUp = (dot: TimelineDot): dot is UpDot => dot.up === true;
/** The dot is a missed run. */
export const isMiss = (dot: TimelineDot): dot is MissDot => dot.miss === true;

/** A dot's class: still to come, running, stopped by a check, failed, missed, or ran. */
export type DotClass = 'up' | 'now' | 'skip' | 'err' | 'miss' | '';

export interface TimelineGroup {
  /** Its place on the line, in percent. */
  x: number;
  dots: TimelineDot[];
  cls: DotClass;
  /** The label row it takes, 0 or 1; -1 when both rows are taken there and it goes without a label. */
  row: -1 | 0 | 1;
  /** `07:02`, or `07:02–07:05` for several. */
  label: string;
  /** What a screen reader says of it. */
  description: string;
}

export interface TimelineLayout {
  groups: TimelineGroup[];
  /** The now line, in percent. */
  nowPct: number;
}

/** The class of one dot, from its run's outcome. */
export function dotClass(dot: TimelineDot): DotClass {
  if (isUp(dot)) return 'up';
  if (isMiss(dot)) return 'miss';
  const kind = outcomeKind(dot.summary);
  return kind === 'running' ? 'now' : kind === 'stopped' ? 'skip' : kind === 'failed' ? 'err' : '';
}

/** A group's class: running wins, then an error; every dot skipped or still to come says so; else it ran. */
function groupClass(classes: DotClass[]): DotClass {
  if (classes.includes('now')) return 'now';
  if (classes.includes('err')) return 'err';
  if (classes.every(c => c === 'skip')) return 'skip';
  if (classes.every(c => c === 'up')) return 'up';
  if (classes.every(c => c === 'miss')) return 'miss';
  return '';
}

const WHAT: Record<DotClass, string> = {
  up: 'scheduled',
  skip: 'skip',
  now: 'now',
  err: 'err',
  miss: 'missed',
  '': 'ran',
};

/** A dot's touch target, in px: the gap two dots keep, so that no two targets overlap (HIG, Buttons: 44x44 pt). */
const TARGET_PX = 44;

/**
 * The line's layout for `dots` sorted by time, on a line `widthPx` wide: dots closer than a touch target (44 px) share a
 * group, so every group is at least a target from the next, and the labels on two rows, a group taking the first row
 * with room for its label.
 */
export function timelineLayout(
  dots: TimelineDot[],
  widthPx: number,
  now: number,
  deps: {t: Translate; fmt: Formatters},
): TimelineLayout {
  const gapPct = (TARGET_PX / Math.max(widthPx, 240)) * 100;
  const raw: {pct: number; last: number; dots: TimelineDot[]}[] = [];
  for (const d of dots) {
    const g = raw[raw.length - 1],
      pct = (d.mins / 1440) * 100;
    if (g && pct - g.last < gapPct) {
      g.dots.push(d);
      g.last = pct;
    } else raw.push({pct, last: pct, dots: [d]});
  }
  // a group sits at the middle of its runs: the next group starts a gap after the last of them, so two are always a gap apart
  const xs = raw.map(g => (g.dots.length > 1 ? (g.pct + g.last) / 2 : g.pct));
  const timeOf = (d: TimelineDot) => deps.fmt.time(new Date(isUp(d) || isMiss(d) ? d.t : d.summary.timestamp.start));
  const reasonOf = (d: TimelineDot) => (isUp(d) ? undefined : d.reason);
  const what = (c: DotClass) => deps.t('automations.timeline.what', {what: WHAT[c]});
  const rowEnd = [-99, -99];
  const groups = raw.map((g, i): TimelineGroup => {
    const x = xs[i],
      n = g.dots.length,
      cls = groupClass(g.dots.map(dotClass)),
      from = timeOf(g.dots[0]),
      to = timeOf(g.dots[n - 1]),
      need = n > 1 ? 7.5 : 4.5;
    const row = rowEnd[0] < x - need ? 0 : rowEnd[1] < x - need ? 1 : -1;
    if (row >= 0) rowEnd[row] = x;
    const description =
      n > 1
        ? deps.t('automations.timeline.group', {
            from,
            to,
            n,
            // one piece per run, read with the house's separator, as the legacy line was
            items: g.dots
              .map(d => {
                const item = deps.t('automations.timeline.item', {name: shortAlias(d.name), what: what(dotClass(d))});
                const reason = reasonOf(d);
                return reason ? deps.t('automations.timeline.why', {text: item, reason}) : item;
              })
              .join(' · '),
          })
        : reasonOf(g.dots[0])
          ? deps.t('automations.timeline.oneWhy', {
              time: from,
              name: g.dots[0].name,
              what: what(cls),
              reason: reasonOf(g.dots[0]) as string,
            })
          : deps.t('automations.timeline.one', {time: from, name: g.dots[0].name, what: what(cls)});
    return {x, dots: g.dots, cls, row, label: n > 1 ? `${from}–${to}` : from, description};
  });
  return {groups, nowPct: (minutesOfDay(now, deps.fmt) / 1440) * 100};
}
