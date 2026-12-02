// The Lights dashboard shows a large tile per room: the bulb switches the room and the rest of the
// tile opens it, and a lamp tile after it for each button of a room that has more than one. An area is one tile unless split_light_areas gives each of its light groups a tile.
// Test titles start with the check's number in docs/specs/01-playwright-test.md.
import {test, expect} from './fixtures';
import {FULL_CFG} from './houses';
import {itemKeys, tileNames, callsMessage} from './lights';

const SPLIT_CFG = {...FULL_CFG, split_light_areas: ['kitchen']};
const isPhone = () => test.info().project.name === 'phone';

test.describe('split kitchen', () => {
  test.use({houseOpts: {cfg: SPLIT_CFG}});

  test('22 one tile per kitchen group, and the Sink bulb switches only its own lights', async ({house}) => {
    test.skip(isPhone(), 'tablet layout');
    expect(await tileNames(house), 'one tile per kitchen group, kept together where the kitchen sorts').toEqual([
      'Island',
      'Sink',
      'Living room',
      'Office',
    ]);
    // a group of one button has no lamp tile of its own: the tile is the button
    await house.root().locator('#pane-lights .lcell button.lbulb[data-a="light.kitchen_sink"]').click();
    await expect
      .poll(
        () => house.calls.some(c => /^light\.turn_on .*kitchen_sink_1/.test(c) && !/island/.test(c)),
        callsMessage(house, 'the Sink tile switches only its own bulbs'),
      )
      .toBe(true);
  });

  test('23 the Lights tab opens on a phone with no page error', async ({house}) => {
    test.skip(!isPhone(), 'phone layout');
    await tileNames(house); // the fixture fails the test on a page error
  });
});

test.describe('whole areas', () => {
  test.use({houseOpts: {cfg: FULL_CFG}});

  test('24 without split_light_areas an area is one tile', async ({house}) => {
    test.skip(isPhone(), 'tablet layout');
    // the kitchen has two buttons, so each has its lamp tile after the room's
    expect(await tileNames(house)).toEqual(['Kitchen', 'Island', 'Sink', 'Living room', 'Office']);
    expect(await itemKeys(house)).toEqual([
      'light:kitchen',
      'lamp:light.kitchen_island',
      'lamp:light.kitchen_sink',
      'light:living_room',
      'light:office',
      'lights:al',
      'card:scenes',
    ]);
  });

  test('25 two tiles to a row on a phone', async ({house}) => {
    test.skip(!isPhone(), 'phone layout');
    await house.tab('lights');
    // the page grid draws its columns in its own shadow root: the columns it was given, and the ones it drew
    const grid = house.root().locator('#hdash-lights');
    await expect(grid).toHaveAttribute('columns', '2');
    const drawn = await grid.evaluate(
      e => getComputedStyle(e.shadowRoot!.querySelector('.grid')!).gridTemplateColumns.split(' ').length,
    );
    expect(drawn).toBe(2);
  });
});

test.describe('what it costs', () => {
  test.use({houseOpts: {cfg: FULL_CFG}});

  // A tripwire: a light's state object is changed in place, which no store notices (it compares references), so the pane shows it
  // only if it draws again. A thermostat change must not make it draw: the pane listens to the lights and their switches alone.
  test('a thermostat change draws nothing in the pane, its tiles or its cards', async ({house}) => {
    await house.tab('lights');
    await expect(house.root().locator('#pane-lights .lcell:visible').first()).toBeVisible();
    await house.page.evaluate(() => {
      (window as unknown as {hass: {states: Record<string, {state: string}>}}).hass.states['light.office_1'].state =
        'off';
    });
    await house.mutations.reset();
    await house.setState('climate.living_room', {attributes: {temperature: 23}});
    await house.page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
    expect(
      await house.mutations.count('hp-lights-pane, hp-light-tile, hp-al-card, hp-lights-all-off'),
      'mutations',
    ).toBe(0);
  });
});
