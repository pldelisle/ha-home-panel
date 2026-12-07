// The sweep's rules: pure functions from what the collector read to what must never be on a screen, the known findings and the judge.
// Pattern: Specification (Evans and Fowler, Domain-Driven Design; Fowler, "Specifications"): one rule per kind of garbage, each named in its finding, run in the order of `RULES`;
// the collector (collect.ts) is its Humble Object (Meszaros, xUnit Test Patterns), so a rule is proven here with literal data and no browser.
// The rules are negative: they say what must never show, not what a pane should say (that is each feature's own test). A finding is `{scenario, tab, language, rule, text, element}`.
// The catalogs come from src/core/i18n/en.ts and fr.ts, plain objects that import only a type: nothing in them touches the DOM at load, so Playwright and Vitest both read them here and no word list is kept.
// Must not: import Playwright or touch a page, read a clock, or weaken a rule to quiet a finding (a text a rule reports wrongly goes in `ALLOWED` with its reason; a real one is filed and goes in `KNOWN` with its issue).

import {en} from '../../../src/core/i18n/en.ts';
import {fr} from '../../../src/core/i18n/fr.ts';

/** What the collector read from one pane or the header: the visible texts, each with its nearest custom element, and the visible cards. */
export type Collected = {
  texts: Array<{text: string; element: string}>;
  cards: Array<{element: string; width: number; height: number; hasText: boolean; hasDrawing: boolean}>;
};

export type Finding = {
  /** `healthy`, or the name of the outage */
  scenario: string;
  tab: string;
  language: 'en' | 'fr';
  rule: string;
  text: string;
  /** the tag of the nearest custom element the text sits in */
  element: string;
};

export type Rule = {
  name: string;
  check(c: Collected, ctx: {language: 'en' | 'fr'}): Array<Pick<Finding, 'rule' | 'text' | 'element'>>;
};

/** A finding that is filed: the issue says why it is there. `project` limits it to one Playwright project (a finding only WebKit shows). */
export type Known = Finding & {issue: number; project?: string};

/** A word, whole, that is no value: `NaN°` and `21.5 undefined` are reported; `Nano`, `nullable` and `annulé` are not. */
export const notAValue: Rule = {
  name: 'not-a-value',
  check: c =>
    c.texts
      .filter(t => /(?<![\p{L}\p{N}_])(NaN|undefined|null|Infinity|\[object Object\])(?![\p{L}\p{N}_])/u.test(t.text))
      .map(t => ({rule: 'not-a-value', text: t.text, element: t.element})),
};

/** A message key shown as it is: the text, trimmed, is a key of the English catalog (`automations.verb.turn_on`), so a lookup went unanswered. */
export const rawKey: Rule = {
  name: 'raw-key',
  check: c =>
    c.texts
      .filter(t => Object.hasOwn(en, t.text.trim()))
      .map(t => ({rule: 'raw-key', text: t.text.trim(), element: t.element})),
};

/** A visible box with nothing in it: a card at least 40 by 40 with no visible text and no drawing. Its finding has no text, and the card's tag as its element. */
export const emptyCard: Rule = {
  name: 'empty-card',
  check: c =>
    c.cards
      .filter(card => card.width >= 40 && card.height >= 40 && !card.hasText && !card.hasDrawing)
      .map(card => ({rule: 'empty-card', text: '', element: card.element})),
};

// The English entries that can show on a French screen as they are: no ICU parameter (a message with `{count, plural, …}` never equals a rendered text), three characters at least with a letter in them,
// and not the French catalog's own value for the same key. A text that is also the French value of any key (a unit, "Auto") is the same word in both languages and is never reported.
const frenchTexts = new Set<string>(Object.values(fr));
const englishWords = new Set<string>(
  (Object.keys(en) as Array<keyof typeof en>)
    .filter(k => {
      const value = en[k];
      return !value.includes('{') && value.length >= 3 && /\p{L}/u.test(value) && value !== fr[k];
    })
    .map(k => en[k])
    .filter(value => !frenchTexts.has(value)),
);

/**
 * In French only: a text that is, whole and trimmed and in the case it was read, an English catalog entry the French catalog words otherwise.
 * The case is the text node's: the panel capitalises through CSS, so "auto" in a sentence is no match for "Auto".
 */
export const englishInFrench: Rule = {
  name: 'english-in-french',
  check: (c, ctx) =>
    ctx.language !== 'fr'
      ? []
      : c.texts
          .filter(t => englishWords.has(t.text.trim()))
          .map(t => ({rule: 'english-in-french', text: t.text.trim(), element: t.element})),
};

export const RULES: Rule[] = [notAValue, rawKey, emptyCard, englishInFrench];

/** What the sweep found on its first run, each with the issue that tracks it. A finding that no longer occurs fails the run until its line is deleted. */
export const KNOWN: Known[] = [];

/** A text a rule reports wrongly, with the reason. It starts empty: a real finding is filed instead. */
export const ALLOWED: Array<{rule: string; text: string; reason: string}> = [];

/** The findings of one pane (or the header) in one scenario, language and tab: every rule's, a text of one element once, none the allow-list names. */
export function runRules(
  c: Collected,
  where: Pick<Finding, 'scenario' | 'tab' | 'language'>,
  rules: Rule[] = RULES,
  allowed: typeof ALLOWED = ALLOWED,
): Finding[] {
  const seen = new Set<string>();
  const out: Finding[] = [];
  for (const rule of rules)
    for (const f of rule.check(c, {language: where.language})) {
      if (allowed.some(a => a.rule === f.rule && a.text === f.text)) continue;
      const finding: Finding = {...where, ...f};
      const key = keyOf(finding);
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(finding);
    }
  return out;
}

const keyOf = (f: Finding) => JSON.stringify([f.scenario, f.tab, f.language, f.rule, f.text, f.element]);

/**
 * The findings against the known ones: `fresh` are found and not known, `stale` are known and not found. A known finding with a `project`
 * is in play only in that project (`project` is the running one's name): in another it is neither matched nor stale.
 */
export function judge(findings: Finding[], known: Known[], project?: string): {fresh: Finding[]; stale: Known[]} {
  const inPlay = known.filter(k => k.project === undefined || k.project === project);
  const knownKeys = new Set(inPlay.map(keyOf));
  const foundKeys = new Set(findings.map(keyOf));
  return {
    fresh: findings.filter(f => !knownKeys.has(keyOf(f))),
    stale: inPlay.filter(k => !foundKeys.has(keyOf(k))),
  };
}

/** The findings as a table a person reads in a failure, one per line, under a heading; empty for none. */
export function table(findings: Array<Finding & {issue?: number}>, heading: string): string {
  if (!findings.length) return '';
  const rows = findings.map(
    f =>
      `  ${f.scenario} | ${f.tab} | ${f.language} | ${f.rule} | ${JSON.stringify(f.text)} | <${f.element}>${f.issue ? ` | #${f.issue}` : ''}`,
  );
  return [`${heading} (${findings.length}): scenario | tab | language | rule | text | element`, ...rows].join('\n');
}
