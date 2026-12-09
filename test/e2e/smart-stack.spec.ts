// Smart stack (2.5.0): at 11:30 pm the plugged-in car and the playing speaker take turns beside the idle clock, and (2.9.0)
// the same stack fills the Home card on a tablet. A tap opens what the card is about. Time is faked, so cards turn on command.
// Test titles start with the check's number in docs/specs/01-playwright-test.md.
import {test, expect, tabletOnly, phoneOnly, IDLE_AFTER_MS, type House} from './fixtures';
import {FULL_CFG} from './houses';
import {NIGHT, goIdle, sleepNow} from './idle';

const STACK_TURN_MS = 20_000;

const cardKey = (house: House, stack: '#hstk' | '#istk') => house.root().locator(`${stack} .sc`).getAttribute('data-k');

test.describe('tablet', () => {
  test.beforeEach(tabletOnly);
  test.use({houseOpts: {cfg: FULL_CFG, time: NIGHT}});

  test('16 the Home grid shows the stack one column wide under the weather card', async ({house}) => {
    const stack = house.root().locator('#hstk');
    await expect(stack).toBeVisible();
    // the Home sentence's four tiles (Status, Car, Doors, Lights; ADR 0076) lead, then the car and the speaker take their turns
    expect(['status', 'car', 'music']).toContain(await cardKey(house, '#hstk'));
    await expect(stack.locator('.sdots i')).toHaveCount(6);
    // the 2.x tablet Home: the stack is an `s`, one column of the grid wide, under the tall weather card, and at least 220 px high
    // (it stretches to the Security card beside it), however much its cards say
    const [stackBox, gridBox, weatherBox] = await Promise.all([
      stack.boundingBox(),
      house.root().locator('#hhome').boundingBox(),
      house.root().locator('#hhome .hwx').boundingBox(),
    ]);
    const unit = (gridBox!.width - 3 * 16) / 4;
    expect(stackBox!.width, 'the stack is one column wide').toBeCloseTo(unit, 0);
    expect(stackBox!.height, 'and at least 220 px high').toBeGreaterThanOrEqual(219);
    expect(Math.abs(stackBox!.x - weatherBox!.x), "in the weather card's column").toBeLessThanOrEqual(1);
    expect(stackBox!.y, 'under it').toBeGreaterThanOrEqual(weatherBox!.y + weatherBox!.height);
  });

  test('17 a tap on the Home card opens what it is about', async ({house}) => {
    for (let i = 0; i < 6 && !['car', 'music'].includes((await cardKey(house, '#hstk')) ?? ''); i++)
      await house.clock.runFor(STACK_TURN_MS);
    const k = await cardKey(house, '#hstk');
    await house.root().locator('#hstk .sc').click();
    await expect(house.root().locator(k === 'car' ? '#pane-car' : '#pane-media')).toBeVisible();
    await expect(
      house.root().locator('#pane-home'),
      'the Home pane gives way to the one the card leads to',
    ).toBeHidden();
  });

  test('a Now playing card is a button with a name, not a plain box', async ({house}) => {
    for (let i = 0; i < 6 && (await cardKey(house, '#hstk')) !== 'music'; i++) await house.clock.runFor(STACK_TURN_MS);
    expect(await cardKey(house, '#hstk')).toBe('music');
    const card = house
      .root()
      .locator('#hstk')
      .getByRole('button', {name: /^Now playing/});
    await expect(card).toHaveAccessibleName('Now playing: Test tone, Living room. Opens Media');
    await card.focus();
    await house.page.keyboard.press('Enter');
    await expect(house.root().locator('#pane-media')).toBeVisible();
  });

  test('18 the car and the speaker take turns beside the idle clock', async ({house}) => {
    await goIdle(house);
    const seen: Array<[string | null, number]> = [];
    for (let i = 0; i < 2; i++) {
      seen.push([await cardKey(house, '#istk'), await house.root().locator('#istk .sdots i').count()]);
      await house.clock.runFor(STACK_TURN_MS);
    }
    expect(seen.map(s => s[0]).sort(), `the car and the speaker take turns (got ${JSON.stringify(seen)})`).toEqual([
      'car',
      'music',
    ]);
    expect(
      seen.map(s => s[1]),
      'two dots for two cards',
    ).toEqual([2, 2]);
    await expect(house.root().locator('#iwrap .iclk2 .wxi'), 'the clock keeps its weather icon').toBeVisible();
  });

  test('19 a tap on the car card wakes the panel and leads to the car', async ({house}) => {
    await goIdle(house);
    for (let i = 0; i < 2 && (await cardKey(house, '#istk')) !== 'car'; i++) await house.clock.runFor(STACK_TURN_MS);
    expect(await cardKey(house, '#istk')).toBe('car');
    await house.root().locator('#istk .sc').click();
    await expect(house.root().locator('#idle')).toBeHidden();
    // the Car is a dashboard now (spec 44): the card asks for its sheet, which opens over the screen as a room's does, with the car's history first
    await expect(house.root().locator('#pane-car hp-sheet.detail .sheet')).toBeVisible();
    await expect(house.root().locator('#pane-car hp-car-trend')).toBeVisible();
  });

  // the stack's air card reads the providers' rating (the legacy `roomAir` is gone): PM2.5 above 35 µg/m³ is poor
  test('22 a room whose air turns poor joins the stack with its worst pollutant and what to do', async ({house}) => {
    const stack = house.root().locator('#hstk');
    await expect(stack.locator('.sdots i')).toHaveCount(6);
    await house.setState('sensor.office_purifier_pm2_5', {state: '40'});
    await expect(stack.locator('.sdots i')).toHaveCount(7);
    for (let i = 0; i < 7 && (await cardKey(house, '#hstk')) !== 'air'; i++) await house.clock.runFor(STACK_TURN_MS);
    expect(await cardKey(house, '#hstk')).toBe('air');
    for (const text of ['Office air', '40 µg/m³', 'PM2.5 is high', 'The purifier can run faster'])
      await expect(stack.locator('.sc')).toContainText(text);
  });
});

test.describe('phone', () => {
  test.beforeEach(phoneOnly);
  test.use({houseOpts: {cfg: FULL_CFG, time: NIGHT}});

  test('20 a phone keeps its Home card without the stack; on the idle clock the card sits under the clock', async ({
    house,
  }) => {
    await expect(house.root().locator('#pane-home')).toBeVisible(); // the Home card is drawn before we look for a stack in it
    await expect(house.root().locator('#hstk')).toHaveCount(0);
    await sleepNow(house);
    const [card, clock] = await Promise.all([
      house.root().locator('#istk .sc').boundingBox(),
      house.root().locator('#iclk').boundingBox(),
    ]);
    const view = house.page.viewportSize(); // synchronous: not part of the Promise.all
    expect(card!.y, 'under the clock').toBeGreaterThanOrEqual(clock!.y + clock!.height - 1);
    expect(card!.x, 'inside the screen on the left').toBeGreaterThanOrEqual(0);
    expect(card!.x + card!.width, 'inside the screen on the right').toBeLessThanOrEqual(view!.width);
  });
});

test.describe('idle_stack disabled', () => {
  test.beforeEach(tabletOnly);
  test.use({houseOpts: {cfg: {...FULL_CFG, idle_stack: {enabled: false}}, time: NIGHT}});

  test('21 the clock stays alone and the Home card has no stack', async ({house}) => {
    await house.clock.fastForward(IDLE_AFTER_MS + 1_000);
    await expect(house.root().locator('#idle')).toBeVisible();
    await expect(house.root().locator('#iwrap .sc')).toHaveCount(0);
    await expect(house.root().locator('#hstk'), 'the Home-card slot exists and is hidden').toHaveAttribute(
      'hidden',
      '',
    );
  });
});
