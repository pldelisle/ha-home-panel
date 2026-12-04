// automationsModel: what the Automations page shows, from the automations' states and what the loader read: the line under the
// heading, the Today card (the timeline's dots and its tiles), the flow cards with their Mermaid definitions, and the list of every automation; each part on its own
// (`todayModel`, `flowModel`, `rowsModel`, `automationsBar`) for the card of the dashboard that shows it (spec 44, Dashboards 12), and `automationsModel` as the three together.
// Pattern: a view model (Fowler, Presentation Model) the cards place, the rules of the legacy `renderAuto()`, worded in the panel's
// language through the catalog, so French is the catalog's from the first paint.
// Must not: read the clock or the DOM (the time, the width and the theme's colours are passed in), load anything, or draw.
import {capitalise} from '../../core/figures.ts';
import type {AutomationConfig, Trace, TraceSummary} from '../../core/ha.ts';
import type {HassEntities} from '../../core/hass.ts';
import type {Formatters} from '../../core/i18n/format.ts';
import type {MessageKey} from '../../core/i18n/en.ts';
import type {Translate} from '../../core/i18n/messages.ts';
import type {Names} from '../../core/i18n/names.ts';
import {missedRuns, minutesOfDay, upcomingRuns, type Automation} from '../../providers/automations.ts';
import {sunNext} from '../../providers/sun.ts';
import type {Chip} from '../../ui/card-parts.ts';
import {automationGraph} from './graph.ts';
import {didNotRun, outcomeKind, runOutcome} from './outcome.ts';
import {outcomeShort} from './outcome-text.ts';
import {toMermaid, type FlowTokens} from './mermaid-def.ts';
import {shortAlias} from './sentences.ts';
import {timelineLayout, isMiss, isUp, type DotClass, type TimelineDot} from './timeline-layout.ts';
import {elapsedText, midnightOf, noiseOf, pickedRuns, todayRuns, type Selection, type TracesData} from './traces.ts';

export interface AutomationsInputs {
  automations: Automation[];
  states: HassEntities;
  now: number;
  /** The width the timeline is laid out for, in pixels. */
  width: number;
  /** The phone's layout: the flows run top to bottom. */
  compact: boolean;
  tokens: FlowTokens;
}

export interface AutomationsDeps {
  t: Translate;
  fmt: Formatters;
  names: Names;
}

/** One dot of the Today line, or several runs close together. */
export interface DotView {
  key: string;
  /** Its place on the line, in percent. */
  x: number;
  cls: DotClass;
  /** How many runs it stands for. */
  n: number;
  /** The label row, or -1 for none. */
  row: -1 | 0 | 1;
  label: string;
  description: string;
  /** The automation it selects, and the run (absent for one still to come). */
  item: string;
  run?: string;
}

export interface TileView {
  label: string;
  value: string;
  sub: string;
}

export interface TodayView {
  title: string;
  caption: string;
  status: string;
  nowPct: number;
  /** The hour marks of the line: where each sits (percent) and its label in the house's format. */
  hours: {pct: number; label: string}[];
  dots: DotView[];
  /** The marks a dot takes, each with its words, drawn under the line as the flow's lines are: four, and a fifth on a day with a missed run. */
  legend: {mark: 'ran' | 'skip' | 'now' | 'up' | 'miss'; label: string}[];
  /** What did not run today, under the legend (spec 35); null on a day when everything ran. */
  didNotRun: {title: string; rows: DidNotRunRow[]; more: string | null} | null;
  /** Ran today, Next, and Then: Then is left out when nothing follows Next. */
  tiles: TileView[];
}

/** A row of the "Didn't run" list: a run that did not run, or a missed one (no `run`); a tap selects it as its dot does. */
export interface DidNotRunRow {
  key: string;
  time: string;
  name: string;
  reason: string;
  item: string;
  run?: string;
}

export type CardKind = 'selected' | 'running' | 'decision' | 'completed';
export type StatusTone = 'plain' | 'warn' | 'bad' | 'ok';

export interface PickChip {
  run: string;
  label: string;
  sel: boolean;
  /** The colour token of its dot. */
  dot: 'warn' | 'crit' | 'ok';
}

export interface FlowCardView {
  /** The run's id, or `none:<item>` for an automation with no run stored. */
  key: string;
  kind: CardKind;
  item: string;
  /** The automation's name, which a sheet's heading says. */
  name: string;
  title: string;
  /** Null when its config could not be read: the card says so and draws nothing else. */
  flow: {
    sentence: string;
    status: {tone: StatusTone; text: string; since?: number};
    picker: PickChip[];
    def: string;
  } | null;
}

export interface AutomationRowView {
  item: string | undefined;
  name: string;
  sub: string;
  off: boolean;
  sel: boolean;
}

export interface AutomationsViewModel {
  sub: string;
  /** Nothing read yet: the loading line. */
  loading: boolean;
  /** Home Assistant refused the runs and none are held: the refusal's line. */
  refused: string | null;
  today: TodayView;
  cards: FlowCardView[];
  /** The line when no card has anything to draw. */
  empty: string | null;
  rows: AutomationRowView[];
}

const KIND: Record<CardKind, MessageKey> = {
  selected: 'automations.card.selected',
  running: 'automations.card.running',
  decision: 'automations.card.decision',
  completed: 'automations.card.completed',
};

/** The colours a flow is drawn in, for a part of the page that draws none (the bar's reading, the Today card, the list). */
export const NO_TOKENS: FlowTokens = {ok: '', crit: '', warn: '', card: '', ring: '', fg: '', fg3: '', line: ''};

/** The hours the Today line marks. */
const TIMELINE_HOURS = [0, 6, 12, 18];
/** The rows the "Didn't run" list shows, the latest first; the rest are counted. */
const DID_NOT_RUN_ROWS = 5;

const startOf = (s: TraceSummary): number => Date.parse(s.timestamp.start);

/** The running status's words: what the flow card writes again each second. */
export const runningText = (since: number, now: number, t: Translate): string =>
  t('automations.status.running', {elapsed: elapsedText(since, now, t)});

/** The line under the heading: what runs now, today's runs and how many are enabled. */
function subLine(
  automations: Automation[],
  list: TraceSummary[],
  runs: number | null,
  noise: (s: TraceSummary) => boolean,
  t: Translate,
): string {
  const running = list.filter(s => outcomeKind(s) === 'running' && !noise(s)).length;
  const off = automations.filter(a => !a.on).length;
  return [
    running ? t('automations.sub.running', {n: running}) : t('automations.sub.idle'),
    ...(runs === null ? [] : [t('automations.sub.runsToday', {n: runs})]),
    t('automations.sub.enabled', {n: automations.length - off}),
    ...(off ? [t('automations.sub.off', {n: off})] : []),
  ].join(' · ');
}

/** The word under a section in the phone's More list: how many run now, else how many there are. */
export function automationsBrief(automations: Automation[], t: Translate): string | null {
  const running = automations.filter(a => a.current).length;
  return running
    ? t('automations.sub.running', {n: running})
    : automations.length
      ? t('automations.count', {n: automations.length})
      : null;
}

function statusOf(
  run: TraceSummary | undefined,
  trace: Trace | null,
  now: number,
  deps: AutomationsDeps,
): {tone: StatusTone; text: string; since?: number} {
  const {t, fmt} = deps;
  if (!run) return {tone: 'plain', text: t('automations.status.none')};
  const start = startOf(run);
  const at = fmt.time(new Date(start));
  const kind = runOutcome(run, trace, null).kind;
  switch (kind) {
    case 'running':
      return {tone: 'warn', text: runningText(start, now, t), since: start};
    case 'stopped':
    case 'halted':
      return {tone: 'bad', text: t('automations.status.stopped', {time: at})};
    case 'failed':
      return {tone: 'bad', text: t('automations.status.error', {time: at})};
    case 'skipped':
      return {tone: 'plain', text: t('automations.status.skipped', {time: at})};
    case 'ran':
    case 'ended':
    case 'unknown': {
      const finish = run.timestamp.finish;
      return {tone: 'ok', text: t('automations.status.done', {time: finish ? fmt.timeSeconds(new Date(finish)) : at})};
    }
  }
}

/** The colour of a run's dot in the picker: running, did not run, or ran. */
function pickDot(run: TraceSummary, trace: Trace | null): PickChip['dot'] {
  const kind = runOutcome(run, trace, null).kind;
  return kind === 'running' ? 'warn' : kind === 'stopped' || kind === 'failed' || kind === 'halted' ? 'crit' : 'ok';
}

/** What each part of the page reads of the runs: the list in order, the noise rule, the runs of today and those that ran (not stopped at a condition). */
interface RunsRead {
  list: TraceSummary[];
  noise: (s: TraceSummary) => boolean;
  today: TraceSummary[];
  ran: TraceSummary[];
}

function runsRead(inputs: AutomationsInputs, data: TracesData, fmt: Formatters): RunsRead {
  const list = (data.list ?? []).slice().sort((a, b) => startOf(a) - startOf(b));
  const noise = noiseOf(data.configs);
  const midnight = midnightOf(inputs.now, fmt);
  const today = todayRuns(list, midnight, noise);
  // a run stopped at a check, or refused because it was already running, did not run
  const ran = today.filter(s => {
    const o = runOutcome(s, null, null);
    return o.kind !== 'stopped' && !(o.kind === 'skipped' && o.why === 'already_running');
  });
  return {list, noise, today, ran};
}

/** The runs still to come today, in order: the Today card's hollow dots and its Next and Then tiles, and the bar's Next chip. */
const comingUp = (inputs: AutomationsInputs, data: TracesData, fmt: Formatters) =>
  upcomingRuns(data.configs, inputs.automations, inputs.now, sunNext(inputs.states), fmt);

/** Where the page's reading stands: nothing read yet (the loading line), or Home Assistant refused the runs and none are held (the refusal's line). Both are null once the runs are read. */
export function readState(data: TracesData, t: Translate): {loading: boolean; refused: string | null} {
  return {
    loading: !data.list && !data.error,
    refused: data.error && !data.list ? t('automations.refused', {error: data.error}) : null,
  };
}

/**
 * What the page's header bar says (spec 44, Dashboards 12): the line under the name (what runs now, how many are on and off) and the chips: how many ran today and when the next is due. Both are left out until the runs are
 * read: the count of automations stands in for the line, and a chip that would say "0 runs" before Home Assistant has answered would be false.
 */
export function automationsBar(
  inputs: Pick<AutomationsInputs, 'automations' | 'states' | 'now'>,
  data: TracesData,
  deps: AutomationsDeps,
): {sub: string; chips: Chip[]} {
  const {t, fmt} = deps;
  const {automations} = inputs;
  if (!data.list) return {sub: t('automations.count', {n: automations.length}), chips: []};
  const full = {...inputs, width: 0, compact: false, tokens: NO_TOKENS};
  const {list, noise, ran} = runsRead(full, data, fmt);
  const [next] = comingUp(full, data, fmt);
  return {
    sub: subLine(automations, list, null, noise, t),
    chips: [
      {icon: 'flow', text: t('automations.sub.runsToday', {n: ran.length})},
      ...(next ? [{icon: 'clock' as const, text: t('automations.chip.next', {time: fmt.time(new Date(next.t))})}] : []),
    ],
  };
}

/** The Today card: the day's line with its dots, the legend and the tiles. */
export function todayModel(inputs: AutomationsInputs, data: TracesData, deps: AutomationsDeps): TodayView {
  const {automations, now} = inputs;
  const {t, fmt} = deps;
  const {list, today, ran} = runsRead(inputs, data, fmt);
  const byItem = new Map(automations.filter(a => a.item).map(a => [a.item as string, a]));
  const words = {t, fmt, states: inputs.states, names: deps.names};
  const nameOfRun = (item: string) => byItem.get(item)?.name || item;

  // how each of today's runs ended, with its trace once read; a run that did not run has its reason in words
  const outcomes = today.map(summary => {
    const config = data.configs[summary.item_id] ?? null;
    const outcome = runOutcome(summary, data.traces[`${summary.item_id}/${summary.run_id}`] ?? null, config, list);
    return {summary, outcome, reason: didNotRun(outcome) ? outcomeShort(outcome, config, words) : null};
  });
  // a dot's own word already says "did nothing" or "error": the reason is added once the trace has told more
  const bare = new Set([capitalise(t('automations.dots.skipped')), capitalise(t('automations.outcome.short.error'))]);
  const known = (reason: string | null) => (reason === null || bare.has(reason) ? undefined : reason);
  const missed = missedRuns(data.configs, automations, list, now, fmt).map(m => ({
    ...m,
    reason: capitalise(
      m.cause.kind === 'off'
        ? t('automations.missed.off')
        : m.cause.kind === 'inactive_until'
          ? t('automations.missed.inactiveUntil', {time: fmt.time(new Date(m.cause.since))})
          : t('automations.missed.unknown'),
    ),
  }));

  // the Today line: runs closer together than a dot is wide share one dot, with the count on it
  const up = comingUp(inputs, data, fmt);
  const dots: TimelineDot[] = [
    ...outcomes.map(({summary, reason}) => ({
      summary,
      mins: minutesOfDay(summary.timestamp.start, fmt),
      item: summary.item_id,
      name: nameOfRun(summary.item_id),
      reason: known(reason),
    })),
    ...up.map(u => ({up: true as const, ...u})),
    ...missed.map(m => ({miss: true as const, item: m.item, name: m.name, t: m.t, mins: m.mins, reason: m.reason})),
  ].sort((a, b) => a.mins - b.mins);

  // what did not run today, the latest first: the runs that did not, and the missed runs
  const rows: DidNotRunRow[] = [
    ...outcomes
      .filter(o => o.reason !== null)
      .map(({summary, reason}) => ({
        key: summary.run_id,
        at: Date.parse(summary.timestamp.start),
        item: summary.item_id,
        run: summary.run_id,
        name: nameOfRun(summary.item_id),
        reason: reason as string,
      })),
    ...missed.map(m => ({key: `miss:${m.item}:${m.t}`, at: m.t, item: m.item, name: m.name, reason: m.reason})),
  ]
    .sort((a, b) => b.at - a.at)
    .map(({at, ...row}) => ({...row, time: fmt.time(new Date(at))}));
  const shown = rows.slice(0, DID_NOT_RUN_ROWS);
  const layout = timelineLayout(dots, inputs.width || 800, now, {t, fmt});
  const skipped = today.filter(s => outcomeKind(s) === 'stopped').length;
  const [next, then] = up;
  return {
    title: t('automations.today.title'),
    caption: t('automations.today.caption'),
    status: `${fmt.dateWeekday(new Date(now))} · ${fmt.time(now)}`,
    nowPct: layout.nowPct,
    hours: TIMELINE_HOURS.map(h => ({pct: (h / 24) * 100, label: fmt.hourOfDay(h)})),
    dots: layout.groups.map((g, i) => {
      const d = g.dots[0];
      return {
        key: isUp(d) ? `up:${d.item}:${d.t}` : isMiss(d) ? `miss:${d.item}:${d.t}` : `${d.summary.run_id}:${i}`,
        x: g.x,
        cls: g.cls,
        n: g.dots.length,
        row: g.row,
        label: g.label,
        description: g.description,
        item: d.item,
        run: isUp(d) || isMiss(d) ? undefined : d.summary.run_id,
      };
    }),
    legend: [
      {mark: 'ran', label: t('automations.dots.ran')},
      {mark: 'skip', label: t('automations.dots.skipped')},
      {mark: 'now', label: t('automations.dots.now')},
      {mark: 'up', label: t('automations.dots.up')},
      ...(missed.length ? [{mark: 'miss' as const, label: t('automations.dots.missed')}] : []),
    ],
    didNotRun: shown.length
      ? {
          title: t('automations.didNotRun.title'),
          rows: shown,
          more: rows.length > shown.length ? t('automations.didNotRun.more', {n: rows.length - shown.length}) : null,
        }
      : null,
    tiles: [
      {
        label: t('automations.tile.ranToday'),
        value: String(ran.length),
        sub: skipped ? t('automations.tile.skipped', {n: skipped}) : t('automations.tile.allPassed'),
      },
      {
        label: t('automations.tile.next'),
        value: next ? fmt.time(new Date(next.t)) : t('automations.tile.none'),
        sub: next ? shortAlias(next.name) : t('automations.tile.nothingElse'),
      },
      ...(then
        ? [{label: t('automations.tile.then'), value: fmt.time(new Date(then.t)), sub: shortAlias(then.name)}]
        : []),
    ],
  };
}

/** The flow cards: the selected run (or the selected automation's shape), then running now, the last decision, the last completed; and the line for when none has anything to draw. */
export function flowModel(
  inputs: AutomationsInputs,
  data: TracesData,
  selection: Selection | null,
  deps: AutomationsDeps,
): {cards: FlowCardView[]; empty: string | null} {
  const {automations, states, now} = inputs;
  const {t, fmt} = deps;
  const byItem = new Map(automations.filter(a => a.item).map(a => [a.item as string, a]));
  const [sel, running, decision, completed] = pickedRuns(data, selection);
  const seen = new Set<string>();
  const cards: FlowCardView[] = [];
  const card = (run: TraceSummary | undefined, kind: CardKind, item?: string) => {
    const it = run ? run.item_id : item;
    if (!it) return;
    const key = run ? run.run_id : `none:${it}`;
    if (seen.has(key)) return;
    seen.add(key);
    const name = byItem.get(it)?.name ?? it;
    const title = `${t(KIND[kind])} · ${name}`;
    const trace: Trace | undefined = run && data.traces[`${it}/${run.run_id}`];
    // a trace carries the config it ran with, for an automation whose own could not be read
    const config = data.configs[it] || (trace?.config as AutomationConfig | undefined) || null;
    if (!config) {
      cards.push({key, kind, item: it, name, title, flow: null});
      return;
    }
    const graph = automationGraph(
      config,
      trace ?? null,
      run ?? null,
      {t, fmt, states, names: deps.names},
      data.list ?? [],
    );
    const runsOf =
      kind === 'selected'
        ? (data.list ?? [])
            .filter(x => x.item_id === it)
            .sort((x, y) => startOf(y) - startOf(x))
            .slice(0, 8)
        : [];
    const day = fmt.isoDay(now);
    cards.push({
      key,
      kind,
      item: it,
      name,
      title,
      flow: {
        sentence: graph.sentence || (run ? '' : t('automations.card.shapeOnly')),
        status: statusOf(run, trace ?? null, now, deps),
        picker:
          runsOf.length > 1
            ? runsOf.map(x => ({
                run: x.run_id,
                sel: !!run && x.run_id === run.run_id,
                dot: pickDot(x, data.traces[`${x.item_id}/${x.run_id}`] ?? null),
                label: `${fmt.isoDay(startOf(x)) === day ? '' : `${fmt.date(new Date(x.timestamp.start))} `}${fmt.time(new Date(x.timestamp.start))}`,
              }))
            : [],
        def: toMermaid(graph, inputs.tokens, inputs.compact),
      },
    });
  };
  if (sel || selection) card(sel, 'selected', selection?.item);
  card(running, 'running');
  card(decision, 'decision');
  card(completed, 'completed');
  return {cards, empty: cards.length ? null : t('automations.noRuns')};
}

/** Every automation, the latest first. */
export function rowsModel(
  inputs: Pick<AutomationsInputs, 'automations' | 'now'>,
  selection: Selection | null,
  deps: AutomationsDeps,
): AutomationRowView[] {
  const {t, fmt} = deps;
  const lastOf = (a: Automation) => (a.last ? Date.parse(a.last) : 0);
  const day = fmt.isoDay(inputs.now);
  return inputs.automations
    .slice()
    .sort((x, y) => lastOf(y) - lastOf(x))
    .map(a => ({
      item: a.item,
      name: a.name,
      off: !a.on,
      sel: !!selection && selection.item === a.item,
      sub: !a.on
        ? t('automations.chip.off')
        : a.current
          ? t('automations.chip.running')
          : a.last
            ? fmt.isoDay(lastOf(a)) === day
              ? fmt.time(new Date(a.last))
              : fmt.date(new Date(a.last))
            : t('automations.chip.never'),
    }));
}

export function automationsModel(
  inputs: AutomationsInputs,
  data: TracesData,
  selection: Selection | null,
  deps: AutomationsDeps,
): AutomationsViewModel {
  const {t, fmt} = deps;
  const {loading, refused} = readState(data, t);
  const {list, noise, ran} = runsRead(inputs, data, fmt);
  const {cards, empty} = flowModel(inputs, data, selection, deps);
  return {
    sub: loading
      ? t('automations.count', {n: inputs.automations.length})
      : subLine(inputs.automations, list, ran.length, noise, t),
    loading,
    refused,
    today: todayModel(inputs, data, deps),
    cards,
    empty,
    rows: rowsModel(inputs, selection, deps),
  };
}
