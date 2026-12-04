// StandBy (spec 46, ADR 0060): while the house's Night mode entity is on, the idle clock is one deep red on black. What a person sees: the overlay is black,
// the time is white under a red multiply layer (so it shows red), the stack card stays, the wallpaper is covered, and a tap wakes the panel in its usual
// colours. With Night mode off, or no `night_mode` in the config, the idle clock is as it always was. Runs on both projects; a phone is put to sleep.
import type {Locator} from '@playwright/test';
import {test, expect, isPhone, IDLE_AFTER_MS, type House} from './fixtures';
import {FULL_CFG} from './houses';
import {NIGHT, goIdle} from './idle';

const NIGHT_MODE = 'input_boolean.night_mode';

test.use({houseOpts: {cfg: FULL_CFG, time: NIGHT}});

const idle = (house: House) => house.root().locator('#idle');
const style = (el: Locator, prop: string, pseudo?: string) =>
  el.evaluate((e, [p, ps]) => getComputedStyle(e, ps ?? null).getPropertyValue(p), [prop, pseudo] as const);
/** the red layer paints: it has content, it is visible and opaque */
const layerShows = async (house: House) => {
  const el = idle(house);
  return (
    (await style(el, 'content', '::after')) !== 'none' &&
    (await style(el, 'visibility', '::after')) === 'visible' &&
    (await style(el, 'opacity', '::after')) === '1'
  );
};

async function standby(house: House) {
  await house.setState(NIGHT_MODE, {state: 'on'});
  await goIdle(house);
}

test('the idle clock in Night mode is white on black under a red multiply layer, and the stack card stays', async ({
  house,
}) => {
  await standby(house);
  await expect(house.root().locator('#app')).toHaveClass(/\bstandby\b/);
  await expect(idle(house)).toHaveCSS('background-color', 'rgb(0, 0, 0)');
  expect(await style(idle(house), 'mix-blend-mode', '::after')).toBe('multiply');
  expect(await style(idle(house), 'pointer-events', '::after')).toBe('none');
  await expect.poll(() => layerShows(house)).toBe(true);
  await expect(house.root().locator('hp-clock .iclock')).toHaveCSS('color', 'rgb(255, 255, 255)');
  await expect(house.root().locator('#istk .sc')).toBeVisible();
  // the overlay stays hidden from assistive technology
  await expect(idle(house)).toHaveAttribute('aria-hidden', 'true');
});

test('a tap wakes the panel in its usual colours', async ({house}) => {
  await standby(house);
  await idle(house).click({position: {x: 10, y: 10}}); // a corner: the centre could land on the stack card
  await expect(idle(house)).toBeHidden();
  await expect(house.root().locator('#app')).not.toHaveClass(/\bidle\b/);
  if (!isPhone(house)) await expect(house.root().locator('#rail')).toHaveCSS('opacity', '1');
});

test('Night mode ending while the clock shows gives the clock back its usual look', async ({house}) => {
  await standby(house);
  await house.setState(NIGHT_MODE, {state: 'off'});
  await expect(house.root().locator('#app')).not.toHaveClass(/\bstandby\b/);
  await expect(idle(house)).not.toHaveCSS('background-color', 'rgb(0, 0, 0)');
  await expect.poll(() => layerShows(house)).toBe(false);
});

test('dimmed, the panel stays under its veil in Night mode: StandBy is the clock only', async ({house}) => {
  test.skip(isPhone(house), 'a phone is put to sleep as the clock');
  await house.page.evaluate(() => localStorage.setItem('home-panel-asleep', 'dim'));
  await house.setState(NIGHT_MODE, {state: 'on'});
  await house.clock.fastForward(IDLE_AFTER_MS + 1_000);
  await expect(house.root().locator('#idle.dim')).toBeVisible();
  await expect(house.root().locator('#app')).toHaveClass(/\bstandby\b/);
  await expect(idle(house)).toHaveCSS('background-color', 'rgba(0, 0, 0, 0.7)');
  expect(await layerShows(house)).toBe(false);
});

test.describe('a house that names no Night mode', () => {
  test.use({houseOpts: {cfg: {...FULL_CFG, entities: {}}, time: NIGHT}});
  test('the idle clock is as always, whatever an entity of that name says', async ({house}) => {
    await standby(house);
    await expect(house.root().locator('#app')).not.toHaveClass(/\bstandby\b/);
    await expect(idle(house)).not.toHaveCSS('background-color', 'rgb(0, 0, 0)');
    expect(await layerShows(house)).toBe(false);
  });
});
