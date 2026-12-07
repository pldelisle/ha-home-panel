// The header's elements (#269): the greeting turns at 5:00 by the clock, the weather chip slims beside a live activity and widens when it
// ends, and the clock's small line says when the history last loaded.
import {test, expect, tabletOnly, phoneOnly, type House} from './fixtures';
import {FULL_CFG} from './houses';
import {pill, stopCharging} from './live';
import {composedTab} from './composed';
import {ASK_CFG, withAsk} from './ask';

/**
 * Opens a tab that is not a dashboard yet (composed.ts: the first left, under More on a phone) and gives its key; skips the test once every tab is a
 * dashboard, as nothing keeps the shell's header row then.
 */
const openComposed = async (house: House): Promise<string> => {
  const key = await composedTab(house);
  test.skip(key === null, 'every tab is a dashboard: no pane keeps the shell’s header row');
  await house.tab(key!);
  return key!;
};

test.describe('at 4:59 in the morning', () => {
  test.use({houseOpts: {cfg: FULL_CFG, time: '2026-11-07T04:59:30-05:00'}});

  test('the greeting says good night, then good morning once the clock passes 5:00', async ({house}) => {
    const heading = house.root().locator('#hello h1');
    await expect(heading).toHaveText(/^\s*Good night/);
    await house.clock.runFor(40_000); // the greeting looks at the clock every twenty seconds
    await expect(heading).toHaveText(/^\s*Good morning/);
  });
});

test.describe('in the afternoon', () => {
  test.use({houseOpts: {cfg: FULL_CFG, time: '2026-11-07T14:00:00-05:00'}});
  test.beforeEach(() => tabletOnly()); // a phone's header has no weather chip and no clock

  test('the weather chip shows only its temperature while the car charges, and its condition once it stops', async ({
    house,
  }) => {
    const condition = house.root().locator('hp-weather-chip').locator('small');
    await expect(house.root().locator('hp-weather-chip')).toHaveAttribute('slim', '');
    await expect(condition).toBeHidden();
    await stopCharging(house);
    await expect(condition).toBeVisible();
  });

  test('the clock has no line while the history is fresh; Home says when it was updated once the recorder has stayed down past the interval, and Lights, with no history, never does', async ({
    house,
  }) => {
    await house.root().locator('#gear').click(); // the settings' foot says the history has loaded
    await expect(house.root().locator('#setpop .ccv')).toContainText('statistics refreshed');
    await house.root().locator('#gear').click();
    const note = house.root().locator('#clock small');
    await expect(house.root().locator('#clock')).toBeVisible();
    await expect(note).toHaveCount(0);
    await house.page.evaluate(() => window.house.failStatistics('all')); // Home asks again each minute once the 15 minutes are up, and is not answered
    await house.clock.runFor(20 * 60_000);
    await expect(note).toHaveText('Updated 2:00 pm');
    // twenty minutes without a touch: the idle clock covers the page, and a tap on it wakes the panel (the old rail's scroll into view had done it by chance)
    await house
      .root()
      .locator('#idle')
      .click({position: {x: 10, y: 10}});
    await expect(house.root().locator('#idle')).toBeHidden();
    await house.tab('lights'); // no history on this pane: nothing to say about it
    await expect(note).toHaveCount(0);
    // each failed read is logged by the reader that asked, and the fixture would fail on it
    expect(house.errors.every(e => /^home-panel (stack|live|home) history .*the recorder is down/.test(e))).toBe(true);
    house.errors.length = 0;
  });
});

test.describe('the greeting belongs to Home', () => {
  test.use({houseOpts: {cfg: FULL_CFG, time: '2026-11-07T14:00:00-05:00'}});

  test('Home keeps the greeting with its date and temperatures as its only title; Lights drops them for the tab title', async ({
    house,
  }) => {
    const hello = house.root().locator('#hello');
    await expect(hello.locator('h1')).toBeVisible();
    // under glass the line is the date alone: the weather card and the Climate tile say the temperatures, and the page draws Home's sentence
    await expect(hello.locator('div')).toHaveText('Saturday, November 7');
    await expect(house.root().locator('#pane-home hp-pane-header')).toHaveCount(0); // no second title under the greeting
    // Who is home is a card on a phone, not the greeting too; a tablet's Home has no such card, the header's people say it
    await expect(house.root().locator('hp-who-chips')).toHaveCount(
      test.info().project.name.startsWith('phone') ? 1 : 0,
    );
    await house.tab('lights');
    await expect(hello).toBeHidden();
    await expect(house.root().locator('#gear')).toBeVisible();
  });

  test('every tab has exactly one h1: the greeting on Home, a hidden name for the panel everywhere else', async ({
    house,
  }) => {
    const headings = house.root().getByRole('heading', {level: 1}); // the greeting's, hidden off Home, is not in the page's outline
    await expect(headings).toHaveCount(1);
    await expect(headings).toContainText('Good afternoon');
    // a dashboard's bar is the page's one h1, visible; a pane that is not a dashboard yet keeps the hidden name of the panel
    await house.tab('lights');
    await expect(headings).toHaveCount(1);
    await expect(headings).toHaveText('Lights');
    // while one is left (composed.ts)
    const composed = await composedTab(house);
    if (composed === null) return;
    await house.tab(composed);
    await expect(headings).toHaveCount(1);
    await expect(headings).toHaveText('Home panel');
    expect(await headings.boundingBox().then(box => (box ? box.width * box.height : 0))).toBeLessThanOrEqual(1);
  });

  test('on a tablet the clock and Settings stay above the tab header', async ({house}) => {
    tabletOnly();
    const key = await openComposed(house);
    const clock = await house.root().locator('#clock').boundingBox();
    const title = await house.root().locator(`#pane-${key} hp-pane-header h2`).last().boundingBox();
    expect(clock!.y + clock!.height).toBeLessThanOrEqual(title!.y);
    await expect(house.root().locator('#gear')).toBeVisible();
  });

  test('on a phone the menu button and Settings share one row, and the title starts near the top', async ({house}) => {
    phoneOnly();
    const key = await openComposed(house);
    const menu = await house.root().locator('#menu').boundingBox();
    const gear = await house.root().locator('#gear').boundingBox();
    expect(Math.abs(menu!.y + menu!.height / 2 - (gear!.y + gear!.height / 2))).toBeLessThan(4);
    expect(gear!.x + gear!.width).toBeLessThanOrEqual(393);
    const live = await pill(house).boundingBox(); // the car charges in this house: the pill shows between them
    expect(live!.x).toBeGreaterThan(menu!.x + menu!.width);
    expect(live!.x + live!.width).toBeLessThanOrEqual(gear!.x);
    expect(Math.abs(live!.y + live!.height / 2 - (menu!.y + menu!.height / 2))).toBeLessThan(4);
    const title = await house.root().locator(`#pane-${key} hp-pane-header h2`).first().boundingBox();
    expect(title!.y).toBeLessThan(100);
  });
});

// a phone's Home with the Ask sheet: the Ask button sits beside the gear on the greeting's row, not on a row of its own under the menu
test.describe('a phone with the Ask sheet', () => {
  test.use({houseOpts: {cfg: ASK_CFG}});

  test('the Ask button shares the first row with the menu, the greeting and the gear, just before the gear', async ({
    house,
  }) => {
    phoneOnly();
    await withAsk(house);
    const menu = (await house.root().locator('#menu').boundingBox())!;
    const hello = (await house.root().locator('#hello').boundingBox())!;
    const ask = (await house.root().locator('#ask').boundingBox())!;
    const gear = (await house.root().locator('#gear').boundingBox())!;
    const mid = (b: {y: number; height: number}) => b.y + b.height / 2;
    expect(Math.abs(mid(ask) - mid(gear))).toBeLessThan(4);
    expect(Math.abs(mid(ask) - mid(menu))).toBeLessThan(4);
    expect(ask.x).toBeGreaterThanOrEqual(hello.x + hello.width);
    expect(ask.x + ask.width).toBeLessThanOrEqual(gear.x);
    expect(gear.x + gear.width).toBeLessThanOrEqual(393);
  });
});

// Home Assistant 2026.12 pads the panel's host by the safe area itself: the phone's frame adds only what is left of the inset, so the header
// sits just under the status bar and not a second inset lower
test('on a phone the header keeps its 14 px under a host that Home Assistant already padded', async ({house}) => {
  phoneOnly();
  const top = async () => (await house.root().locator('#menu').boundingBox())!.y;
  const before = await top();
  await house.page.evaluate(() => {
    document.body.style.paddingTop = '59px';
    window.dispatchEvent(new Event('resize'));
  });
  await expect
    .poll(() =>
      house.page.evaluate(() =>
        getComputedStyle(document.querySelector('home-panel')!).getPropertyValue('--hp-ha-inset-top').trim(),
      ),
    )
    .toBe('59px');
  expect(await top()).toBeCloseTo(before + 59, 0);
});

// the header never moves between tabs, at the tablet's two widths and in both languages
for (const {lang, viewport} of [
  {lang: 'en', viewport: {width: 1180, height: 820}},
  {lang: 'fr', viewport: {width: 1024, height: 768}},
] as const) {
  test.describe(`the header's place, ${lang} at ${viewport.width}`, () => {
    test.use({viewport, houseOpts: {cfg: FULL_CFG, lang, time: '2026-11-07T14:00:00-05:00'}});

    // a pane that is not a dashboard (a dashboard's bar folds the header into itself, so the controls keep their place from one dashboard to the next)
    test('the clock, the weather, the live pill and the gear sit in the same place on Home and on a pane that is not a dashboard', async ({
      house,
    }) => {
      tabletOnly();
      const parts = ['#clock', 'hp-weather-chip .wx', '#chips .attchip', '#gear'];
      const boxes = () => Promise.all(parts.map(part => house.root().locator(part).boundingBox()));
      await expect(pill(house)).toBeVisible(); // the car charges in this house
      const onHome = await boxes();
      await openComposed(house);
      await expect(pill(house)).toBeVisible();
      expect(await boxes()).toEqual(onHome);
    });
  });
}

// A bar's chip strip (#1025, audit 2026-12-06 new findings 7 and 9): a strip that does not fit is a tab stop with a name and fades at its cut edge; a strip that fits is neither
test.describe('a dashboard bar’s chips', () => {
  test.use({houseOpts: {cfg: FULL_CFG, time: '2026-11-07T14:00:00-05:00'}});

  const strip = (house: House, tab: string) =>
    house
      .root()
      .locator(`#pane-${tab} hp-header-bar .chipbox`)
      .evaluate(el => ({
        cut: el.scrollWidth > el.clientWidth + 1,
        tabindex: el.getAttribute('tabindex'),
        role: el.getAttribute('role'),
        label: el.getAttribute('aria-label'),
        mask: getComputedStyle(el).maskImage,
      }));

  test('on a phone, a strip that is cut off has a name and a fade at its edge', async ({house}) => {
    phoneOnly();
    await house.tab('car');
    const state = await strip(house, 'car');
    expect(state.cut, 'the Car’s chips do not fit a phone').toBe(true);
    expect(state).toMatchObject({tabindex: '0', role: 'group', label: 'Page details'});
    expect(state.mask).toContain('linear-gradient');
  });

  test('on a tablet, a strip that fits has no tab stop, no name and no fade', async ({house}) => {
    tabletOnly();
    await house.tab('climate');
    const state = await strip(house, 'climate');
    expect(state.cut).toBe(false);
    expect(state).toMatchObject({tabindex: null, role: null, label: null, mask: 'none'});
  });
});
