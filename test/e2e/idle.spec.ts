// The idle clock: it shows after five minutes without a touch (the clock is faked, so time passes on command), carries the
// outdoor condition's icon beside the time (2.2.0), and a tap wakes the panel. Phones never go idle on their own.
// Test titles start with the check's number in docs/specs/01-playwright-test.md.
import {test, expect, tabletOnly, IDLE_AFTER_MS} from './fixtures';
import {AFTERNOON, FULL_CFG} from './houses';

const CLOCK_TICK_MS = 20_000;
// how far the idle screen (src/shell/drift.ts) nudges the clock block from where it sits: at most 20 px sideways and 15 px up or down
const MAX_DRIFT_X = 20,
  MAX_DRIFT_Y = 15;

test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON}});
test.beforeEach(tabletOnly);

test('8 after five minutes the idle clock shows with the weather icon', async ({house}) => {
  await house.clock.fastForward(IDLE_AFTER_MS + 1_000);
  await expect(house.root().locator('#idle')).toBeVisible();
  await expect(house.root().locator('#iwrap .iclk2 .wxi')).toHaveAttribute('aria-label', 'Mainly sunny');
});

test('9 a tap on the idle clock wakes the panel', async ({house}) => {
  await house.clock.fastForward(IDLE_AFTER_MS + 1_000);
  await expect(house.root().locator('#idle')).toBeVisible();
  await house
    .root()
    .locator('#idle')
    .click({position: {x: 10, y: 10}}); // a corner: the centre could land on a stack card
  await expect(house.root().locator('#idle')).toBeHidden();
  await expect(house.root().locator('#rail')).toHaveCSS('opacity', '1'); // not stuck in idle mode, which fades everything
  await house.tab('lights'); // the click fails if an overlay still covers the rail
});

// The screenshots pin Math.random so the block does not move; this is the one check of the drift they hide (burn-in protection).
test('40 the idle clock drifts a little on every tick, never further than 20 px sideways and 15 px up or down', async ({
  house,
}) => {
  await house.clock.fastForward(IDLE_AFTER_MS + 1_000);
  await expect(house.root().locator('#idle')).toBeVisible();
  const offsets: Array<[number, number]> = [];
  for (let tick = 0; tick < 10; tick++) {
    const transform = await house
      .root()
      .locator('#iwrap')
      .evaluate(e => (e as HTMLElement).style.transform);
    const m = /^translate\((-?\d+)px,\s*(-?\d+)px\)$/.exec(transform);
    expect(m, `#iwrap carries a translate (got "${transform}")`).not.toBeNull();
    offsets.push([Number(m![1]), Number(m![2])]);
    await house.clock.runFor(CLOCK_TICK_MS);
  }
  for (const [x, y] of offsets) {
    expect(Math.abs(x), `sideways drift in ${JSON.stringify(offsets)}`).toBeLessThanOrEqual(MAX_DRIFT_X);
    expect(Math.abs(y), `up/down drift in ${JSON.stringify(offsets)}`).toBeLessThanOrEqual(MAX_DRIFT_Y);
  }
  // a repeat by chance is about 1 in 1,300 per tick, so 7 moves in 9 ticks leaves room for bad luck and still fails a block that sits still
  const moves = offsets.filter((o, i) => i > 0 && o.join(',') !== offsets[i - 1].join(',')).length;
  expect(moves, `the block moves on most ticks (got ${JSON.stringify(offsets)})`).toBeGreaterThanOrEqual(7);
});

// The controller's timers and listeners belong to the connection: a panel taken off the page counts nothing, and one put back starts its five minutes over.
test('a panel taken off the page and put back starts its five minutes over', async ({house}) => {
  await house.clock.fastForward(4 * 60_000);
  await house.page.evaluate(() => {
    const el = document.querySelector('home-panel')!;
    (window as unknown as {parked: Element}).parked = el;
    el.remove();
  });
  await house.clock.fastForward(3 * 60_000); // more than the five minutes in all; nothing happens while it is away
  await house.page.evaluate(() => document.body.appendChild((window as unknown as {parked: Element}).parked));
  await house.clock.fastForward(4 * 60_000);
  await expect(house.root().locator('#idle')).toBeHidden();
  await house.clock.fastForward(60_000 + 1_000);
  await expect(house.root().locator('#idle')).toBeVisible();
  await expect(house.root().locator('#iwrap .iclk2 .wxi')).toHaveAttribute('aria-label', 'Mainly sunny');
});

// StandBy's read (spec 46): the frame carries `standby` while the house's Night mode entity is on, and only then; unavailable is not night.
test('the frame says standby while the Night mode entity is on, and not when it is off or unavailable', async ({
  house,
}) => {
  const app = house.root().locator('#app');
  await expect(app).not.toHaveClass(/\bstandby\b/);
  await house.setState('input_boolean.night_mode', {state: 'on'});
  await expect(app).toHaveClass(/\bstandby\b/);
  await house.setState('input_boolean.night_mode', {state: 'off'});
  await expect(app).not.toHaveClass(/\bstandby\b/);
  await house.setState('input_boolean.night_mode', {state: 'on'});
  await expect(app).toHaveClass(/\bstandby\b/);
  await house.setState('input_boolean.night_mode', {state: 'unavailable'});
  await expect(app).not.toHaveClass(/\bstandby\b/);
});

test.describe('a house that names no Night mode', () => {
  test.use({houseOpts: {cfg: {...FULL_CFG, entities: {}}, time: AFTERNOON}});
  test('never says standby, whatever an entity of that name says', async ({house}) => {
    await expect(house.root().locator('#app')).toBeVisible();
    await house.setState('input_boolean.night_mode', {state: 'on'});
    await house.clock.fastForward(IDLE_AFTER_MS + 1_000);
    await expect(house.root().locator('#idle')).toBeVisible();
    await expect(house.root().locator('#app')).not.toHaveClass(/\bstandby\b/);
  });
});
