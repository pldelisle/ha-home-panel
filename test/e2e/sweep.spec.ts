// The sweep (spec 39, WebKit 4): every tab of the healthy full house and of each outage house, in English and in French, read for garbage (`NaN`, `undefined`, `null`, `Infinity`, `[object Object]`, a message key shown raw,
// a card that is a visible box with nothing in it and, in French, a text that is exactly an English catalog entry whose French differs).
// The French run gives the areas French names (`frenchAreas`) and keeps no English display name (no `KEEP_ENGLISH_NAMES`), so an English catalog word on its screen is the panel's own.
// Pattern: one generic test over a Registry of scenarios (Fowler, Registry; test/houses/outages.mjs), a Humble Object collector (test/e2e/sweep/collect.ts) and Specification rules (test/e2e/sweep/rules.ts);
// a new tab or a new outage is swept with no edit here. The rules are negative: they say what must never show, not what a pane should say during an outage (each feature's own tests do).
// What a run finds that is filed is in `KNOWN`, with its issue; a known finding that is gone fails the run until its line is deleted, so the list cannot rot.
// Must not: weaken a rule, add a finding to `KNOWN` with no issue, or open a sheet or the More page (the sweep reads the tabs).
import {test, expect, eachShownTab, fontsLoaded, slowerInWebKit, type House} from './fixtures';
import {AFTERNOON, FULL_CFG} from './houses';
import {OUTAGES} from '../houses/outages.mjs';
import {settled} from './visual/settle';
import {collect} from './sweep/collect';
import {judge, KNOWN, runRules, table, type Collected, type Finding} from './sweep/rules';

// The full house's own English names for three things its households would name in French: the garage door and the two network devices. They are values of the house, not catalog texts, so the French run
// gives them a French name through the public `names:` seam (a French-speaking household's own block), as it gives the areas theirs (`frenchAreas`): then an English word on a French screen is the panel's.
// The sun has no entry: its word in a flow ("Sun", "Soleil") is the panel's own catalog entry, so the sweep is what notices if it goes back to English.
const FRENCH_NAMES = {
  'Garage door': {fr: 'Porte de garage'},
  Gateway: {fr: 'Passerelle'},
  Switch: {fr: 'Commutateur'},
};

const SCENARIOS = ['healthy', ...Object.keys(OUTAGES)];

// Whether the panel still holds something laid out but unseen until its saved order or config arrives (each at most a second and a half):
// Home's grid and a dashboard's grid (`data-unsettled`), the dock, the panes (`data-pending`) and the whole app (`data-config-held`).
// A held pane is visible to Playwright while its grid is `visibility: hidden`, and two reads of it are equal and nearly empty, so the sweep waits it out
// first (WebKit, slower, holds it longer). Through every open shadow root, as the collector reads.
const heldUnseen = (house: House) =>
  house.page.evaluate(() => {
    const held = '[data-unsettled], [data-pending], [data-config-held]';
    const roots: (Document | ShadowRoot)[] = [document];
    for (let i = 0; i < roots.length; i++) {
      if (roots[i].querySelector(held)) return true;
      for (const el of roots[i].querySelectorAll('*')) if (el.shadowRoot) roots.push(el.shadowRoot);
    }
    return false;
  });

// the pane is read once the page is at rest: nothing held unseen, fonts loaded, flows drawn, animations ended, then two equal reads 250 ms apart (a chart draws after its history arrives)
async function collectAtRest(
  house: House,
  tab: string,
  target = house.root().locator(`#pane-${tab}`),
): Promise<Collected> {
  await expect(target).toBeVisible();
  await expect.poll(() => heldUnseen(house), {message: 'the panel holds nothing unseen'}).toBe(false);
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

for (const scenario of SCENARIOS)
  for (const lang of ['en', 'fr'] as const) {
    const outage = scenario === 'healthy' ? undefined : scenario;
    test.describe(`${scenario}, ${lang}`, () => {
      test.use({
        houseOpts: {
          cfg: lang === 'fr' ? {...FULL_CFG, names: FRENCH_NAMES} : FULL_CFG,
          outage,
          lang,
          frenchAreas: lang === 'fr',
          time: AFTERNOON,
        },
      });

      test(`${scenario}, ${lang}: no garbage on any tab`, async ({house}, testInfo) => {
        slowerInWebKit(3, 'every tab is read at rest, about nine seconds in Chromium');
        const findings: Finding[] = [];
        const read = (c: Collected, tab: string) => findings.push(...runRules(c, {scenario, tab, language: lang}));
        await eachShownTab(house, async (tab, pane) => {
          // Home's header is the shell's own row; on every other tab the bar is inside the pane, which is read with it
          if (tab === 'home')
            read(await collectAtRest(house, 'home', house.root().locator('hp-header').first()), 'header');
          read(await collectAtRest(house, tab, pane), tab);
        });
        // With the recorder down, the panels say so in the console, one `home-panel <feature> <what> Error: the recorder is down` per read (WebKit may word the error without its `Error: `) that failed, as every feature's own test of a failed read expects.
        // Only those are expected: any other error (a page error, a TypeError a pane logs) stays in `house.errors`, which the fixture fails the test on.
        if (OUTAGES[scenario]?.recorder === 'down') {
          const said = /^home-panel [\w -]+ (Error: )?the recorder is down(\n|$)/;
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
