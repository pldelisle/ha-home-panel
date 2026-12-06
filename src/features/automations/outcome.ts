// How a run of an automation ended, parsed once from its row of `trace/list` and, when held, its trace and its config: the
// closed `Outcome` union every surface of the tab words (the flow's sentence, the card's status, the picker's dot, the line's dot,
// the cards' picks, the "Didn't run" list), and the failing check of a stopped run.
// Pattern: parse, don't validate (King; ADR 0061, as ADR 0015 for the config and ADR 0040 for a model's reply), a pure function
// (Bernhardt, functional core): nothing downstream reads `script_execution`, `state` or a step's `result` again.
// Must not: word anything (outcome-text.ts does), read the clock or the DOM, or guess a field the trace does not hold.
import type {AutomationConfig, Trace, TraceStep, TraceSummary} from '../../core/ha.ts';
import {asList} from '../../providers/automations.ts';
import {checkReason, conditionAt, type Reason} from './reason.ts';

export type {Reason} from './reason.ts';

export type Outcome =
  | {kind: 'ran'; steps: number; seconds: number | null}
  /** `at` is the path of the step it waits at. */
  | {kind: 'running'; at: string | null; since: number}
  /** A condition of the automation was false. */
  | {kind: 'stopped'; check: string; reason: Reason}
  /** A condition among the actions was false. */
  | {kind: 'halted'; step: string; reason: Reason; steps: number}
  | {kind: 'skipped'; why: 'already_running' | 'max_runs'; since: number | null}
  | {kind: 'failed'; step: string | null; message: string | null}
  | {kind: 'ended'; how: 'aborted' | 'cancelled'; steps: number}
  | {kind: 'unknown'; execution: string};

export type OutcomeKind = Outcome['kind'];

type Config = Record<string, unknown>;

const lastOf = (trace: Trace | null, path: string): TraceStep | null => {
  const steps = trace?.trace?.[path];
  return steps?.length ? steps[steps.length - 1] : null;
};
const isFalse = (step: TraceStep | null): boolean => step?.result?.result === false;
const timeOf = (step: TraceStep | null): number => (step?.timestamp ? Date.parse(step.timestamp) : 0) || 0;
const startOf = (s: TraceSummary): number => Date.parse(s.timestamp.start);

/**
 * The paths of the condition steps the flow draws as nodes, by the rule of the graph's `conditionTree`: an `and` or an `or`
 * of several parts with no alias is split (an `or` keeps a node of its own, its gate), anything else is one node.
 */
export function conditionNodes(config: AutomationConfig): Set<string> {
  const nodes = new Set<string>();
  const walk = (c: unknown, path: string): void => {
    if (typeof c === 'object' && c !== null) {
      const o = c as Config;
      const parts = asList(o.conditions);
      if ((o.condition === 'or' || o.condition === 'and') && !o.alias && parts.length > 1) {
        if (o.condition === 'or') nodes.add(path);
        parts.forEach((x, j) => walk(x, `${path}/conditions/${j}`));
        return;
      }
    }
    nodes.add(path);
  };
  asList(config.conditions ?? config.condition).forEach((c, i) => walk(c, `condition/${i}`));
  return nodes;
}

/**
 * The check that stopped a run: among the condition steps the flow draws (`nodes`; without them, every path but an entity's
 * own record under a check, `…/entity_id/<n>`) whose result is false, the one with no such step under it, the latest by
 * timestamp and then the deepest by path. Null when none failed.
 */
export function failingCheck(trace: Trace | null, nodes?: ReadonlySet<string>): string | null {
  const isNode = (p: string) => (nodes ? nodes.has(p) : !/\/entity_id\/\d+$/.test(p));
  const failed = Object.keys(trace?.trace ?? {}).filter(
    p => p.startsWith('condition/') && isNode(p) && isFalse(lastOf(trace, p)),
  );
  const leaves = failed.filter(p => !failed.some(q => q.startsWith(`${p}/`)));
  leaves.sort((x, y) => timeOf(lastOf(trace, y)) - timeOf(lastOf(trace, x)) || y.length - x.length);
  return leaves[0] ?? null;
}

/** A path that records a check or a branch of an action, not a step: an `if`'s check, a `choose` option and its checks, a loop's `while` or `until`. */
const CHECK_RECORD = /\/(?:if|conditions?)(?:\/|$)|\/choose\/\d+$|\/repeat\/(?:while|until)\/|\/entity_id\/\d+$/;

/**
 * The action steps a trace visited, the rule the flow's "N steps ran" counts by (graph.ts reads this too): one per action path,
 * with no condition record (an `if`'s own check, a `choose` option and its checks, an entity's record under a check) and no
 * container record (an `if` or a `choose` is a decision, drawn as a diamond, and not a step it took; a `sequence` block or a
 * `parallel` only holds the steps under it, which count). A container is known by the config when it is held, and by what the
 * trace records (a `choice`, or the paths under it) when it is not.
 */
export function actionSteps(trace: Trace | null, config: AutomationConfig | null = null): string[] {
  const all = Object.keys(trace?.trace ?? {});
  const container = (p: string): boolean => {
    const c = conditionAt(config, p) as Config | undefined;
    return (
      lastOf(trace, p)?.result?.choice !== undefined ||
      (!!c && typeof c === 'object' && !!(c.if || c.choose || c.parallel || (c.sequence && !c.action))) ||
      all.some(q => [`${p}/if`, `${p}/choose/`, `${p}/sequence/`, `${p}/parallel/`].some(s => q.startsWith(s)))
    );
  };
  return all.filter(p => (p === 'action' || p.startsWith('action/')) && !CHECK_RECORD.test(p) && !container(p));
}

/**
 * The `or` above `check`, at any depth, that was false: the reason names every part of it, not the one leaf below an `and`
 * inside it. With several (an `or` in an `or`), the outermost, whose reason holds the inner ones. Null when none. Every part
 * must have recorded false, as `checkReason` needs to name them: with a part's record missing, the leaf's own reason is kept.
 */
function failedOr(trace: Trace | null, config: AutomationConfig | null, check: string): string | null {
  let outer: string | null = null;
  let path = check;
  for (let m = /^(.*)\/conditions\/\d+$/.exec(path); m; m = /^(.*)\/conditions\/\d+$/.exec(path)) {
    path = m[1];
    const c = conditionAt(config, path) as Config | undefined;
    if (!c || typeof c !== 'object' || c.condition !== 'or' || c.alias) continue;
    const parts = asList(c.conditions);
    if (parts.length > 1 && parts.every((_, j) => isFalse(lastOf(trace, `${path}/conditions/${j}`)))) outer = path;
  }
  return outer;
}

/** The start of the run of the same automation that was still going when `summary` started, among `list`; null when none is stored. */
function runningAt(summary: TraceSummary, list: TraceSummary[] | undefined): number | null {
  const start = startOf(summary);
  const going = (list ?? [])
    .filter(s => s.item_id === summary.item_id && s.run_id !== summary.run_id && startOf(s) < start)
    .filter(s => !s.timestamp.finish || Date.parse(s.timestamp.finish) > start)
    .map(startOf)
    .sort((a, b) => b - a);
  return going[0] ?? null;
}

/** The step whose last record holds an error, else null. */
const erroredStep = (trace: Trace | null): string | null =>
  Object.keys(trace?.trace ?? {}).find(p => !!lastOf(trace, p)?.error) ?? null;

/**
 * How a run ended. With the row alone it gives the kind and what the row knows (a stopped run's reason is `unstated`); with
 * the trace it finds the check and its reason; with `list`, the run a skipped one overlapped.
 */
export function runOutcome(
  summary: TraceSummary,
  trace: Trace | null,
  config: AutomationConfig | null,
  list?: TraceSummary[],
): Outcome {
  const cfg = config ?? ((trace?.config as AutomationConfig | undefined) || null);
  if (summary.state === 'running')
    return {kind: 'running', at: summary.last_step || trace?.last_step || null, since: startOf(summary)};
  const execution = summary.script_execution;
  switch (execution) {
    case 'finished': {
      const finish = summary.timestamp.finish;
      return {
        kind: 'ran',
        steps: actionSteps(trace, cfg).length,
        seconds: finish ? (Date.parse(finish) - startOf(summary)) / 1000 : null,
      };
    }
    case 'failed_conditions': {
      const leaf = trace ? failingCheck(trace, cfg ? conditionNodes(cfg) : undefined) : null;
      if (!leaf) return {kind: 'stopped', check: summary.last_step ?? '', reason: {kind: 'unstated'}};
      const check = failedOr(trace, cfg, leaf) ?? leaf;
      return {kind: 'stopped', check, reason: checkReason(trace as Trace, check, cfg)};
    }
    case 'failed_single':
      return {kind: 'skipped', why: 'already_running', since: runningAt(summary, list)};
    case 'failed_max_runs':
      return {kind: 'skipped', why: 'max_runs', since: runningAt(summary, list)};
    case 'error':
      return {
        kind: 'failed',
        step: erroredStep(trace) ?? summary.last_step ?? trace?.last_step ?? null,
        message: summary.error ?? trace?.error ?? null,
      };
    case 'aborted': {
      const step = trace?.last_step ?? summary.last_step;
      if (step?.startsWith('action/') && isFalse(lastOf(trace, step))) {
        // the steps it took before the check, its own records and the blocks that hold it left out
        const steps = actionSteps(trace, cfg).filter(
          p => p !== step && !step.startsWith(`${p}/`) && !p.startsWith(`${step}/`),
        ).length;
        return {kind: 'halted', step, reason: checkReason(trace as Trace, step, cfg), steps};
      }
      return {kind: 'ended', how: 'aborted', steps: actionSteps(trace, cfg).length};
    }
    case 'cancelled':
      return {kind: 'ended', how: 'cancelled', steps: actionSteps(trace, cfg).length};
    default:
      return {kind: 'unknown', execution: String(execution)};
  }
}

/** The kind of a run's outcome from its row alone: what a dot, a pick and a count need. */
export const outcomeKind = (summary: TraceSummary): OutcomeKind => runOutcome(summary, null, null).kind;

/** The outcome is one of a run that did not run: what the "Didn't run" list holds. */
export const didNotRun = (o: Outcome): boolean =>
  o.kind === 'stopped' || o.kind === 'halted' || o.kind === 'skipped' || o.kind === 'failed';
