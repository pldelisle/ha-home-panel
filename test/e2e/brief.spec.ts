// The Morning brief (spec 34, ADR 0062): on a tablet, the first touch that wakes the idle clock between 5:00 and noon opens a sheet of the day and the night, once a morning per screen;
// it closes by itself after thirty seconds unless touched. The page's clock starts at 7:10 house time and moves (not frozen), so the idle clock comes and goes as it does on the wall.
import {test, expect, tabletOnly, phoneOnly, IDLE_AFTER_MS, type House} from './fixtures';
import {AFTERNOON, FULL_CFG} from './houses';
import {goIdle} from './idle';

/** 7:10 on the test house's Saturday, Toronto time: the morning the brief is due in. */
const MORNING = '2026-11-07T07:10:00-05:00';
/** The brief's chunk, as the build names it. */
const BRIEF_CHUNK = /\/chunks\/brief-[^/]*\.js/;

const briefDialog = (house: House, name = 'Morning brief') => house.root().getByRole('dialog', {name});
const lines = (house: House) => house.root().locator('hp-brief-sheet li.arow');

/** The idle clock comes after five minutes, and a tap in its corner wakes the screen: the overlay is gone once the wake's 400 ms are over. */
async function wake(house: House) {
  await goIdle(house);
  await house
    .root()
    .locator('#idle')
    .click({position: {x: 10, y: 10}});
  await expect(house.root().locator('#idle')).toBeHidden();
}

test.describe('a tablet in the morning', () => {
  test.use({houseOpts: {cfg: FULL_CFG, time: MORNING}});
  test.beforeEach(tabletOnly);

  test('the first touch that wakes the clock opens the brief with its Today lines, and fetches its chunk only then', async ({
    house,
  }) => {
    expect(
      house.chunkRequests.filter(u => BRIEF_CHUNK.test(u)),
      'the brief’s chunk before the wake',
    ).toEqual([]);
    const calls = house.calls.length;
    await wake(house);
    await expect(briefDialog(house)).toBeVisible();
    await expect(house.root().getByRole('heading', {name: 'Today', exact: true})).toBeVisible();
    await expect(lines(house).filter({hasText: 'Now'})).toContainText('20.6° inside · 4.2° outside');
    await expect(lines(house).filter({hasText: 'Car'})).toContainText('64% · 280 km');
    await expect(lines(house).filter({hasText: 'Sunset'})).toBeVisible();
    // the focus is on Close, as every sheet gives it
    await expect(house.root().getByRole('button', {name: 'Close the Morning brief'})).toBeFocused();
    expect(house.chunkRequests.filter(u => BRIEF_CHUNK.test(u))).toHaveLength(1);
    // the brief controls nothing
    expect(house.calls.slice(calls)).toEqual([]);
    expect(await house.page.evaluate(() => localStorage.getItem('home-panel-brief-day'))).toBe('2026-11-07');
  });

  test('While you slept lists the night’s door openings from the recorder, in one state-history request', async ({
    house,
  }) => {
    await wake(house);
    await expect(house.root().getByRole('heading', {name: 'While you slept'})).toBeVisible();
    const openings = lines(house).filter({hasText: /Opened/});
    await expect(openings).toHaveCount(3);
    await expect(openings.first()).toContainText('Opened 11:17 pm to 11:20 pm');
    // the outside's lowest, from the five-minute minimums the recorder keeps
    await expect(lines(house).filter({hasText: 'Down to'})).toBeVisible();
    const reads = await house.page.evaluate(() => window.house.reads);
    expect(reads.filter(read => read.startsWith('history/history_during_period'))).toHaveLength(1);
  });

  test('a recorder whose state history is down says so, with Today still shown', async ({house}) => {
    await house.page.evaluate(() => window.house.failHistory(true));
    await wake(house);
    await expect(house.root().getByText('The night’s history could not be read.')).toBeVisible();
    await expect(lines(house).filter({hasText: 'Now'})).toBeVisible();
  });

  test('until noon the stack’s Morning brief card opens it again, and the second opening asks the recorder nothing new', async ({
    house,
  }) => {
    await wake(house);
    await expect(lines(house).filter({hasText: /Opened/})).toHaveCount(3);
    await house.page.keyboard.press('Escape');
    await expect(briefDialog(house)).toBeHidden();
    const card = house.root().locator('#hstk .sc');
    for (let i = 0; i < 6 && (await card.getAttribute('data-k')) !== 'brief'; i++) await house.clock.runFor(20_000);
    expect(await card.getAttribute('data-k')).toBe('brief');
    await expect(card).toContainText('Morning brief');
    // the card is a button: no line tells a person to tap it (HIG; #1025)
    await expect(card).not.toContainText(/tap for/i);
    await card.click();
    await expect(briefDialog(house)).toBeVisible();
    await expect(lines(house).filter({hasText: /Opened/})).toHaveCount(3);
    const reads = await house.page.evaluate(() => window.house.reads);
    expect(reads.filter(read => read.startsWith('history/history_during_period'))).toHaveLength(1);
  });

  test('it closes by itself thirty seconds after it opens', async ({house}) => {
    await wake(house);
    await expect(briefDialog(house)).toBeVisible();
    await house.clock.fastForward(29_000);
    await expect(briefDialog(house)).toBeVisible();
    await house.clock.fastForward(2_000);
    await expect(briefDialog(house)).toBeHidden();
  });

  test('a touch inside keeps it open past thirty seconds, and Escape closes it at once', async ({house}) => {
    await wake(house);
    await lines(house).first().click();
    await house.clock.fastForward(31_000);
    await expect(briefDialog(house)).toBeVisible();
    await house.page.keyboard.press('Escape');
    await expect(briefDialog(house)).toBeHidden();
  });

  test('it shows once a morning on this screen: the second wake goes straight to the dashboard', async ({house}) => {
    await wake(house);
    await house.page.keyboard.press('Escape');
    await expect(briefDialog(house)).toBeHidden();
    await wake(house);
    await house.clock.runFor(1_000);
    await expect(briefDialog(house)).toHaveCount(0);
  });
});

test.describe('in French', () => {
  test.use({houseOpts: {cfg: FULL_CFG, time: MORNING, lang: 'fr'}});
  test.beforeEach(tabletOnly);

  test('the lines are French, with the profile’s 24-hour times', async ({house}) => {
    await wake(house);
    await expect(briefDialog(house, 'Résumé du matin')).toBeVisible();
    await expect(lines(house).filter({hasText: 'En ce moment'})).toContainText('20,6° à l’intérieur · 4,2° dehors');
    await expect(lines(house).filter({hasText: 'Coucher du soleil'})).toContainText(/\d+ h \d\d/);
  });
});

test.describe('no brief', () => {
  test.describe('in the afternoon', () => {
    test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON}});
    test.beforeEach(tabletOnly);
    test('a wake at 14:15 opens nothing and fetches nothing', async ({house}) => {
      await wake(house);
      await house.clock.runFor(1_000);
      await expect(briefDialog(house)).toHaveCount(0);
      expect(house.chunkRequests.filter(u => BRIEF_CHUNK.test(u))).toEqual([]);
    });
  });

  test.describe('turned off', () => {
    test.use({houseOpts: {cfg: {...FULL_CFG, morning_brief: {enabled: false}}, time: MORNING}});
    test.beforeEach(tabletOnly);
    test('`morning_brief: {enabled: false}` keeps the plain wake', async ({house}) => {
      await wake(house);
      await house.clock.runFor(1_000);
      await expect(briefDialog(house)).toHaveCount(0);
    });
  });

  test.describe('in a bare house', () => {
    test.use({houseOpts: {house: 'bare', time: MORNING}});
    test.beforeEach(tabletOnly);
    test('a house with fewer than two of the brief’s subjects is not interrupted', async ({house}) => {
      await house.clock.fastForward(IDLE_AFTER_MS + 1_000);
      await expect(house.root().locator('#idle')).toBeVisible();
      await house
        .root()
        .locator('#idle')
        .click({position: {x: 10, y: 10}});
      await expect(house.root().locator('#idle')).toBeHidden();
      await house.clock.runFor(1_000);
      await expect(briefDialog(house)).toHaveCount(0);
    });
  });

  test.describe('on a phone', () => {
    test.use({houseOpts: {cfg: FULL_CFG, time: MORNING}});
    test.beforeEach(phoneOnly);
    test('a phone has no brief: Sleep now and a tap open nothing', async ({house}) => {
      await wake(house);
      await house.clock.runFor(1_000);
      await expect(briefDialog(house)).toHaveCount(0);
    });
  });
});
