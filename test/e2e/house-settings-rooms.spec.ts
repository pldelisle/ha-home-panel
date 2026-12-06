// House settings' Rooms section (spec 42, Install 11): the rooms the panel found, greyed, until an admin arranges them; a room moved is saved in its new place and Home's rooms follow at once;
// an icon set and set back; a thermostat added from those not listed; the link to Names; and read-only under the YAML source. The house is the made-up full house, its options seeded saved
// through `sysdata`, and what the panel saved is read from the harness's log of `frontend/set_system_data`, never from the element.
import AxeBuilder from '@axe-core/playwright';
import {test, expect, type House} from './fixtures';
import {FULL_CFG} from './houses';

const KEY = 'home_panel_config';
type Saved = {version: number; config: Record<string, unknown>};

/** the saved options' writes the panel sent, in order */
const writes = (house: House): Saved[] =>
  house.ws.filter(m => m.type === 'frontend/set_system_data' && m.key === KEY).map(m => m.value as Saved);

const saved = (config: Record<string, unknown>) => ({cfg: {}, sysdata: {[KEY]: {version: 1, config}}});

const settings = (house: House) => house.root().locator('hp-house-settings');
const editor = (house: House) => settings(house).locator('hp-rooms-editor');
const room = (house: House, climate: string) => editor(house).locator(`.room[data-room="${climate}"]`);
const save = (house: House) => settings(house).locator('#hs-save');

const phone = () => test.info().project.name.startsWith('phone');

/** the gear, House settings, then the Rooms section (a select on a phone) */
const openRooms = async (house: House) => {
  await house.root().locator('#gear').click();
  await house.root().locator('#setpop [data-house-settings]').click();
  await expect(settings(house).locator('hp-sheet .sheet')).toBeVisible();
  if (phone()) await settings(house).locator('select.secselect').selectOption('rooms');
  else await settings(house).locator('.sec[data-section="rooms"]').click();
  await expect(editor(house)).toBeVisible();
};

/** Home's rooms in the order it shows them: the cards on the tablet, the chips row on the phone */
const homeRooms = (house: House) =>
  phone()
    ? house
        .root()
        .locator('#hrooms .hroom')
        .evaluateAll(l => l.map(e => (e as HTMLElement).dataset.room))
    : house
        .root()
        .locator('#hhome hp-room-card')
        .evaluateAll(l => l.map(e => e.getAttribute('area-id')));

test.describe('a house whose options list no rooms', () => {
  test.use({houseOpts: {...saved(FULL_CFG)}});

  test('shows the rooms found, greyed; Arrange, a move and Save put Home’s rooms in that order at once', async ({
    house,
  }) => {
    await house.tab('home');
    // found by the panel, Home lists its rooms by name
    await expect.poll(() => homeRooms(house)).toEqual(['bedroom', 'garage', 'kitchen', 'living_room', 'office']);
    await openRooms(house);
    await expect(editor(house).locator('.found li')).toHaveText(['Bedroom', 'Garage', 'Living room', 'Office']);
    await expect(editor(house).locator('hp-reorder-list')).toHaveCount(0);

    await editor(house).getByRole('button', {name: 'Arrange these rooms'}).click();
    await expect(editor(house).locator('.found')).toHaveCount(0);
    await editor(house).getByRole('button', {name: 'Move Office up'}).click();
    await editor(house).getByRole('button', {name: 'Move Office up'}).click();
    await save(house).click();
    await expect
      .poll(() => writes(house).at(-1)?.config.rooms)
      .toEqual(['climate.bedroom', 'climate.office', 'climate.garage', 'climate.living_room']);
    // the thermostats written alone: nothing beyond them was set
    expect(writes(house).at(-1)?.config).toEqual({...FULL_CFG, rooms: expect.any(Array) as unknown});

    await house.page.keyboard.press('Escape');
    await expect(settings(house).locator('hp-sheet .sheet')).toBeHidden();
    // the kitchen has no thermostat, so no listed room: it follows the arranged ones
    await expect.poll(() => homeRooms(house)).toEqual(['bedroom', 'office', 'garage', 'living_room', 'kitchen']);
  });

  test('has no serious or critical axe finding, found and arranged', async ({house}) => {
    await openRooms(house);
    const scan = async () =>
      (await new AxeBuilder({page: house.page}).include('home-panel').analyze()).violations
        .filter(v => v.impact === 'serious' || v.impact === 'critical')
        .map(v => v.id);
    expect(await scan()).toEqual([]);
    await editor(house).getByRole('button', {name: 'Arrange these rooms'}).click();
    await expect(room(house, 'climate.office')).toBeVisible();
    expect(await scan()).toEqual([]);
  });
});

test.describe('a house whose options list its rooms', () => {
  test.use({
    houseOpts: {
      ...saved({
        ...FULL_CFG,
        rooms: ['climate.office', {climate: 'climate.living_room', image: '/local/living.webp'}],
      }),
    },
  });

  test('an icon chosen makes the room a block, and Guess from the name makes it the thermostat again', async ({
    house,
  }) => {
    await openRooms(house);
    const office = room(house, 'climate.office');
    await expect(office.getByRole('radio', {name: 'Guess from the name'})).toBeChecked();
    await office.getByRole('radio', {name: 'Desk'}).check();
    await expect(office.getByRole('radio', {name: 'Desk'})).toBeChecked();
    await save(house).click();
    await expect
      .poll(() => writes(house).at(-1)?.config.rooms)
      .toEqual([
        {climate: 'climate.office', icon: 'desk'},
        {climate: 'climate.living_room', image: '/local/living.webp'},
      ]);

    await office.getByRole('radio', {name: 'Guess from the name'}).check();
    await save(house).click();
    await expect
      .poll(() => writes(house).at(-1)?.config.rooms)
      .toEqual(['climate.office', {climate: 'climate.living_room', image: '/local/living.webp'}]);
  });

  test('a picture shows its preview, and its line says the area’s own picture is used without one', async ({house}) => {
    await openRooms(house);
    const living = room(house, 'climate.living_room');
    await expect(living.locator('img.preview')).toHaveAttribute('src', '/local/living.webp');
    await expect(room(house, 'climate.office').locator('img.preview')).toHaveCount(0);
    await expect(room(house, 'climate.office')).toContainText(
      "the picture of the room's area in Home Assistant is used",
    );
  });

  test('Add offers only the thermostats not listed, and Remove takes a room out', async ({house}) => {
    await openRooms(house);
    await editor(house).getByRole('button', {name: 'Add a room'}).click();
    const picker = editor(house).locator('hp-entity-picker.adder');
    await picker.getByRole('combobox').fill('');
    await picker.getByRole('combobox').press('ArrowDown');
    const offered = await picker.getByRole('option').evaluateAll(l => l.map(e => e.textContent ?? ''));
    expect(offered.some(o => o.includes('climate.bedroom'))).toBe(true);
    expect(offered.some(o => o.includes('climate.garage'))).toBe(true);
    expect(offered.some(o => o.includes('climate.office'))).toBe(false);
    expect(offered.some(o => o.includes('climate.living_room'))).toBe(false);
    await picker.getByRole('option').filter({hasText: 'climate.garage'}).click();
    await expect(room(house, 'climate.garage')).toBeVisible();
    await editor(house).getByRole('button', {name: 'Remove Office'}).click();
    await save(house).click();
    await expect
      .poll(() => writes(house).at(-1)?.config.rooms)
      .toEqual([{climate: 'climate.living_room', image: '/local/living.webp'}, 'climate.garage']);
  });

  test('a room’s link goes to the Names section', async ({house}) => {
    await openRooms(house);
    await room(house, 'climate.office').getByRole('button', {name: 'Names in each language'}).click();
    if (phone()) await expect(settings(house).locator('select.secselect')).toHaveValue('names');
    else await expect(settings(house).locator('.sec[data-section="names"]')).toHaveAttribute('aria-current', 'page');
  });
});

test.describe('a house with a YAML block that lists its rooms', () => {
  test.use({houseOpts: {cfg: {...FULL_CFG, rooms: ['climate.office']}}});

  test('shows the rooms read-only until they are imported', async ({house}) => {
    await openRooms(house);
    const office = room(house, 'climate.office');
    await expect(office.getByRole('radio', {name: 'Desk'})).toBeDisabled();
    await expect(editor(house).getByRole('button', {name: 'Add a room'})).toBeDisabled();
    await expect(editor(house).getByRole('button', {name: 'Remove Office'})).toBeDisabled();
  });
});
