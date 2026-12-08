// A room as a dashboard (spec 44, Dashboards 13, #798): the room's bar over the grid of the room's tiles and cards, in the order the room has them, a tap on each opening its sheet (the history first where Home
// Assistant records one) and the quick actions staying on the tiles. Driven as a person drives it, on the test house's living room (the lights, the speaker and the television, the thermostat, a blind and two plugs,
// the scenes of the room, the temperature chart, the cameras) and its kitchen (the lights, a vacuum and a timer: only those, with no hole). The bar's picture is room-header.spec's; the tiles one by one are the specs of their kinds.
import AxeBuilder from '@axe-core/playwright';
import {test, expect, expectCall, fontsLoaded, isPhone, type House} from './fixtures';
import {AFTERNOON, FULL_CFG} from './houses';
import {openRoom} from './rooms-nav';

test.beforeEach(({house}) => fontsLoaded(house));
test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON, frozen: true}});

const pane = (house: House) => house.root().locator('#pane-room');
const item = (house: House, key: string) => pane(house).locator(`#hroom > [data-key="${key}"]`);
const keys = (house: House) =>
  pane(house)
    .locator('#hroom > [data-key]')
    .evaluateAll(els => els.map(e => e.getAttribute('data-key')));
const sizes = (house: House) =>
  pane(house)
    .locator('#hroom > [data-key]')
    .evaluateAll(els => els.map(e => e.getAttribute('data-size')));

// what the living room draws, in this order: the lights, the media, the thermostat and the chart, the blinds and other devices, the scenes, the sensors (none here), then the subjects with no tiles of their own
const LIVING_ROOM = [
  ['light:living_room', 'l'],
  ['speaker:media_player.living_room_speaker', 'l'],
  ['media:tv', 'w'],
  ['thermostat:living_room', 'w'],
  ['climate:room-chart:living_room', 'w'],
  ['device:cover.living_room_blind', 's'],
  ['device:switch.reading_lamp_plug', 's'],
  ['device:input_boolean.guest_mode', 's'],
  ['scenes.room:living_room', 'row'],
  ['card:part.cams', 'row'],
] as const;

test.describe('the living room', () => {
  test('is the room’s bar over its tiles and cards, in the room’s order', async ({house}) => {
    await openRoom(house, 'living_room');
    await expect(pane(house).locator('hp-header-bar').getByRole('heading', {level: 1})).toHaveText('Living room');
    await expect(pane(house).locator('hp-header-bar .chip')).toHaveText([/^20\.0°/]);
    expect(await keys(house)).toEqual(LIVING_ROOM.map(([key]) => key));
    expect(await sizes(house)).toEqual(LIVING_ROOM.map(([, size]) => size));
    // the shell's own header row is folded into the bar: a room has one heading
    await expect(house.root().locator('#pane-room h1')).toHaveCount(1);
    for (const [key] of LIVING_ROOM) await expect(item(house, key), key).toBeVisible();
  });

  test('keeps the Back button above the bar on a phone and none on a tablet', async ({house}) => {
    await openRoom(house, 'living_room');
    const back = pane(house).locator('.back');
    if (!isPhone(house)) return expect(back).toBeHidden();
    await expect(back).toBeVisible();
    const [above, bar] = await Promise.all([back.boundingBox(), pane(house).locator('hp-header-bar').boundingBox()]);
    expect(above!.y + above!.height).toBeLessThanOrEqual(bar!.y + 1);
  });

  test('a tap on the lights’ tile opens the room’s light sheet; the bulb is the quick action and opens none', async ({
    house,
  }) => {
    await openRoom(house, 'living_room');
    await item(house, 'light:living_room').locator('.lbulb').click();
    await expect.poll(() => house.calls.some(c => /^light\.turn_(on|off) /.test(c)), house.calls.join('; ')).toBe(true);
    await expect(house.root().locator('#sh-light')).toBeHidden();
    await item(house, 'light:living_room').locator('hp-device-tile .tap').click();
    await expect(house.root().locator('#sh-light')).toBeVisible();
    await expect(pane(house)).toBeVisible();
  });

  test('a tap on the speaker’s card opens its sheet with the history first, and the play button opens none', async ({
    house,
  }) => {
    await openRoom(house, 'living_room');
    const speaker = item(house, 'speaker:media_player.living_room_speaker');
    await speaker.getByRole('button', {name: 'Pause', exact: true}).click();
    await expectCall(house, /^media_player\.media_pause .*living_room_speaker/);
    await expect(house.root().getByRole('dialog')).toHaveCount(0);
    await speaker.locator('button.tap').click();
    await expect(house.root().getByRole('dialog', {name: 'Living room'})).toBeVisible();
    await expect(house.root().locator('#pane-media hp-sheet .inner').first().locator('hp-chart')).toHaveCount(1);
  });

  test('a tap on the television’s card opens its box', async ({house}) => {
    await openRoom(house, 'living_room');
    await item(house, 'media:tv').locator('button.tap').click();
    await expect(house.root().getByRole('dialog', {name: 'Samsung TV'})).toBeVisible();
  });

  test('a tap on the thermostat’s tile opens the room’s detail, the chart in it', async ({house}) => {
    await openRoom(house, 'living_room');
    await item(house, 'thermostat:living_room').locator('hp-device-tile button.tap').click();
    const sheet = house.root().locator('#pane-climate hp-climate-pane hp-sheet');
    await expect(sheet).toHaveAttribute('open', '');
    await expect(sheet.locator('hp-climate-detail h3')).toHaveText('Living room');
    await expect(sheet.locator('hp-chart .apexcharts-canvas').first()).toBeVisible();
  });

  test('a tap on the blind’s tile opens its sheet; sliding it is the quick action and opens none', async ({house}) => {
    await openRoom(house, 'living_room');
    const tile = item(house, 'device:cover.living_room_blind');
    await tile.locator('[role="slider"]').focus();
    await house.page.keyboard.press('End');
    await expectCall(house, /^cover\.set_cover_position \{"entity_id":"cover\.living_room_blind","position":100\}$/);
    await expect(house.root().locator('hp-cover-sheet').getByRole('dialog')).toHaveCount(0);
    await tile.locator('button.details').click();
    await expect(house.root().locator('hp-cover-sheet').getByRole('dialog')).toBeVisible();
  });

  test('a tap on the plug’s tile switches it, as a plug does anywhere', async ({house}) => {
    await openRoom(house, 'living_room');
    await item(house, 'device:switch.reading_lamp_plug').locator('button.tap').click();
    await expectCall(house, /^homeassistant\.turn_off \{"entity_id":"switch\.reading_lamp_plug"\}$/);
  });

  test('a tap on the scenes’ row runs the scene of the room', async ({house}) => {
    await openRoom(house, 'living_room');
    await item(house, 'scenes.room:living_room')
      .getByRole('button', {name: /^Dinner/})
      .click();
    await expectCall(house, /^scene\.turn_on \{"entity_id":"scene\.dinner"\}$/);
  });

  test('a tap on the temperature chart opens the room’s history, a chart first', async ({house}) => {
    await openRoom(house, 'living_room');
    const card = item(house, 'climate:room-chart:living_room');
    await expect(card.locator('hp-chart-card')).toContainText('Temperature');
    await card.locator('hp-chart-card button.tap').click();
    const sheet = house.root().locator('#pane-climate hp-climate-pane hp-sheet');
    await expect(sheet).toHaveAttribute('open', '');
    await expect(sheet.locator('h3').first()).toHaveText('Living room');
    await expect(sheet.locator('.inner').first().locator('hp-chart .apexcharts-canvas')).toBeVisible();
    await sheet.locator('.close').click();
    await expect(sheet).toHaveCount(0);
    await expect(pane(house)).toBeVisible();
  });

  test('axe finds nothing', async ({house}) => {
    await openRoom(house, 'living_room');
    await expect(item(house, 'climate:room-chart:living_room').locator('hp-chart-card')).toBeVisible();
    const found = await new AxeBuilder({page: house.page}).include('home-panel').analyze();
    expect(found.violations.map(v => v.id)).toEqual([]);
  });
});

test.describe('a room with only some of the parts', () => {
  test('the kitchen draws its lights, its devices and nothing else, with no hole between them', async ({house}) => {
    await openRoom(house, 'kitchen');
    const found = await keys(house);
    expect(found.slice(0, 1)).toEqual(['light:kitchen']);
    expect(found.filter(key => key.startsWith('device:'))).toEqual(
      expect.arrayContaining(['device:vacuum.kitchen_vacuum', 'device:timer.kitchen_timer']),
    );
    expect(found.some(key => key.startsWith('thermostat:') || key.startsWith('climate:room-chart:'))).toBe(false);
    expect(found.some(key => key.startsWith('scenes.room:'))).toBe(false);
    // the first row starts at the grid's left edge, and no tile is drawn empty
    const grid = (await pane(house).locator('#hroom').boundingBox())!;
    const first = (await item(house, found[0]!).boundingBox())!;
    expect(Math.abs(first.x - grid.x)).toBeLessThanOrEqual(1);
    for (const key of found) expect((await item(house, key).boundingBox())!.height, key).toBeGreaterThan(20);
  });
});

test.describe('in French', () => {
  test.use({houseOpts: {cfg: FULL_CFG, lang: 'fr', time: AFTERNOON, frozen: true}});

  test('the bar and the cards of the room say it in French', async ({house}) => {
    await openRoom(house, 'living_room');
    await expect(pane(house).locator('hp-header-bar').getByRole('heading', {level: 1})).toHaveText('Salon');
    await expect(pane(house).locator('hp-header-bar .chip .vh')).toHaveText([/^Température 20,0/]);
    await expect(item(house, 'climate:room-chart:living_room').locator('hp-chart-card')).toContainText('Température');
    await expect(item(house, 'scenes.room:living_room').getByRole('button', {name: /^Dinner/})).toHaveCount(1);
  });
});
