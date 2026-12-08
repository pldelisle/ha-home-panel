// House settings (spec 42, Install 9): an admin opens it from the gear, imports the YAML options in one tap, changes who is shown under Who's home, sees a mistake at its field, saves,
// and every screen follows without a restart; a non-admin has no way in; a save after someone else's is refused. The house is seeded through `cfg` (its YAML block) and `sysdata`
// (the saved options), and what the panel saved is read from the harness's log of `frontend/set_system_data`, never from the element.
import {test, expect, type House} from './fixtures';
import {FULL_CFG} from './houses';

const KEY = 'home_panel_config';
type Saved = {version: number; config: Record<string, unknown>};

/** the saved options' writes the panel sent, in order */
const writes = (house: House): Saved[] =>
  house.ws.filter(m => m.type === 'frontend/set_system_data' && m.key === KEY).map(m => m.value as Saved);

const sheet = (house: House) => house.root().locator('hp-house-settings hp-sheet .sheet');
const banner = (house: House) => house.root().locator('hp-house-settings .banner');
const person = (house: House, name: string) =>
  house.root().locator('hp-house-settings hp-people-field').getByRole('checkbox', {name, exact: true});
const save = (house: House) => house.root().locator('hp-house-settings #hs-save');
const cancel = (house: House) => house.root().locator('hp-house-settings #hs-cancel');
const note = (house: House) => house.root().locator('hp-house-settings .hsnote');
/** the people Home shows as home or away: the chips of the Who's home card on a phone, the header's avatars on a tablet (whose Home has no such card) */
const whoChips = (house: House) => house.root().locator('#pane-home hp-who-card .status, .head hp-who-avatars .av');

/** the way in: the gear, then House settings */
const openHouseSettings = async (house: House) => {
  await house.root().locator('#gear').click();
  await house.root().locator('#setpop [data-house-settings]').click();
  await expect(sheet(house)).toBeVisible();
  await expect(house.root().locator('#setpop')).toBeHidden();
};

/** the open dialog's named button */
const dialogButton = (house: House, name: string) =>
  house.root().locator('hp-house-settings hp-dialog[open]').getByRole('button', {name, exact: true});

test.describe('a house with a YAML block', () => {
  test.use({houseOpts: {cfg: FULL_CFG}});

  test('is read-only, imports in one tap, and a person unchecked leaves Who’s home at once and after a reload', async ({
    house,
  }) => {
    await house.tab('home');
    await expect(whoChips(house)).toHaveCount(2);
    await openHouseSettings(house);
    await expect(banner(house)).toContainText('These options come from configuration.yaml');
    // the YAML source: every field read-only, and no Save
    await expect(person(house, 'Sam')).toBeDisabled();
    await expect(save(house)).toHaveCount(0);

    await house.root().locator('hp-house-settings #hs-import').click();
    await dialogButton(house, 'Import').click();
    await expect.poll(() => writes(house).length).toBe(1);
    const imported = writes(house)[0];
    expect(imported.version).toBe(1);
    expect(imported.config).toEqual(FULL_CFG);
    await expect(banner(house)).toContainText('These options are saved in Home Assistant');
    await expect(house.root().locator('hp-house-settings .imported')).toContainText('panel_custom');

    // People: a check box each, Sam unchecked; Save writes the whole config with the change
    await expect(person(house, 'Sam')).toBeChecked();
    await expect(save(house)).toBeDisabled();
    await person(house, 'Sam').uncheck();
    await expect(save(house)).toBeEnabled();
    await save(house).click();
    await expect.poll(() => writes(house).length).toBe(2);
    const written = writes(house)[1];
    expect(written).toEqual({version: 1, config: {...FULL_CFG, people: ['Alex']}});
    await expect(note(house)).toHaveText('Saved.');
    await expect(save(house)).toBeDisabled();

    // the screen follows at once: the sheet stays open over it, and Who's home has one person when it closes
    await house.page.keyboard.press('Escape');
    await expect(sheet(house)).toBeHidden();
    await expect(whoChips(house)).toHaveCount(1);

    // and a reload reads the saved options
    await house.page.addInitScript(value => {
      (window as unknown as {SYSDATA: Record<string, unknown>}).SYSDATA = {
        ...((window as unknown as {SYSDATA: Record<string, unknown> | null}).SYSDATA ?? {}),
        home_panel_config: value,
      };
    }, written);
    await house.page.reload();
    await house.tab('home');
    await expect(whoChips(house)).toHaveCount(1);
  });

  test('Import asks first, and Cancel writes nothing', async ({house}) => {
    await openHouseSettings(house);
    await house.root().locator('hp-house-settings #hs-import').click();
    await dialogButton(house, 'Cancel').click();
    await expect(banner(house)).toContainText('These options come from configuration.yaml');
    expect(writes(house)).toEqual([]);
  });
});

test.describe('a house whose YAML block has a mistake', () => {
  test.use({houseOpts: {cfg: {...FULL_CFG, people: ['Alex', 3, 'Sam'], peeple: ['Robin']}}});

  test('imports it pruned of what the config card reports', async ({house}) => {
    await openHouseSettings(house);
    await house.root().locator('hp-house-settings #hs-import').click();
    await dialogButton(house, 'Import').click();
    await expect.poll(() => writes(house).length).toBe(1);
    expect(writes(house)[0].config).toEqual(FULL_CFG);
  });
});

test.describe('a house with saved options', () => {
  test.use({houseOpts: {cfg: {}, sysdata: {[KEY]: {version: 1, config: FULL_CFG}}}});

  test('says so, and the panel_custom line is not drawn', async ({house}) => {
    await openHouseSettings(house);
    await expect(banner(house)).toHaveText('These options are saved in Home Assistant');
    await expect(house.root().locator('hp-house-settings .imported')).toHaveCount(0);
  });

  test('a person checked again and moved is saved in the order shown', async ({house}) => {
    await openHouseSettings(house);
    await person(house, 'Alex').uncheck();
    await person(house, 'Alex').check();
    // Alex is last now; Move Alex up puts the name first again
    await house.root().locator('hp-house-settings hp-people-field').getByRole('button', {name: 'Move Alex up'}).click();
    await expect(save(house)).toBeDisabled();
    await house
      .root()
      .locator('hp-house-settings hp-people-field')
      .getByRole('button', {name: 'Move Alex down'})
      .click();
    await save(house).click();
    await expect.poll(() => writes(house).at(-1)?.config.people).toEqual(['Sam', 'Alex']);
  });

  test('lists every section, and draws each through the form', async ({house}) => {
    test.skip(test.info().project.name.startsWith('phone'), 'the phone chooses a section with a select');
    await openHouseSettings(house);
    const sections = house.root().locator('hp-house-settings .sec');
    await expect(sections).toHaveCount(13);
    for (const id of await sections.evaluateAll(l => l.map(e => (e as HTMLElement).dataset.section!))) {
      await house.root().locator(`hp-house-settings .sec[data-section="${id}"]`).click();
      await expect(house.root().locator(`hp-house-settings .sec[data-section="${id}"]`)).toHaveAttribute(
        'aria-current',
        'page',
      );
      await expect(house.root().locator('hp-house-settings hp-config-form .form')).toBeVisible();
    }
  });

  test('the last person checked cannot be unchecked', async ({house}) => {
    await openHouseSettings(house);
    await person(house, 'Sam').uncheck();
    await expect(person(house, 'Alex')).toBeDisabled();
  });

  test('Cancel puts the section back as saved', async ({house}) => {
    await openHouseSettings(house);
    await person(house, 'Sam').uncheck();
    await cancel(house).click();
    await expect(person(house, 'Sam')).toBeChecked();
    await expect(save(house)).toBeDisabled();
    await expect(cancel(house)).toBeDisabled();
  });

  test('another section or the close with a change asks first: Keep editing keeps it, Discard drops it', async ({
    house,
  }) => {
    test.skip(test.info().project.name.startsWith('phone'), 'the phone chooses a section with a select');
    await openHouseSettings(house);
    await person(house, 'Sam').uncheck();
    await house.root().locator('hp-house-settings .sec[data-section="house"]').click();
    await dialogButton(house, 'Keep editing').click();
    await expect(person(house, 'Sam')).not.toBeChecked();
    await expect(house.root().locator('hp-house-settings .sec[data-section="people"]')).toHaveAttribute(
      'aria-current',
      'page',
    );
    // Escape asks too, once the dialog has gone
    await expect(house.root().locator('hp-house-settings hp-dialog dialog[open]')).toHaveCount(0);
    await house.page.keyboard.press('Escape');
    await expect(house.root().locator('hp-house-settings hp-dialog[open] dialog')).toBeVisible();
    await dialogButton(house, 'Keep editing').click();
    await expect(house.root().locator('hp-house-settings hp-dialog dialog[open]')).toHaveCount(0);
    await expect(sheet(house)).toBeVisible();
    // and so does the Close button: Discard closes, with nothing written
    await house.root().locator('hp-house-settings hp-sheet .close').click();
    await dialogButton(house, 'Discard').click();
    await expect(sheet(house)).toBeHidden();
    expect(writes(house)).toEqual([]);
    await house.tab('home');
    await expect(whoChips(house)).toHaveCount(2);
  });

  test('on a phone the sections are a select, and another one with a change asks first', async ({house}) => {
    test.skip(!test.info().project.name.startsWith('phone'), 'the phone chooses a section with a select');
    await openHouseSettings(house);
    const select = house.root().locator('hp-house-settings select.secselect');
    await expect(select).toBeVisible();
    await person(house, 'Sam').uncheck();
    await select.selectOption('house');
    await dialogButton(house, 'Discard').click();
    await expect(select).toHaveValue('house');
    await expect(house.root().locator('hp-house-settings hp-people-field')).toHaveCount(0);
  });

  test('a save after someone else’s is refused, and nothing is written', async ({house}) => {
    await openHouseSettings(house);
    await person(house, 'Sam').uncheck();
    // another admin saves meanwhile
    await house.page.evaluate(() => {
      const w = window as unknown as {SYSDATA: Record<string, unknown>};
      w.SYSDATA = {...w.SYSDATA, home_panel_config: {version: 1, config: {people: ['Robin']}}};
    });
    await save(house).click();
    await expect(note(house)).toHaveText('Someone else saved these options. Reload to see them.');
    expect(writes(house)).toEqual([]);
  });

  test('a write Home Assistant refuses says why and keeps the change', async ({house}) => {
    await openHouseSettings(house);
    await person(house, 'Sam').uncheck();
    await house.failNext('set_system_data');
    await save(house).click();
    await expect(note(house)).toContainText("Couldn't save the options");
    await expect(person(house, 'Sam')).not.toBeChecked();
    await expect(save(house)).toBeEnabled();
  });
});

test.describe('a house whose saved options have a mistake in People', () => {
  test.use({houseOpts: {cfg: {}, sysdata: {[KEY]: {version: 1, config: {...FULL_CFG, people: ['Alex', 3]}}}}});

  test('shows it at the field in the config card’s words, and Save waits until it is gone', async ({house}) => {
    await openHouseSettings(house);
    const field = house.root().locator('hp-house-settings hp-people-field');
    await expect(field.locator('.problem')).toHaveText('people[1]: expected text, got a number.');
    // the name no person has is kept as a row, and said so
    await expect(field.getByText('No person in Home Assistant has this name')).toBeVisible();
    await expect(save(house)).toBeDisabled();
    await field.getByRole('checkbox', {name: /^3 No person/}).uncheck();
    await expect(field.locator('.problem')).toHaveCount(0);
    await expect(save(house)).toBeEnabled();
    await save(house).click();
    await expect.poll(() => writes(house).at(-1)?.config.people).toEqual(['Alex']);
  });
});

test.describe('a house with nothing set', () => {
  test.use({houseOpts: {cfg: {}}});

  test('says the panel is finding what it can, and a first save writes the key', async ({house}) => {
    await openHouseSettings(house);
    await expect(banner(house)).toHaveText('Nothing is set yet: the panel is finding what it can by itself.');
    await person(house, 'Alex').uncheck();
    await save(house).click();
    await expect.poll(() => writes(house)).toEqual([{version: 1, config: {people: ['Sam']}}]);
    await expect(banner(house)).toHaveText('These options are saved in Home Assistant');
  });
});

test.describe('a person who is not an admin', () => {
  test.use({houseOpts: {cfg: FULL_CFG, admin: false}});

  test('has no House settings, and cannot open it by asking for its sheet', async ({house}) => {
    await house.root().locator('#gear').click();
    await expect(house.root().locator('#setpop')).toBeVisible();
    await expect(house.root().locator('#setpop [data-house-settings]')).toHaveCount(0);
    await house.page.keyboard.press('Escape');
    // a stored or stray request for the sheet is refused, and its code is never fetched
    await house
      .root()
      .locator('#app')
      .evaluate(app =>
        app.firstElementChild?.dispatchEvent(
          new CustomEvent('sheet-request', {bubbles: true, composed: true, detail: {id: 'shell.houseSettings'}}),
        ),
      );
    await expect(house.root().locator('hp-house-settings')).toHaveCount(0);
    expect(house.chunksWith('hp-house-settings')).toEqual([]);
  });
});
