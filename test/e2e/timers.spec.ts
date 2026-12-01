// The timers (spec 31, B10): the kitchen's timer in its room, counting down in the browser from `finishes_at` with Reduce Motion on (the projects ask for it),
// a tap that pauses and starts, the sheet's Start, Pause, Cancel and Finish, and a timer that returns to Idle when the entity says so. The test house's timer
// is running with six of its ten minutes left. The page's clock stands still after `pauseAt`, so only `runFor` moves it: the count is read, the clock runs, and
// the count is read again. Read back: the screen and the calls Home Assistant got.
import {test, expect, expectCall, type House} from './fixtures';
import {AFTERNOON, FULL_CFG} from './houses';
import {openRoom} from './rooms-nav';

test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON}});

const TIMER = 'timer.kitchen_timer';
const room = (house: House) => house.root().locator('#pane-room');
const tile = (house: House) => room(house).locator(`hp-timer-tiles hp-device-tile[data-entity="${TIMER}"]`);
const face = (house: House) => tile(house).locator('.state .now');
const sheet = (house: House) => house.root().locator('hp-timer-sheet');
const action = (house: House, name: string) => sheet(house).locator(`[data-action="${name}"]`);
const sent = (house: House) => house.calls.filter(c => c.startsWith('timer.'));

/** The seconds a clock face says: `5:42` is 342. */
const seconds = (text: string): number => {
  const parts = text.trim().split(':').map(Number);
  return parts.reduce((total, part) => total * 60 + part, 0);
};
const left = async (house: House): Promise<number> => seconds((await face(house).textContent()) ?? '');

/** Opens the kitchen with the page's clock standing still, and returns once the tile has drawn. */
const openKitchen = async (house: House) => {
  await openRoom(house, 'kitchen');
  await house.clock.pauseAt((await house.page.evaluate(() => Date.now())) + 1000);
  await expect(face(house)).toHaveText(/^\d+:\d{2}$/);
};

test('the kitchen’s timer says the time left, and counts down by the second with Reduce Motion on', async ({house}) => {
  expect(await house.page.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches)).toBe(true);
  await openKitchen(house);
  await expect(room(house).locator('hp-timer-tiles h3')).toHaveText('Timers');
  await expect(tile(house).locator('.name')).toHaveText('Kitchen timer');
  const start = await left(house);
  expect(start).toBeGreaterThan(5 * 60 + 50);
  expect(start).toBeLessThanOrEqual(6 * 60);
  await house.clock.runFor(1000);
  await expect.poll(() => left(house)).toBe(start - 1);
  await house.clock.runFor(5000);
  await expect.poll(() => left(house)).toBe(start - 6);
  // the count is the browser's: nothing was sent
  expect(sent(house)).toEqual([]);
});

test('the count ends at 0:00 and waits there; the entity going idle puts the tile back to Idle', async ({house}) => {
  await openKitchen(house);
  await house.clock.runFor(6 * 60_000 + 5000);
  await expect(face(house)).toHaveText('0:00');
  await house.clock.runFor(10_000);
  await expect(face(house)).toHaveText('0:00');
  await house.setState(TIMER, {state: 'idle', attributes: {finishes_at: null, remaining: null}});
  await expect(face(house)).toHaveText('Idle');
});

test('a tap pauses a running timer and starts a paused one; the tile follows at once', async ({house}) => {
  await openKitchen(house);
  await tile(house).locator('button.tap').click();
  await expectCall(house, /^timer\.pause \{"entity_id":"timer\.kitchen_timer"\}$/);
  await expect(tile(house).locator('.kind')).toHaveText('Timer · Paused');
  // Home Assistant reports the pause with what is left, and the tile says it and stands still
  await house.setState(TIMER, {state: 'paused', attributes: {remaining: '0:04:12', finishes_at: null}});
  await expect(face(house)).toHaveText('4:12');
  await house.clock.runFor(5000);
  await expect(face(house)).toHaveText('4:12');
  await tile(house).locator('button.tap').click();
  await expectCall(house, /^timer\.start \{"entity_id":"timer\.kitchen_timer"\}$/);
  await expect(tile(house).locator('.kind')).toHaveText('Timer');
});

test('the sheet has Start, Pause, Cancel and Finish, each enabled only when it would do something', async ({house}) => {
  await openKitchen(house);
  await tile(house).locator('button.details').click();
  await expect(sheet(house).locator('[data-action]')).toHaveText(['Start', 'Pause', 'Cancel', 'Finish']);
  await expect(action(house, 'start')).toBeDisabled();
  for (const name of ['pause', 'cancel', 'finish']) await expect(action(house, name)).toBeEnabled();
  // the sheet counts too
  const start = seconds((await sheet(house).locator('[data-timer-left]').textContent()) ?? '');
  await house.clock.runFor(3000);
  await expect
    .poll(async () => seconds((await sheet(house).locator('[data-timer-left]').textContent()) ?? ''))
    .toBe(start - 3);
  expect(sent(house)).toEqual([]);

  await action(house, 'pause').click();
  await expectCall(house, /^timer\.pause \{"entity_id":"timer\.kitchen_timer"\}$/);
  await expect(action(house, 'start')).toBeEnabled();
  await expect(action(house, 'pause')).toBeDisabled();
  // a paused timer has nothing to finish
  await expect(action(house, 'finish')).toBeDisabled();
  await action(house, 'start').click();
  await expectCall(house, /^timer\.start \{"entity_id":"timer\.kitchen_timer"\}$/);
  await action(house, 'finish').click();
  await expectCall(house, /^timer\.finish \{"entity_id":"timer\.kitchen_timer"\}$/);
  // finished at once: Idle, and nothing left to cancel or finish
  await expect(sheet(house).locator('div[slot="sub"]:not(.subline)')).toHaveText('Idle');
  await expect(action(house, 'cancel')).toBeDisabled();
  await expect(action(house, 'finish')).toBeDisabled();
  await expect(tile(house).locator('.state .now')).toHaveText('Idle');
  await action(house, 'start').click();
  await action(house, 'cancel').click();
  await expectCall(house, /^timer\.cancel \{"entity_id":"timer\.kitchen_timer"\}$/);
});

test('Escape closes the sheet and the room stays', async ({house}) => {
  await openKitchen(house);
  await tile(house).locator('button.details').click();
  await expect(sheet(house).locator('hp-sheet')).toBeVisible();
  await house.page.keyboard.press('Escape');
  await expect(sheet(house)).toHaveCount(0);
  await expect(room(house)).toBeVisible();
});

test.describe('in French', () => {
  test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON, lang: 'fr'}});

  test('the tile and the sheet speak French', async ({house}) => {
    await openKitchen(house);
    await expect(room(house).locator('hp-timer-tiles h3')).toHaveText('Minuteurs');
    await expect(tile(house).locator('.kind')).toHaveText('Minuteur');
    await tile(house).locator('button.details').click();
    await expect(sheet(house).locator('[data-action]')).toHaveText(['Démarrer', 'Pause', 'Annuler', 'Terminer']);
  });
});
