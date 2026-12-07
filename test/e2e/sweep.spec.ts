// The sweep (spec 39, WebKit 4): every tab of the healthy full house and of each outage house, in English, read for garbage (`NaN`, `undefined`, `null`, `Infinity`, `[object Object]`).
// Pattern: one generic test over a Registry of scenarios (Fowler, Registry; test/houses/outages.mjs), a Humble Object collector (test/e2e/sweep/collect.ts) and Specification rules (test/e2e/sweep/rules.ts);
// a new tab or a new outage is swept with no edit here. The rules are negative: they say what must never show, not what a pane should say during an outage (each feature's own tests do).
// What a run finds that is filed is in `KNOWN`, with its issue; a known finding that is gone fails the run until its line is deleted, so the list cannot rot.
// Must not: weaken a rule, add a finding to `KNOWN` with no issue, or open a sheet or the More page (the sweep reads the tabs).
import {test, expect, eachShownTab, fontsLoaded, type House} from './fixtures';
import {AFTERNOON, FULL_CFG} from './houses';
import {OUTAGES} from '../houses/outages.mjs';
import {settled} from './visual/settle';
import {collect} from './sweep/collect';
import {judge, KNOWN, runRules, table, type Collected, type Finding} from './sweep/rules';

const SCENARIOS = ['healthy', ...Object.keys(OUTAGES)];

// the pane is read once the page is at rest: fonts loaded, flows drawn, animations ended, then two equal reads 250 ms apart (a chart draws after its history arrives)
async function collectAtRest(
  house: House,
  tab: string,
  target = house.root().locator(`#pane-${tab}`),
): Promise<Collected> {
  await expect(target).toBeVisible();
  await fontsLoaded(house);
  if (tab === 'auto') {
    await expect(house.root().locator('#pane-auto .augraph svg').first()).toBeVisible({timeout: 10_000});
    await expect(house.root().locator('#pane-auto .augraph:not([data-drawn])')).toHaveCount(0);
  }
  await settled(house);
  let last = JSON.stringify(await collect(target));
  await expect
    .poll(
      async () => {
        await house.page.waitForTimeout(250);
        const now = JSON.stringify(await collect(target));
        const same = now === last;
        last = now;
        return same;
      },
      {timeout: 15_000},
    )
    .toBe(true);
  return JSON.parse(last) as Collected;
}

for (const scenario of SCENARIOS) {
  const outage = scenario === 'healthy' ? undefined : scenario;
  test.describe(`${scenario}, en`, () => {
    test.use({houseOpts: {cfg: FULL_CFG, outage, lang: 'en', time: AFTERNOON}});

    test(`${scenario}, en: no garbage on any tab`, async ({house}, testInfo) => {
      const findings: Finding[] = [];
      const read = (c: Collected, tab: string) => findings.push(...runRules(c, {scenario, tab, language: 'en'}));
      await eachShownTab(house, async (tab, pane) => {
        // Home's header is the shell's own row; on every other tab the bar is inside the pane, which is read with it
        if (tab === 'home')
          read(await collectAtRest(house, 'home', house.root().locator('hp-header').first()), 'header');
        read(await collectAtRest(house, tab, pane), tab);
      });
      // With the recorder down, the panels say so in the console, one `home-panel <feature> <what> Error: the recorder is down` per read that failed, as every feature's own test of a failed read expects.
      // Only those are expected: any other error (a page error, a TypeError a pane logs) stays in `house.errors`, which the fixture fails the test on.
      if (OUTAGES[scenario]?.recorder === 'down') {
        const said = /^home-panel [\w -]+ Error: the recorder is down(\n|$)/;
        const expected = house.errors.filter(e => said.test(e));
        expect(expected.length, 'the panels say that the recorder is down').toBeGreaterThan(0);
        house.errors.splice(0, house.errors.length, ...house.errors.filter(e => !said.test(e)));
      }
      const {fresh, stale} = judge(findings, KNOWN, testInfo.project.name);
      expect(fresh, table(fresh, 'fresh findings: file each, then add it to KNOWN with its issue')).toEqual([]);
      expect(stale, table(stale, 'stale known findings: no longer found, so delete them from KNOWN')).toEqual([]);
    });
  });
}
