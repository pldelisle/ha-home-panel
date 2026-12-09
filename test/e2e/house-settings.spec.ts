// House settings as a person uses it (spec 42, rebuilt): an admin opens it from the gear and every control says what is in force; a change is saved as it is made (no Import step, no Save
// button, no question on the way to another section) and every screen follows without a restart; a house with a YAML block is edited the same way and its first change saves all of its options;
// the sensors are a page per subject; a phone goes from the list of sections to one and back; a change that brings a mistake waits, marked; someone else's save is taken, not written over;
// Advanced says where the options are kept and returns to the YAML block; a non-admin has no way in. The house is seeded through `cfg` (its YAML block) and `sysdata` (the saved options),
// and what the panel saved is read from the harness's log of `frontend/set_system_data`, never from the element.
import {test, expect, type House} from './fixtures';
import {FULL_CFG} from './houses';

const KEY = 'home_panel_config';
type Saved = {version: number; config: Record<string, unknown>} | null;

const writes = (house: House): Saved[] =>
  house.ws.filter(m => m.type === 'frontend/set_system_data' && m.key === KEY).map(m => m.value as Saved);
const lastConfig = (house: House) => writes(house).at(-1)?.config;
const saved = (config: Record<string, unknown>, cfg: object = {}) => ({cfg, sysdata: {[KEY]: {version: 1, config}}});

const settings = (house: House) => house.root().locator('hp-house-settings');
const sheet = (house: House) => settings(house).locator('hp-sheet .sheet');
const phone = () => test.info().project.name.startsWith('phone');

const openSettings = async (house: House) => {
  await house.root().locator('#gear').click();
  await house.root().locator('#setpop [data-house-settings]').click();
  await expect(sheet(house)).toBeVisible();
};
/** a section: a tap in the list, which a phone shows alone (Back first, from another section) */
const openSection = async (house: House, id: string) => {
  const back = settings(house).locator('#hs-back');
  while (phone() && (await back.count()) > 0) await back.click();
  await settings(house).locator(`.sec[data-section="${id}"]`).click();
};
const note = (house: House) => settings(house).locator('.hsnote');
const person = (house: House, name: string) =>
  settings(house).locator('hp-people-field').getByRole('checkbox', {name, exact: true});
/** the people Home shows as home or away: the chips of the Who's home card on a phone, the header's avatars on a tablet (whose Home has no such card) */
const whoChips = (house: House) => house.root().locator('#pane-home hp-who-card .status, .head hp-who-avatars .av');
const toggle = (house: House, name: string) => settings(house).getByRole('switch', {name, exact: true});

test.describe('a house with a YAML block', () => {
  test.use({houseOpts: {cfg: FULL_CFG}});

  test('is edited at once: no Import step, and the first change saves every option of the YAML block with it', async ({
    house,
  }) => {
    await openSettings(house);
    await expect(settings(house).locator('#hs-import')).toHaveCount(0);
    await expect(settings(house).locator('#hs-save')).toHaveCount(0);
    await openSection(house, 'house');
    await expect(toggle(house, 'Home sentence')).toBeEnabled();
    await toggle(house, 'Home sentence').click();
    await expect.poll(() => lastConfig(house)).toEqual({...FULL_CFG, home_sentence: false});
    await expect(settings(house).locator('.hsnote')).toHaveText('Saved.');
  });
});

test.describe('a house with saved options', () => {
  test.use({houseOpts: saved({})});

  test('a switch that is on while the config says nothing is drawn on, and one that is off is drawn off', async ({
    house,
  }) => {
    await openSettings(house);
    await openSection(house, 'house');
    await expect(toggle(house, 'Home sentence')).toBeChecked();
    await expect(toggle(house, 'Anomaly notes')).toBeChecked();
    await openSection(house, 'stack');
    await expect(toggle(house, 'Smart stack')).toBeChecked();
    await expect(toggle(house, 'Lights off at sunrise')).not.toBeChecked();
  });

  test('a choice says the option in force, and a box shows the default it holds', async ({house}) => {
    await openSettings(house);
    await openSection(house, 'house');
    await expect(settings(house).getByRole('combobox', {name: 'Wallpaper'})).toHaveValue('house');
    await expect(settings(house).getByRole('spinbutton', {name: 'Comfortable from'})).toHaveAttribute(
      'placeholder',
      '19',
    );
    await openSection(house, 'devices');
    await expect(settings(house).getByRole('spinbutton', {name: 'Low battery'})).toHaveAttribute('placeholder', '20');
  });

  test('a change is saved as it is made, and another section opens with no question', async ({house}) => {
    await openSettings(house);
    await openSection(house, 'devices');
    await settings(house).getByRole('spinbutton', {name: 'Low battery'}).fill('30');
    await openSection(house, 'house');
    await expect(settings(house).locator('hp-dialog[open]')).toHaveCount(0);
    await expect.poll(() => lastConfig(house)).toEqual({devices: {battery_low: 30}});
    await toggle(house, 'Anomaly notes').click();
    await expect.poll(() => lastConfig(house)).toEqual({devices: {battery_low: 30}, anomaly_notes: false});
  });

  test('a value that is wrong is marked, nothing is saved, and the fix is', async ({house}) => {
    await openSettings(house);
    await openSection(house, 'stack');
    const editor = settings(house).locator('hp-reminders-editor');
    // a reminder needs a time
    await editor.getByRole('button', {name: 'Add a reminder'}).click();
    await expect(settings(house).locator('.hsnote')).toHaveText('Not saved: fix what is marked');
    await house.page.waitForTimeout(1200);
    expect(writes(house)).toHaveLength(0);
    await editor.locator('.reminder[data-index="0"]').getByLabel('Time').fill('20:00');
    await expect.poll(() => lastConfig(house)).toEqual({idle_stack: {reminders: [{at: '20:00'}]}});
    await expect(settings(house).locator('.hsnote')).toHaveText('Saved.');
  });

  test('the sensors are a page per subject: the subjects first, one opened, and Back to them', async ({house}) => {
    await openSettings(house);
    await openSection(house, 'entities');
    const subject = settings(house).locator('.sub[data-group="weather"]');
    await expect(subject).toBeVisible();
    await expect(settings(house).locator('hp-entity-picker')).toHaveCount(0);
    await subject.click();
    await expect(settings(house).getByRole('heading', {name: 'Weather', exact: true})).toBeVisible();
    await expect(settings(house).locator('hp-entity-picker').first()).toBeVisible();
    await settings(house).locator('#hs-back').click();
    await expect(subject).toBeVisible();
  });
});

test.describe('on a phone', () => {
  test.use({houseOpts: saved({})});

  test('the sections are a list, one opens over it, and Back returns to the list', async ({house}) => {
    test.skip(!phone(), 'the tablet shows both columns');
    await openSettings(house);
    await expect(settings(house).locator('.sec[data-section="house"]')).toBeVisible();
    await expect(settings(house).locator('hp-config-form')).toHaveCount(0);
    await openSection(house, 'house');
    await expect(toggle(house, 'Home sentence')).toBeVisible();
    await expect(settings(house).locator('.sec[data-section="house"]')).toBeHidden();
    await settings(house).locator('#hs-back').click();
    await expect(settings(house).locator('.sec[data-section="house"]')).toBeVisible();
  });
});

test.describe('Advanced', () => {
  test.use({houseOpts: saved({home_sentence: false}, FULL_CFG)});

  test('says where the options are kept, and goes back to configuration.yaml after a question', async ({house}) => {
    await openSettings(house);
    await openSection(house, 'advanced');
    await expect(settings(house).locator('.source')).toContainText('saved in Home Assistant');
    await settings(house).locator('#hs-return').click();
    await settings(house)
      .locator('hp-dialog[open]')
      .getByRole('button', {name: 'Delete and return', exact: true})
      .click();
    await expect.poll(() => writes(house).at(-1)).toBeNull();
    await expect(settings(house).locator('.source')).toContainText('configuration.yaml');
  });
});

test.describe('People, in a house with a YAML block', () => {
  test.use({houseOpts: {cfg: FULL_CFG}});

  test('a person unchecked leaves Who’s home at once and after a reload', async ({house}) => {
    await house.tab('home');
    await expect(whoChips(house)).toHaveCount(2);
    await openSettings(house);
    await expect(house.root().locator('#setpop')).toBeHidden();
    await openSection(house, 'people');
    await expect(person(house, 'Sam')).toBeChecked();
    await person(house, 'Sam').uncheck();
    await expect.poll(() => writes(house).length).toBe(1);
    const written = writes(house)[0];
    expect(written).toEqual({version: 1, config: {...FULL_CFG, people: ['Alex']}});
    await expect(note(house)).toHaveText('Saved.');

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

  test('Close right after a change saves it', async ({house}) => {
    await openSettings(house);
    await openSection(house, 'people');
    await person(house, 'Sam').uncheck();
    await settings(house).locator('hp-sheet .close').click();
    await expect(sheet(house)).toBeHidden();
    await expect.poll(() => lastConfig(house)?.people).toEqual(['Alex']);
  });
});

test.describe('a house whose YAML block has a mistake', () => {
  test.use({houseOpts: {cfg: {...FULL_CFG, people: ['Alex', 3, 'Sam'], peeple: ['Robin']}}});

  test('the first change saves it pruned of what the config card reports', async ({house}) => {
    await openSettings(house);
    await openSection(house, 'house');
    await toggle(house, 'Anomaly notes').click();
    await expect.poll(() => lastConfig(house)).toEqual({...FULL_CFG, anomaly_notes: false});
  });
});

test.describe('People, in a house with saved options', () => {
  test.use({houseOpts: saved(FULL_CFG)});

  test('a person checked again and moved is saved in the order shown', async ({house}) => {
    await openSettings(house);
    await openSection(house, 'people');
    await person(house, 'Alex').uncheck();
    await person(house, 'Alex').check();
    // Alex is last now
    await expect.poll(() => lastConfig(house)?.people).toEqual(['Sam', 'Alex']);
    await settings(house).locator('hp-people-field').getByRole('button', {name: 'Move Alex up'}).click();
    await expect.poll(() => lastConfig(house)?.people).toEqual(['Alex', 'Sam']);
  });

  test('the list has every section and Advanced, and each draws its page', async ({house}) => {
    test.skip(phone(), 'the phone shows one column at a time');
    await openSettings(house);
    const sections = settings(house).locator('.sec');
    await expect(sections).toHaveCount(14);
    for (const id of await sections.evaluateAll(l => l.map(e => (e as HTMLElement).dataset.section!))) {
      await settings(house).locator(`.sec[data-section="${id}"]`).click();
      await expect(settings(house).locator(`.sec[data-section="${id}"]`)).toHaveAttribute('aria-current', 'page');
      await expect(settings(house).locator('.main .ptitle')).toBeVisible();
      await expect(settings(house).locator('.main').locator('hp-config-form .form, .subs, .adv').first()).toBeVisible();
    }
  });

  test('the last person checked cannot be unchecked', async ({house}) => {
    await openSettings(house);
    await openSection(house, 'people');
    await person(house, 'Sam').uncheck();
    await expect(person(house, 'Alex')).toBeDisabled();
  });

  test('the first person unchecked goes under the one still shown, who stays checked', async ({house}) => {
    await openSettings(house);
    await openSection(house, 'people');
    await person(house, 'Alex').uncheck();
    await expect(person(house, 'Sam')).toBeChecked();
    await expect(person(house, 'Alex')).not.toBeChecked();
  });

  test('someone else’s save is not written over: theirs is shown, and said', async ({house}) => {
    await openSettings(house);
    await openSection(house, 'people');
    // another admin saves meanwhile
    await house.page.evaluate(() => {
      const w = window as unknown as {SYSDATA: Record<string, unknown>};
      w.SYSDATA = {...w.SYSDATA, home_panel_config: {version: 1, config: {people: ['Alex']}}};
    });
    await person(house, 'Alex').uncheck();
    await expect(note(house)).toHaveText(
      'Someone else changed these options. You see theirs now: make your change again.',
    );
    expect(writes(house)).toEqual([]);
    await expect(person(house, 'Alex')).toBeChecked();
    await expect(person(house, 'Sam')).not.toBeChecked();
  });

  test('a write Home Assistant refuses says why and keeps the change', async ({house}) => {
    await openSettings(house);
    await openSection(house, 'people');
    await house.failNext('set_system_data');
    await person(house, 'Sam').uncheck();
    await expect(note(house)).toContainText("Couldn't save the options");
    await expect(person(house, 'Sam')).not.toBeChecked();
  });
});

test.describe('a house whose saved options have a mistake in People', () => {
  test.use({houseOpts: saved({...FULL_CFG, people: ['Alex', 3]})});

  test('shows it at the field in the config card’s words, and taking it away saves', async ({house}) => {
    await openSettings(house);
    await openSection(house, 'people');
    const field = settings(house).locator('hp-people-field');
    await expect(field.locator('.problem')).toHaveText('people[1]: expected text, got a number.');
    // the name no person has is kept as a row, and said so
    await expect(field.getByText('No person in Home Assistant has this name')).toBeVisible();
    // its row goes with the check: a name no person has is only kept while it is listed
    await field.getByRole('checkbox', {name: /^3 No person/}).click();
    await expect(field.locator('.problem')).toHaveCount(0);
    await expect.poll(() => lastConfig(house)?.people).toEqual(['Alex']);
  });
});

test.describe('a house with nothing set', () => {
  test.use({houseOpts: {cfg: {}}});

  test('says the panel is finding what it can, and a first change writes the key', async ({house}) => {
    await openSettings(house);
    await openSection(house, 'advanced');
    await expect(settings(house).locator('.source')).toHaveText(
      'Nothing is set yet: the panel is finding what it can by itself.',
    );
    await expect(settings(house).locator('#hs-return')).toHaveCount(0);
    await openSection(house, 'people');
    await person(house, 'Alex').uncheck();
    await expect.poll(() => writes(house)).toEqual([{version: 1, config: {people: ['Sam']}}]);
    await openSection(house, 'advanced');
    await expect(settings(house).locator('.source')).toHaveText('These options are saved in Home Assistant.');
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
