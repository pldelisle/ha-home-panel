// House settings' Scenes and modes, Lights and Devices sections (spec 42, Install 12): an admin adds a scene and Home's scenes row follows after Save; splits an area and maps one to its Adaptive Lighting
// switch; sees the light links read-only with where they are chosen; hides a device by a glob, with the count of what it matches, and the device leaves its room. The house has saved options, seeded through
// `sysdata`, and what the panel saved is read from the harness's log of `frontend/set_system_data`, never from the element.
import AxeBuilder from '@axe-core/playwright';
import {test, expect, clickTextBox, type House} from './fixtures';
import {FULL_CFG, LINK_CFG} from './houses';
import {openRoom} from './rooms-nav';

const KEY = 'home_panel_config';
type Saved = {version: number; config: Record<string, unknown>};

/** the saved options' writes the panel sent, in order */
const writes = (house: House): Saved[] =>
  house.ws.filter(m => m.type === 'frontend/set_system_data' && m.key === KEY).map(m => m.value as Saved);

const settings = (house: House) => house.root().locator('hp-house-settings');
const sheet = (house: House) => settings(house).locator('hp-sheet .sheet');
const save = (house: House) => settings(house).locator('#hs-save');
/** the scene tiles of Home's row, by their names */
const sceneNames = (house: House) =>
  house.root().locator('#hscenes hp-scene-tiles .scenetile b').filter({visible: true});

/** the way in: the gear, House settings, then the section, as the screen offers it (the list on a tablet, the select on a phone) */
const openSection = async (house: House, id: string) => {
  await house.root().locator('#gear').click();
  await house.root().locator('#setpop [data-house-settings]').click();
  await expect(sheet(house)).toBeVisible();
  const select = settings(house).locator('select.secselect');
  if (await select.isVisible()) await select.selectOption(id);
  else await settings(house).locator(`.sec[data-section="${id}"]`).click();
};

/** the saved options without a key, as a house that never set it */
const without = (config: Record<string, unknown>, key: string) =>
  Object.fromEntries(Object.entries(config).filter(([k]) => k !== key));

test.describe('Scenes and modes', () => {
  // no scene listed: Home shows the house's scenes in alphabetical order
  test.use({houseOpts: {cfg: {}, sysdata: {[KEY]: {version: 1, config: without(FULL_CFG, 'scenes')}}}});

  test('a scene added to the list is saved, and Home’s scenes row puts it first at once', async ({house}) => {
    await house.tab('home');
    await expect(sceneNames(house)).toHaveText(['Dinner', 'Movie night', 'Kids bedtime']);
    await openSection(house, 'scenes');
    const scenes = settings(house).locator('hp-field').filter({hasText: 'Scenes'}).first();
    await expect(scenes).toContainText('Left out, every scene is in alphabetical order.');
    await scenes.getByRole('button', {name: 'Add', exact: true}).click();
    await scenes.getByRole('combobox').fill('Movie');
    await scenes.getByRole('option', {name: /Movie night/}).click();
    await save(house).click();
    await expect.poll(() => writes(house).at(-1)?.config.scenes).toEqual(['scene.movie_night']);
    await house.page.keyboard.press('Escape');
    await expect(sheet(house)).toBeHidden();
    await expect(sceneNames(house)).toHaveText(['Movie night', 'Dinner', 'Kids bedtime']);
  });
});

test.describe('Lights', () => {
  test.use({houseOpts: {cfg: {}, sysdata: {[KEY]: {version: 1, config: LINK_CFG}}}});

  test('the areas with lights are a check list, an area maps to an Adaptive Lighting switch, and the light links are shown, not edited', async ({
    house,
  }) => {
    await openSection(house, 'lights');
    const split = settings(house).locator('hp-split-areas-field');
    await expect(split.getByRole('checkbox')).toHaveCount(3);
    await expect(split.getByRole('checkbox', {name: 'Kitchen'})).toBeChecked();
    await split.getByRole('checkbox', {name: 'Office'}).check();

    const al = settings(house).locator('hp-adaptive-lighting-field');
    await expect(al).toContainText('No area has a switch of its own');
    await al.getByRole('button', {name: 'Add an area'}).click();
    await al.getByRole('combobox', {name: 'Area'}).selectOption('office');
    const picker = al.locator('hp-entity-picker').getByRole('combobox');
    await clickTextBox(picker);
    // the picker lists the Adaptive Lighting switches alone, never their twins nor another switch
    const options = al.locator('hp-entity-picker').getByRole('option');
    await expect(options).toHaveCount(1);
    await options.first().click();

    const links = settings(house).locator('hp-light-links-field');
    await expect(links.locator('li')).toHaveCount(2);
    await expect(links).toContainText('Linked while Kitchen lights linked is on');
    await expect(links).toContainText('Always linked');
    await expect(links).toContainText("Linked rooms are chosen in a room's light sheet.");
    await expect(links.getByRole('button')).toHaveCount(0);

    await save(house).click();
    await expect.poll(() => writes(house).length).toBe(1);
    const {config} = writes(house)[0];
    expect(config.split_light_areas).toEqual(['kitchen', 'office']);
    expect(config.adaptive_lighting_areas).toEqual({office: 'switch.adaptive_lighting_office'});
    expect(config.light_links).toEqual(LINK_CFG.light_links);
  });
});

test.describe('Devices', () => {
  test.use({houseOpts: {cfg: {}, sysdata: {[KEY]: {version: 1, config: FULL_CFG}}}});

  test('a device hidden by a glob, with the count of what it matches, leaves its room after Save', async ({house}) => {
    const plug = house.root().locator('#pane-room #hroom > [data-key="device:switch.reading_lamp_plug"]');
    await openRoom(house, 'living_room');
    await expect(plug).toBeVisible();

    await openSection(house, 'devices');
    const hide = settings(house).locator('hp-device-list-field').first();
    await hide.getByRole('button', {name: 'Add', exact: true}).click();
    const glob = hide.getByRole('textbox', {name: 'Add a glob'});
    await glob.fill('switch.reading_*');
    // the plug and its child lock, a configuration entity the default rule already leaves out
    await expect(hide.locator('#globcount')).toHaveText('Matches 2 devices');
    await hide.getByRole('button', {name: 'Add the glob'}).click();
    await expect(hide.locator('.entry')).toHaveText(['switch.reading_*Matches 2 devices']);
    await save(house).click();
    await expect.poll(() => writes(house).at(-1)?.config.devices).toEqual({hide: ['switch.reading_*']});

    await house.page.keyboard.press('Escape');
    await expect(sheet(house)).toBeHidden();
    await openRoom(house, 'living_room');
    await expect(house.root().locator('#pane-room #hroom > [data-key^="device:"]').first()).toBeVisible();
    await expect(plug).toHaveCount(0);
  });

  test('Show picks among the devices, and the battery threshold and the pins are in the same section', async ({
    house,
  }) => {
    await openSection(house, 'devices');
    const show = settings(house).locator('hp-device-list-field').nth(1);
    await show.getByRole('button', {name: 'Add', exact: true}).click();
    // Show takes entity ids alone: no glob box
    await expect(show.getByRole('textbox', {name: 'Add a glob'})).toHaveCount(0);
    await show.getByRole('combobox').fill('child lock');
    await show.getByRole('option', {name: /Reading lamp child lock/}).click();
    await expect(settings(house).getByRole('spinbutton', {name: 'Low battery'})).toBeVisible();
    await expect(settings(house).locator('hp-config-form')).toContainText('Pinned sensors');
    await save(house).click();
    await expect
      .poll(() => writes(house).at(-1)?.config.devices)
      .toEqual({show: ['switch.reading_lamp_plug_child_lock']});
  });
});

test.describe('the three sections, opened', () => {
  test.use({houseOpts: {cfg: {}, sysdata: {[KEY]: {version: 1, config: LINK_CFG}}}});

  test('have no serious or critical accessibility finding, with the adders open', async ({house}) => {
    const blocking = async () =>
      (await new AxeBuilder({page: house.page}).include('home-panel').analyze()).violations
        .filter(v => v.impact === 'serious' || v.impact === 'critical')
        .map(v => `${v.id}: ${JSON.stringify(v.nodes.slice(0, 3).map(n => n.target))}`);
    await openSection(house, 'scenes');
    expect(await blocking()).toEqual([]);
    const select = settings(house).locator('select.secselect');
    const go = async (id: string) =>
      (await select.isVisible())
        ? select.selectOption(id)
        : settings(house).locator(`.sec[data-section="${id}"]`).click();
    await go('lights');
    await settings(house).locator('hp-adaptive-lighting-field').getByRole('button', {name: 'Add an area'}).click();
    expect(await blocking()).toEqual([]);
    // the added row is a change: Discard it to move on
    await go('devices');
    await settings(house).locator('hp-dialog[open]').getByRole('button', {name: 'Discard', exact: true}).click();
    await settings(house)
      .locator('hp-device-list-field')
      .first()
      .getByRole('button', {name: 'Add', exact: true})
      .click();
    await expect(settings(house).getByRole('textbox', {name: 'Add a glob'})).toBeVisible();
    expect(await blocking()).toEqual([]);
  });
});
