// Home's sentence (spec 33): at the head of the Who's home card on a phone (2026-12-05), in English and French; it follows the house when a door opens
// (a new hass), is not on another tab nor on the bare house, takes no tab stop and is no live region, and the line above it no longer counts what needs
// attention. On a tablet under glass the sentence is cut into the smart stack's leading tiles (ADR 0076): Status, Car, Doors and Lights, each taking its turn.
// `home_sentence: false` gives the line its count back and draws no sentence and no tiles.
import AxeBuilder from '@axe-core/playwright';
import {test, expect, fontsLoaded, phoneOnly, tabletOnly, type House} from './fixtures';
import {AFTERNOON, FULL_CFG} from './houses';
import {openFrontDoor, stopCharging} from './live';

const sentence = (house: House) => house.root().locator('#hwho hp-home-sentence');
const line = (house: House) => house.root().locator('#hello > div');
const STACK_TURN_MS = 20_000;
const card = (house: House) => house.root().locator('#hstk .sc');
/** The stack's card's words on one line: "Status All good.", "Car 64 % Charging". */
const words = async (house: House) => (await card(house).innerText()).replace(/\s+/g, ' ').trim();
/** Every card the Home stack shows over `turns` turns, in the order they came. */
async function turnsOf(house: House, turns: number): Promise<string[]> {
  await expect(card(house)).toBeVisible();
  const seen: string[] = [];
  for (let i = 0; i < turns; i++) {
    seen.push(await words(house));
    await house.clock.runFor(STACK_TURN_MS);
  }
  return seen;
}
/** Turns the Home stack until its card's words start with `title`; fails after `turns`. */
async function turnTo(house: House, title: string, turns = 8): Promise<void> {
  for (let i = 0; i < turns && !(await words(house)).startsWith(title); i++) await house.clock.runFor(STACK_TURN_MS);
  expect(await words(house)).toMatch(new RegExp(`^${title}`));
}

test.describe('a tablet: the sentence as the stack’s tiles', () => {
  test.beforeEach(tabletOnly);
  test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON}});

  test('Status, Car, Doors and Lights take their turns with the speaker; no sentence over the stack nor in the greeting', async ({
    house,
  }) => {
    await house.tab('home');
    const seen = await turnsOf(house, 5);
    expect(new Set(seen)).toEqual(
      new Set([
        'Status All good.',
        'Car 64 % Charging',
        'Doors All closed',
        'Lights 4 on',
        'Now playing Living room Test tone Nobody',
      ]),
    );
    await expect(house.root().locator('#hstk .sdots i')).toHaveCount(5);
    await expect(house.root().locator('hp-home-sentence:visible')).toHaveCount(0);
  });

  test('follows the house: a problem turns the Status tile amber, and the Doors tile counts an open door', async ({
    house,
  }) => {
    await house.tab('home');
    // the car unlocked is a warning of the Status checks; a door open two minutes is neither a check's item (ten) nor the stack's red card (five)
    await house.setState('lock.fordpass_test_doorlock', {state: 'unlocked'});
    await house.setStateSince('binary_sensor.front_door', {state: 'on'}, 2 * 60_000);
    await turnTo(house, 'Status');
    await expect(card(house)).toHaveClass(/amber/);
    expect(await words(house)).toBe('Status Car unlocked.');
    await turnTo(house, 'Doors');
    expect(await words(house)).toBe('Doors 1 open');
    await expect(line(house)).not.toContainText('needs attention');
  });

  test('a tap on the Status tile opens the Status checks', async ({house}) => {
    await house.tab('home');
    await turnTo(house, 'Status');
    await card(house).click();
    await expect(house.root().locator('#attpop')).toBeVisible();
  });

  test('passes axe on Home', async ({house}) => {
    await house.tab('home');
    await fontsLoaded(house);
    await turnTo(house, 'Status');
    const {violations} = await new AxeBuilder({page: house.page}).include('home-panel').analyze();
    expect(violations.filter(v => v.impact === 'serious' || v.impact === 'critical').map(v => v.id)).toEqual([]);
  });
});

test.describe('a tablet, in French', () => {
  test.beforeEach(tabletOnly);
  test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON, lang: 'fr'}});

  test('the tiles say it in French, with French plurals', async ({house}) => {
    await house.tab('home');
    const seen = await turnsOf(house, 5);
    for (const tile of [
      'État Tout va bien.',
      'Voiture 64 % En recharge',
      'Portes Toutes fermées',
      'Lumières 4 allumées',
    ])
      expect(seen).toContain(tile);
  });
});

test.describe('a tablet, home_sentence: false', () => {
  test.beforeEach(tabletOnly);
  test.use({houseOpts: {cfg: {...FULL_CFG, home_sentence: false}, time: AFTERNOON}});

  test('the stack has no tiles: the speaker alone', async ({house}) => {
    await house.tab('home');
    await expect(card(house)).toBeVisible();
    await expect(house.root().locator('#hstk .sc[data-k="status"]')).toHaveCount(0);
    await expect(house.root().locator('#hstk .sdots')).toHaveCount(0);
  });
});

test.describe('the full house, in English', () => {
  test.beforeEach(phoneOnly);
  test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON}});

  test('reads how the house is, under the greeting on Home', async ({house}) => {
    await house.tab('home');
    await expect(sentence(house)).toBeVisible();
    await expect(sentence(house)).toHaveText('All good. Car charging, at 64%, doors closed, 4 lights on.');
    // at the head of the Who's home card; the greeting draws none
    const [sentenceBox, belowBox] = await Promise.all([
      sentence(house).boundingBox(),
      house.root().locator('#hwho hp-who-card .status').first().boundingBox(),
    ]);
    expect(sentenceBox!.y + sentenceBox!.height).toBeLessThanOrEqual(belowBox!.y);
    await expect(house.root().locator('#hello hp-home-sentence')).toHaveCount(0);
  });

  test('follows the house: a door left open leads, and the line does not count it', async ({house}) => {
    await house.tab('home');
    await stopCharging(house);
    await openFrontDoor(house);
    await expect(sentence(house)).toHaveText(/^Front door open\. Car at 64%, 4 lights on\.$/);
    await expect(line(house)).not.toContainText('needs attention');
  });

  test('is text: no tab stop, no live region, no role', async ({house}) => {
    await house.tab('home');
    await expect(sentence(house)).toBeVisible();
    const p = sentence(house).locator('p');
    await expect(p).not.toHaveAttribute('tabindex');
    await expect(p).not.toHaveAttribute('aria-live');
    await expect(sentence(house)).not.toHaveAttribute('role');
    await expect(sentence(house)).not.toHaveAttribute('aria-live');
    const focusables = await sentence(house).evaluate(
      el => el.shadowRoot!.querySelectorAll('a, button, [tabindex], input, select, textarea').length,
    );
    expect(focusables).toBe(0);
  });

  test('is not on another tab', async ({house}) => {
    await house.tab('home');
    await expect(sentence(house)).toBeVisible();
    await house.tab('lights');
    await expect(sentence(house)).toBeHidden();
  });

  test('passes axe on Home', async ({house}) => {
    await house.tab('home');
    await fontsLoaded(house);
    await expect(sentence(house)).toBeVisible();
    const {violations} = await new AxeBuilder({page: house.page}).include('home-panel').analyze();
    expect(violations.filter(v => v.impact === 'serious' || v.impact === 'critical').map(v => v.id)).toEqual([]);
  });
});

test.describe('the full house, in French', () => {
  test.beforeEach(phoneOnly);
  test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON, lang: 'fr'}});

  test('says it in French, with French plurals and list', async ({house}) => {
    await house.tab('home');
    await expect(sentence(house)).toHaveText(
      'Tout va bien. La voiture en recharge, à 64 %, portes fermées et 4 lumières allumées.',
    );
  });
});

test.describe('home_sentence: false', () => {
  test.use({houseOpts: {cfg: {...FULL_CFG, home_sentence: false}, time: AFTERNOON}});

  test('draws no sentence, and the line counts what needs attention again', async ({house}) => {
    await house.tab('home');
    await expect(house.root().locator('#hello h1')).toBeVisible();
    await expect(sentence(house)).toHaveCount(0);
    await stopCharging(house);
    await openFrontDoor(house);
    await expect(line(house)).toContainText('1 item needs attention');
  });
});

test.describe('the bare house', () => {
  test.use({houseOpts: {house: 'bare'}});

  test('has no sentence nor tiles: one light and nothing wrong say nothing worth a line', async ({house}) => {
    await house.tab('home');
    await expect(house.root().locator('#hello h1')).toBeVisible();
    await expect(house.root().locator('hp-home-sentence:visible')).toHaveCount(0);
    await expect(house.root().locator('#hstk .sc[data-k="status"]')).toHaveCount(0);
  });
});
