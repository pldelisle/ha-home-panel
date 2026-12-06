// The type of a light (the gear in a room's sheet): an admin chooses Suspended, Recessed, Lamp or Wall lamp, it is saved for every screen under `light_types`,
// and the room's tile draws it. Mirrors the picture of a heating tile in climate.spec.ts. Test titles are plain sentences.
import {test, expect, type House} from './fixtures';
import {FULL_CFG} from './houses';

test.use({houseOpts: {cfg: FULL_CFG, time: '2026-11-07T12:00:00-05:00'}});
test.skip(() => test.info().project.name.startsWith('phone'), 'tablet layout');

const sheet = (house: House) => house.root().locator('#sh-light');
const gear = (house: House) => sheet(house).getByRole('button', {name: 'Settings'});
const menu = (house: House) => sheet(house).getByRole('menu', {name: 'Type'});
const options = (house: House) => menu(house).getByRole('menuitemradio');
const tileHost = (house: House, key: string) =>
  house.root().locator(`#pane-lights .lcell[data-lsheet="${key}"] hp-device-tile`);
const open = async (house: House, key: string) => {
  await house.tab('lights');
  await house.root().locator(`#pane-lights .lcell[data-lsheet="${key}"] .tap:visible`).click();
  await expect(sheet(house)).toBeVisible();
};

test.describe('as an admin', () => {
  test('a room with no choice keeps its drawing: a ceiling light for several bulbs, a lamp for one', async ({
    house,
  }) => {
    await house.tab('lights');
    await expect(tileHost(house, 'kitchen')).toHaveAttribute('object', 'ceilingLight');
    await expect(tileHost(house, 'office')).toHaveAttribute('object', 'lamp');
  });

  test('the sheet has a gear beside Done, and its menu offers the four types with the drawn one checked', async ({
    house,
  }) => {
    await open(house, 'office');
    await expect(gear(house)).toBeVisible();
    await expect(gear(house)).toHaveAttribute('aria-haspopup', 'menu');
    await expect(menu(house)).toBeHidden();
    await gear(house).click();
    await expect(menu(house)).toBeVisible();
    await expect(options(house)).toHaveText(['Suspended', 'Recessed', 'Lamp', 'Wall lamp']);
    await expect(options(house).nth(2)).toHaveAttribute('aria-checked', 'true');
    await expect(options(house).nth(2)).toBeFocused();
  });

  test('a choice is saved for every screen, redraws the tile, closes the menu and gives the focus back', async ({
    house,
  }) => {
    await open(house, 'office');
    await gear(house).click();
    await options(house).nth(1).click();
    await expect
      .poll(() => house.ws.at(-1))
      .toEqual({type: 'frontend/set_system_data', key: 'home_panel', value: {light_types: {office: 'recessed'}}});
    await expect(menu(house)).toBeHidden();
    await expect(gear(house)).toBeFocused();
    await expect(house.root().locator('#toast')).toHaveText('Type saved');
    await expect(tileHost(house, 'office')).toHaveAttribute('object', 'recessed');
    await expect(tileHost(house, 'kitchen')).toHaveAttribute('object', 'ceilingLight');
  });

  test('the wall lamp is a choice too, and a save keeps what another screen chose meanwhile', async ({house}) => {
    await open(house, 'office');
    await gear(house).click();
    await house.page.evaluate(() => {
      window.SYSDATA = {home_panel: {light_types: {kitchen: 'lamp'}, future: 1}};
    });
    await options(house).nth(3).click();
    await expect
      .poll(() => house.ws.at(-1))
      .toEqual({
        type: 'frontend/set_system_data',
        key: 'home_panel',
        value: {light_types: {kitchen: 'lamp', office: 'wall'}, future: 1},
      });
    await expect(tileHost(house, 'office')).toHaveAttribute('object', 'wallLamp');
  });
});

test.describe('with a choice saved, as someone who is not an admin', () => {
  test.use({
    houseOpts: {
      cfg: FULL_CFG,
      admin: false,
      time: '2026-11-07T12:00:00-05:00',
      sysdata: {home_panel: {light_types: {office: 'wall', kitchen: 'nonsense'}}},
    },
  });

  test('the tile draws the saved type, a bad one is the default, and the sheet has no gear', async ({house}) => {
    await house.tab('lights');
    await expect(tileHost(house, 'office')).toHaveAttribute('object', 'wallLamp');
    await expect(tileHost(house, 'kitchen')).toHaveAttribute('object', 'ceilingLight');
    await open(house, 'office');
    await expect(gear(house)).toHaveCount(0);
  });
});
