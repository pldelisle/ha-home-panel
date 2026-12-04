// The model of the Ask sheet: one discriminated state, the reducer that moves it, and the texts the sheet shows for a state.
// Pattern: a reducer over a tagged union (Elm's update; Redux), so no impossible combination can be written (a failure with an answer, an
// answer with no plan); a reply is dropped unless it is for the request that is in flight (matched by id, not by the words), which is how a cancel is honoured without
// aborting anything here. `askView` is the humble element's only source of text (ADR 0005). Spec 29, "The model of the sheet".
// Must not: call a model, fetch, read the clock or the DOM, show a model's own words (the texts are the catalog's), or hold a timer (the timeout is the port's).
import {percent, type Formatters} from '../../core/i18n/format.ts';
import type {Translate} from '../../core/i18n/messages.ts';
import type {Catalog, CatalogEntry} from './catalog.ts';
import type {CompareAnswer, EmptyAnswer, Moment, MomentsAnswer, SeriesAnswer, TotalAnswer} from './evaluate.ts';
import type {Reading} from '../../ui/reading.ts';
import type {Period} from './period.ts';
import {isPlanError, type Plan, type PlanError} from './plan.ts';

/** A plan the panel can run: everything but `unsupported`, which is a failure and never a plan to fetch for. */
export type AnswerablePlan = Exclude<Plan, {form: 'unsupported'}>;

/** What the sheet draws for a question that was answered. */
export type Answer = SeriesAnswer | MomentsAnswer | TotalAnswer | CompareAnswer;

export type FailureReason = 'unsupported' | 'timeout' | 'unavailable' | 'empty';

export type AskState =
  | {at: 'idle'}
  | {at: 'planning'; id: number; question: string}
  | {at: 'fetching'; id: number; question: string; plan: AnswerablePlan}
  | {at: 'answered'; question: string; plan: AnswerablePlan; answer: Answer}
  // an empty failure keeps the plan, so its line can name the sensor and the period it found nothing for; no other failure has one
  | {at: 'failed'; question: string; reason: 'empty'; plan: AnswerablePlan}
  // a failure of the model's has no plan; one of the recorder's (after the plan was known) keeps it, so a second try reads again and never asks the model
  | {at: 'failed'; question: string; reason: 'timeout' | 'unavailable'; plan?: AnswerablePlan}
  | {at: 'failed'; question: string; reason: 'unsupported'};

/**
 * What happens to the sheet. A question carries a request id, a number the caller counts up, and every reply names the id it is for, so a late
 * reply is told from a current one even when the same words were asked again after a cancel.
 */
export type AskEvent =
  | {type: 'asked'; id: number; question: string}
  // a suggestion's tap: the plan is the panel's own, so the question goes straight to fetching, with no model and no planning step
  | {type: 'suggested'; id: number; question: string; plan: AnswerablePlan}
  | {type: 'planned'; id: number; plan: Plan | PlanError}
  | {type: 'answered'; id: number; answer: Answer | EmptyAnswer}
  | {type: 'failed'; id: number; reason: 'timeout' | 'unavailable'}
  | {type: 'cancelled'}
  | {type: 'closed'};

export const IDLE: AskState = {at: 'idle'};

const isWaiting = (state: AskState): state is Extract<AskState, {at: 'planning' | 'fetching'}> =>
  state.at === 'planning' || state.at === 'fetching';

/** The next state. A reply that is not for the request in flight returns the state it was given, the very same object. */
export function askReducer(state: AskState, event: AskEvent): AskState {
  switch (event.type) {
    case 'asked': {
      const question = event.question.trim();
      return question ? {at: 'planning', id: event.id, question} : state;
    }
    case 'suggested':
      return {at: 'fetching', id: event.id, question: event.question, plan: event.plan};
    case 'cancelled':
      return isWaiting(state) ? IDLE : state;
    case 'closed':
      return IDLE;
    case 'planned': {
      if (state.at !== 'planning' || state.id !== event.id) return state;
      const {plan} = event;
      return isPlanError(plan) || plan.form === 'unsupported'
        ? {at: 'failed', question: state.question, reason: 'unsupported'}
        : {at: 'fetching', id: state.id, question: state.question, plan};
    }
    case 'answered': {
      if (state.at !== 'fetching' || state.id !== event.id) return state;
      const {answer} = event;
      return answer.kind === 'empty'
        ? {at: 'failed', question: state.question, reason: 'empty', plan: state.plan}
        : {at: 'answered', question: state.question, plan: state.plan, answer};
    }
    case 'failed':
      if (!isWaiting(state) || state.id !== event.id) return state;
      return state.at === 'fetching'
        ? {at: 'failed', question: state.question, reason: event.reason, plan: state.plan}
        : {at: 'failed', question: state.question, reason: event.reason};
  }
}

/** The failures a second try can change: the model was slow or away. A question the panel cannot place, or a period with no history, answers the same again. */
export const canRetry = (state: AskState): boolean =>
  state.at === 'failed' && (state.reason === 'timeout' || state.reason === 'unavailable');

/** The catalog's entry for the sensor a state is about (an answer's, or an empty failure's), if the catalog still lists it: the caller finds it once and hands it to `askView` and the chart. */
export const sensorOf = (state: AskState, catalog: Pick<Catalog, 'entries'>): CatalogEntry | undefined =>
  state.at === 'answered' || (state.at === 'failed' && state.reason === 'empty')
    ? catalog.entries.find(entry => entry.key === state.plan.sensor)
    : undefined;

/** The texts the sheet shows for a state; a null is a line it does not draw. */
export interface AskView {
  /** What stands in place of an answer: the progress of a question, or the reason it has none. */
  message: string | null;
  /** "Office · yesterday · 18.2° to 21.4°", the answer in a line, which the chart's summary also reads. */
  summary: string | null;
  /** "Mean 19.8°". */
  mean: string | null;
  /** "Office · over time · yesterday": what the panel understood, so a wrong plan shows as a wrong plan and not as a wrong fact. */
  understood: string | null;
  /** The note under an answer whose history covers only part of the period. */
  coverage: string | null;
  /** The spans of a moments answer, the first `MOMENTS_SHOWN` of them; absent for any other state, and for a moments answer with no span. */
  moments?: MomentLine[];
  /** "and 14 more", when the spans were more than are shown. */
  more?: string;
  /** The figure of a total, for the kit's figure cell: "42.3" and "kWh". Absent for any other state. */
  total?: Reading;
  /** What a screen reader hears of a total's bars: "House energy by day, last week". Absent for any other state. */
  bars?: string;
  /** A comparison's second sentence: "0.6° higher than the 7 days before (19.2°)", "Within what is usual for the last 28 days (19.1° to 20.3°)". Absent for any other state. */
  second?: string;
  /** A comparison's other line on the chart, "the 7 days before"; absent against the usual and for any other state. */
  otherName?: string;
}

/** One span of a moments answer: "Tue 10:07 am – 10:32 am", "25 min"; `ongoing` when its end reads "still". */
export interface MomentLine {
  when: string;
  length: string;
  ongoing: boolean;
}

/** How many spans the list shows before it says how many more there are (spec 29, "The elements"). */
export const MOMENTS_SHOWN = 20;

/** The plan of a moments question. */
export type MomentsPlan = Extract<Plan, {form: 'moments'}>;

const NOTHING: AskView = {message: null, summary: null, mean: null, understood: null, coverage: null};

/** A figure as the sheet writes it: one decimal at most, the degree sign against the figure and any other unit after a space. */
export const figure = (fmt: Formatters, value: number, unit: string): string => {
  const text = fmt.number(value, 1);
  return unit === '°' ? `${text}°` : unit ? `${text} ${unit}` : text;
};

/** The periods of a month's length, whose spans are told apart by their date, not by the weekday alone. */
const LONG_PERIODS: readonly Period[] = ['this_month', 'last_month', 'last_30_days'];

/** The line of a span: its start and its end (or "still") as the house writes them, the day named where the day is not plain. */
function momentLine(span: Moment, period: Period, t: Translate, fmt: Formatters): MomentLine {
  const day = (instant: number) =>
    LONG_PERIODS.includes(period) ? fmt.dateWeekday(instant) : fmt.weekday(instant, 'short');
  const start = `${day(span.start)} ${fmt.time(span.start)}`;
  const end = span.ongoing
    ? t('ask.moment.still')
    : fmt.isoDay(span.end) === fmt.isoDay(span.start)
      ? fmt.time(span.end)
      : `${day(span.end)} ${fmt.time(span.end)}`;
  return {when: `${start} – ${end}`, length: fmt.durationShort(span.end - span.start), ongoing: span.ongoing};
}

/** What the panel understood of a moments plan: the sensor's word for the state, or the threshold, then the shortest length asked for. */
function testWords(plan: MomentsPlan, t: Translate, fmt: Formatters, sensor?: CatalogEntry): string {
  const {test} = plan;
  const unit = sensor?.unit ?? '';
  const words = sensor?.words ?? {on: 'ask.words.on', off: 'ask.words.off'};
  const said =
    'on' in test
      ? t(test.on ? words.on : words.off)
      : 'above' in test
        ? t('ask.test.above', {value: figure(fmt, test.above, unit)})
        : t('ask.test.below', {value: figure(fmt, test.below, unit)});
  return plan.longerThanMin === null ? said : t('ask.test.longer', {test: said, n: fmt.number(plan.longerThanMin)});
}

/** The view of a moments answer: the count and the total (or "no moments"), the list, what was understood and the coverage note. */
function momentsView(
  plan: MomentsPlan,
  answer: MomentsAnswer,
  t: Translate,
  fmt: Formatters,
  sensor?: CatalogEntry,
): AskView {
  const period = t(`ask.period.${plan.period}`);
  const view: AskView = {
    message: null,
    summary:
      answer.count === 0
        ? t('ask.summary.none', {period})
        : t('ask.summary.moments', {count: answer.count, total: fmt.durationShort(answer.totalMs)}),
    mean: null,
    understood: t('ask.understood.moments', {
      name: sensor?.name ?? plan.sensor,
      test: testWords(plan, t, fmt, sensor),
      period,
    }),
    coverage: answer.coverage < 1 ? t('ask.coverage', {date: fmt.date(answer.from)}) : null,
  };
  if (answer.count > 0)
    view.moments = answer.spans.slice(0, MOMENTS_SHOWN).map(span => momentLine(span, plan.period, t, fmt));
  if (answer.count > MOMENTS_SHOWN) view.more = t('ask.more', {count: answer.count - MOMENTS_SHOWN});
  return view;
}

/** The plan of a total question. */
export type TotalPlan = Extract<Plan, {form: 'total'}>;

/** The view of a total: the line that says what it is of, the figure (the sheet draws it large, in the kit's figure cell), what was understood, the bars' description and the coverage note. */
function totalView(
  plan: TotalPlan,
  answer: TotalAnswer,
  t: Translate,
  fmt: Formatters,
  sensor?: CatalogEntry,
): AskView {
  const name = sensor?.name ?? plan.sensor;
  const period = t(`ask.period.${plan.period}`);
  return {
    message: null,
    summary: t('ask.summary.total', {name, period}),
    mean: null,
    understood: t('ask.understood.total', {name, period}),
    coverage: answer.coverage < 1 ? t('ask.coverage', {date: fmt.date(answer.from)}) : null,
    total: {value: fmt.number(answer.total, 1), unit: answer.unit},
    bars: t(`ask.bars.${answer.bucket}`, {name, period}),
  };
}

/** The plan of a comparison. */
export type ComparePlan = Extract<Plan, {form: 'compare'}>;

/** The units a percentage of means something for: a power, whose double is twice the use. A temperature's is never worded (spec 36, story 13). */
const RATIO_UNITS: ReadonlySet<string> = new Set(['W', 'kW']);

/** A comparison's second sentence against the period before: the difference as a figure, or (for a meter and a power) as a percentage with both figures; "about the same" when it rounds to nothing. */
function previousLine(answer: CompareAnswer, before: string, unit: string, t: Translate, fmt: Formatters): string {
  const {other, delta, ratio, value} = answer;
  if (other === null || delta === null) return t('ask.compare.noOther', {before});
  const written = (n: number) => figure(fmt, n, unit);
  if (answer.verdict === 'same') return t('ask.compare.same', {before, other: written(other)});
  const up = answer.verdict === 'higher';
  if (ratio !== null && (answer.figure === 'total' || RATIO_UNITS.has(unit)))
    return t(up ? 'ask.compare.more' : 'ask.compare.less', {
      percent: percent(fmt, Math.abs(ratio) * 100),
      before,
      value: written(value),
      other: written(other),
    });
  return t(up ? 'ask.compare.higher' : 'ask.compare.lower', {
    delta: written(Math.abs(delta)),
    before,
    other: written(other),
  });
}

/** The verdicts against the usual band that have a sentence: the band's own. */
type UsualVerdict = Extract<CompareAnswer['verdict'], 'usual' | 'above_usual' | 'below_usual'>;

/** The second sentence of each verdict against the usual: "higher" and "lower" for a measure's mean, "more" and "less" (and the figure for a day) for a meter's total. */
const USUAL_LINES = {
  mean: {usual: 'ask.compare.usual', above_usual: 'ask.compare.aboveUsual', below_usual: 'ask.compare.belowUsual'},
  total: {usual: 'ask.compare.usualDaily', above_usual: 'ask.compare.moreUsual', below_usual: 'ask.compare.lessUsual'},
} as const;

/** A comparison's second sentence against the usual: the verdict and the band it was set against; a meter's says its figure for a day, which is what the band is made of. */
function usualLine(answer: CompareAnswer, unit: string, t: Translate, fmt: Formatters): string {
  const {band, perDay, verdict} = answer;
  if (band === null || perDay === null || !(verdict in USUAL_LINES.mean)) return t('ask.compare.unknown');
  return t(USUAL_LINES[answer.figure][verdict as UsualVerdict], {
    low: figure(fmt, band.low, unit),
    high: figure(fmt, band.high, unit),
    value: figure(fmt, perDay, unit),
  });
}

/**
 * The view of a comparison: the first sentence is the series' or the total's own line (the low, the high and the mean, or the total), the second says how the period compares, and the understood line
 * names what it was compared with (spec 36, "The two sentences"). Every word is the catalog's; a model writes none.
 */
function compareView(
  plan: ComparePlan,
  answer: CompareAnswer,
  t: Translate,
  fmt: Formatters,
  sensor?: CatalogEntry,
): AskView {
  const name = sensor?.name ?? plan.sensor;
  const unit = answer.figure === 'total' ? 'kWh' : (sensor?.unit ?? '');
  const period = t(`ask.period.${plan.period}`);
  const before = t(`ask.before.${plan.period}`);
  const first: Pick<AskView, 'summary' | 'mean' | 'total'> =
    answer.figure === 'mean' && answer.low !== null && answer.high !== null
      ? {
          summary: t('ask.summary.series', {
            name,
            period,
            low: figure(fmt, answer.low, unit),
            high: figure(fmt, answer.high, unit),
          }),
          mean: t('ask.mean', {mean: figure(fmt, answer.value, unit)}),
        }
      : {
          summary: t('ask.summary.total', {name, period}),
          mean: null,
          total: {value: fmt.number(answer.value, 1), unit},
        };
  return {
    message: null,
    ...first,
    second: answer.against === 'usual' ? usualLine(answer, unit, t, fmt) : previousLine(answer, before, unit, t, fmt),
    ...(answer.against === 'previous' && answer.otherPoints.length ? {otherName: before} : {}),
    understood: t(answer.against === 'usual' ? 'ask.understood.usual' : 'ask.understood.previous', {name, period}),
    coverage: compareCoverage(answer, before, t, fmt),
  };
}

/** The coverage of a comparison: the period's own note, and against the period before, a note when the history holds only part of it (spec 36, story 26). */
function compareCoverage(answer: CompareAnswer, before: string, t: Translate, fmt: Formatters): string | null {
  const notes = [
    answer.coverage < 1 ? t('ask.coverage', {date: fmt.date(answer.from)}) : null,
    answer.against === 'previous' && answer.otherCoverage !== null && answer.otherCoverage < 1
      ? t('ask.compare.otherCoverage', {before})
      : null,
  ].filter((note): note is string => note !== null);
  return notes.length ? notes.join(' · ') : null;
}

/**
 * The words of a state, in the panel's language, from the catalog's messages and the store's formatters. `sensor` is what `sensorOf` found; `suggested` is whether the sheet has
 * suggestions to show, which the line of an unsupported question points at.
 */
export function askView(
  state: AskState,
  t: Translate,
  fmt: Formatters,
  sensor?: CatalogEntry,
  suggested = false,
): AskView {
  switch (state.at) {
    case 'idle':
      return NOTHING;
    case 'planning':
      return {...NOTHING, message: t('ask.state.planning')};
    case 'fetching':
      return {...NOTHING, message: t('ask.state.fetching')};
    case 'failed':
      return {
        ...NOTHING,
        message:
          state.reason === 'empty'
            ? t('ask.failed.empty', {
                name: sensor?.name ?? state.plan.sensor,
                period: t(`ask.period.${state.plan.period}`),
              })
            : state.reason === 'unsupported' && suggested
              ? t('ask.failed.unsupportedTry')
              : t(`ask.failed.${state.reason}`),
      };
    case 'answered': {
      const {plan, answer} = state;
      // a moments answer is of a moments plan, the one that has a test; the loader runs the form the plan names, so any other pair has no words
      if (answer.kind === 'moments') return 'test' in plan ? momentsView(plan, answer, t, fmt, sensor) : NOTHING;
      if (answer.kind === 'total') return plan.form === 'total' ? totalView(plan, answer, t, fmt, sensor) : NOTHING;
      if (answer.kind === 'compare')
        return plan.form === 'compare' ? compareView(plan, answer, t, fmt, sensor) : NOTHING;
      const name = sensor?.name ?? plan.sensor;
      const unit = sensor?.unit ?? '';
      const period = t(`ask.period.${plan.period}`);
      return {
        message: null,
        summary: t('ask.summary.series', {
          name,
          period,
          low: figure(fmt, answer.low, unit),
          high: figure(fmt, answer.high, unit),
        }),
        mean: t('ask.mean', {mean: figure(fmt, answer.mean, unit)}),
        understood: t('ask.understood.series', {name, period}),
        coverage: answer.coverage < 1 ? t('ask.coverage', {date: fmt.date(answer.from)}) : null,
      };
    }
  }
}
