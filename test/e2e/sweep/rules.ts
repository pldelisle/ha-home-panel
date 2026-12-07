// The sweep's rules: pure functions from what the collector read to what must never be on a screen, the known findings and the judge.
// Pattern: Specification (Evans and Fowler, Domain-Driven Design; Fowler, "Specifications"): one rule per kind of garbage, each named in its finding, run in the order of `RULES`;
// the collector (collect.ts) is its Humble Object (Meszaros, xUnit Test Patterns), so a rule is proven here with literal data and no browser.
// The rules are negative: they say what must never show, not what a pane should say (that is each feature's own test). A finding is `{scenario, tab, language, rule, text, element}`.
// Must not: import Playwright or touch a page, read a clock, or weaken a rule to quiet a finding (a text a rule reports wrongly goes in `ALLOWED` with its reason; a real one is filed and goes in `KNOWN` with its issue).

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

export const RULES: Rule[] = [notAValue];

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
