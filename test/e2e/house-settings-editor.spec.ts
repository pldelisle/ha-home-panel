// House settings complete (spec 42, Install 13): the smart stack's reminders added, timed, moved and removed; Names, a table per language; the climate station's three states; the banner's menu
// under the saved source (Copy as YAML to the clipboard or, with none, a box to select; Return to YAML, which asks and then empties the key); the config card's lines as links to their fields
// under the saved source and as they were under the YAML one; and a second pass over every section on the full house, in English and in French, for a raw key, an empty label or a Save that
// is on with nothing changed. The house is the made-up full house; what the panel saved is read from the harness's log of `frontend/set_system_data`, never from the element.
import AxeBuilder from '@axe-core/playwright';
import {test, expect, type House} from './fixtures';
import {FULL_CFG} from './houses';

const KEY = 'home_panel_config';
type Saved = {version: number; config: Record<string, unknown>} | null;

/** the saved options' writes the panel sent, in order (null: the key emptied) */
const writes = (house: House): Saved[] =>
  house.ws.filter(m => m.type === 'frontend/set_system_data' && m.key === KEY).map(m => m.value as Saved);
const lastConfig = (house: House) => writes(house).at(-1)?.config;

const saved = (config: Record<string, unknown>, cfg: object = {}) => ({cfg, sysdata: {[KEY]: {version: 1, config}}});

const settings = (house: House) => house.root().locator('hp-house-settings');
const sheet = (house: House) => settings(house).locator('hp-sheet .sheet');
const save = (house: House) => settings(house).locator('#hs-save');
const note = (house: House) => settings(house).locator('.hsnote');
const banner = (house: House) => settings(house).locator('.banner');
const phone = () => test.info().project.name.startsWith('phone');

const openSettings = async (house: House) => {
  await house.root().locator('#gear').click();
  await house.root().locator('#setpop [data-house-settings]').click();
  await expect(sheet(house)).toBeVisible();
};

/** a section: a tap in the list on a tablet, the select on a phone */
const openSection = async (house: House, id: string) => {
  if (phone()) await settings(house).locator('select.secselect').selectOption(id);
  else await settings(house).locator(`.sec[data-section="${id}"]`).click();
};

/** the chain of elements the focus is in, from the document down through each shadow root, each with its `data-path` or `data-key` */
const focusChain = (house: House) =>
  house.page.evaluate(() => {
    const chain: string[] = [];
    for (let at: Element | null = document.activeElement; at; at = at.shadowRoot?.activeElement ?? null) {
      const el = at as HTMLElement;
      chain.push(
        el.localName + (el.dataset.path ? `[${el.dataset.path}]` : '') + (el.dataset.key ? `{${el.dataset.key}}` : ''),
      );
    }
    return chain;
  });

test.describe('the smart stack, its options saved', () => {
  test.use({houseOpts: saved(FULL_CFG)});

  test('a reminder added, timed and named is saved with its time as HH:MM; a second is moved first, and one removed', async ({
    house,
  }) => {
    await openSettings(house);
    await openSection(house, 'stack');
    const editor = settings(house).locator('hp-reminders-editor');
    await expect(editor.getByText('No reminder yet.')).toBeVisible();
    await editor.getByRole('button', {name: 'Add a reminder'}).click();
    // a reminder needs a time: the problem shows at once, and Save waits
    await expect(save(house)).toBeDisabled();
    const first = editor.locator('.reminder[data-index="0"]');
    await first.getByLabel('Time').fill('20:00');
    await first.getByRole('textbox', {name: 'Title'}).fill('Bedtime');
    await first.getByRole('spinbutton', {name: 'Minutes before'}).fill('15');
    await expect(save(house)).toBeEnabled();
    await save(house).click();
    await expect
      .poll(() => lastConfig(house)?.idle_stack)
      .toEqual({reminders: [{at: '20:00', title: 'Bedtime', lead: 15}]});

    await editor.getByRole('button', {name: 'Add a reminder'}).click();
    await editor.locator('.reminder[data-index="1"]').getByLabel('Time').fill('07:30');
    await editor.getByRole('button', {name: 'Move 07:30 up'}).click();
    await save(house).click();
    await expect
      .poll(() => lastConfig(house)?.idle_stack)
      .toEqual({reminders: [{at: '07:30'}, {at: '20:00', title: 'Bedtime', lead: 15}]});
    await editor.getByRole('button', {name: 'Remove Bedtime'}).click();
    await save(house).click();
    await expect.poll(() => lastConfig(house)?.idle_stack).toEqual({reminders: [{at: '07:30'}]});
  });
});

test.describe('Names, its options saved', () => {
  test.use({houseOpts: saved(FULL_CFG)});

  test('a thing renamed in English, then in French, then its English row removed, each saved', async ({house}) => {
    await openSettings(house);
    await openSection(house, 'names');
    const editor = settings(house).locator('hp-names-editor');
    const english = editor.locator('.table[data-language="en"]');
    const french = editor.locator('.table[data-language="fr"]');
    await expect(english.getByRole('heading', {name: 'English'})).toBeVisible();
    await expect(french.getByRole('heading', {name: 'French'})).toBeVisible();

    await english.getByRole('button', {name: 'Add a name in English'}).click();
    const adder = english.getByRole('combobox', {name: 'Area, device or entity to rename'});
    await adder.fill('light.kitchen_island');
    await english.locator('hp-entity-picker.adder').getByRole('option').first().click();
    // the row starts from the name Home Assistant gives it
    const row = english.locator('.row[data-key="light.kitchen_island"]');
    const name = row.getByRole('textbox', {name: 'Name in English'});
    await expect(name).toHaveValue('Kitchen Island');
    await expect(row.getByText('In Home Assistant: Kitchen Island')).toBeVisible();
    await name.fill('Island');
    await save(house).click();
    await expect.poll(() => lastConfig(house)?.names).toEqual({'light.kitchen_island': {en: 'Island'}});

    await french.getByRole('button', {name: 'Add a name in French'}).click();
    await french.getByRole('combobox', {name: 'Area, device or entity to rename'}).fill('light.kitchen_island');
    await french.locator('hp-entity-picker.adder').getByRole('option').first().click();
    await french.getByRole('textbox', {name: 'Name in French'}).fill('Îlot');
    await save(house).click();
    await expect.poll(() => lastConfig(house)?.names).toEqual({'light.kitchen_island': {en: 'Island', fr: 'Îlot'}});

    await english.getByRole('button', {name: 'Remove Island'}).click();
    await expect(english.getByText('Nothing is renamed in this language.')).toBeVisible();
    await save(house).click();
    await expect.poll(() => lastConfig(house)?.names).toEqual({'light.kitchen_island': {fr: 'Îlot'}});
  });
});

test.describe('the climate station, its options saved', () => {
  test.use({houseOpts: saved(FULL_CFG)});

  test('the nearest by default; a station by its identifier, then none, each saved', async ({house}) => {
    await openSettings(house);
    await openSection(house, 'climate_station');
    const field = settings(house).locator('hp-climate-station-field');
    await expect(field.getByRole('radio', {name: 'Nearest'})).toBeChecked();
    await field.getByRole('radio', {name: 'This station'}).click();
    await field.getByRole('textbox', {name: 'Climate identifier'}).fill('7025251');
    await save(house).click();
    await expect.poll(() => lastConfig(house)?.climate_station).toBe('7025251');
    await field.getByRole('radio', {name: 'None'}).click();
    await expect(field.getByRole('textbox', {name: 'Climate identifier'})).toHaveCount(0);
    await save(house).click();
    await expect.poll(() => lastConfig(house)?.climate_station).toBe(false);
  });
});

test.describe('the banner’s menu, with saved options beside a YAML block', () => {
  test.use({houseOpts: saved({...FULL_CFG, people: ['Sam'], idle_stack: {reminders: [{at: '20:00'}]}}, FULL_CFG)});

  test('Copy as YAML puts the saved options on the clipboard and says so', async ({house}) => {
    await house.page.evaluate(() => {
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: {
          writeText: (text: string) => {
            (window as unknown as {COPIED: string}).COPIED = text;
            return Promise.resolve();
          },
        },
      });
    });
    await openSettings(house);
    await settings(house).getByRole('button', {name: 'More for these options'}).click();
    await settings(house).getByRole('menuitem', {name: 'Copy as YAML'}).click();
    await expect(house.root().locator('hp-toast #toast')).toContainText('The options are copied as YAML.');
    const text = await house.page.evaluate(() => (window as unknown as {COPIED: string}).COPIED);
    expect(text).toContain('people:\n  - Sam\n');
    // the time is quoted, so a YAML 1.1 reader keeps it a time
    expect(text).toContain('at: "20:00"');
    expect(writes(house)).toEqual([]);
  });

  test('with no clipboard, the YAML is in a box to select', async ({house}) => {
    await house.page.evaluate(() =>
      Object.defineProperty(navigator, 'clipboard', {configurable: true, value: undefined}),
    );
    await openSettings(house);
    await settings(house).getByRole('button', {name: 'More for these options'}).click();
    await settings(house).getByRole('menuitem', {name: 'Copy as YAML'}).click();
    const box = settings(house).getByRole('textbox', {name: /select the text below/});
    await expect(box).toBeFocused();
    await expect(box).toHaveValue(/people:\n {2}- Sam\n/);
    await settings(house).getByRole('button', {name: 'Done'}).click();
    await expect(box).toHaveCount(0);
  });

  test('Return to YAML asks, then empties the key, and the YAML block is in force again', async ({house}) => {
    // who is home: the card on a phone, the header's avatars on a tablet (whose Home has no Who's home card)
    const whoChips = house.root().locator('#pane-home hp-who-card .status, .head hp-who-avatars .av');
    await house.tab('home');
    await expect(whoChips).toHaveCount(1);
    await openSettings(house);
    await settings(house).getByRole('button', {name: 'More for these options'}).click();
    await settings(house).getByRole('menuitem', {name: 'Return to YAML'}).click();
    const dialog = settings(house).locator('hp-dialog[open]');
    await expect(dialog).toContainText('Return to the options in configuration.yaml?');
    await dialog.getByRole('button', {name: 'Cancel', exact: true}).click();
    expect(writes(house)).toEqual([]);

    await settings(house).getByRole('button', {name: 'More for these options'}).click();
    await settings(house).getByRole('menuitem', {name: 'Return to YAML'}).click();
    await dialog.getByRole('button', {name: 'Delete and return'}).click();
    await expect.poll(() => writes(house)).toEqual([null]);
    await expect(banner(house)).toContainText('These options come from configuration.yaml');
    await expect(note(house)).toHaveText('The options in configuration.yaml are in force again.');
    await expect(settings(house).locator('#hs-import')).toBeVisible();
    await house.page.keyboard.press('Escape');
    await expect(sheet(house)).toBeHidden();
    await expect(whoChips).toHaveCount(2);
  });
});

test.describe('the new sections, with a reminder, a name of each language and a station', () => {
  test.use({
    houseOpts: saved({
      ...FULL_CFG,
      idle_stack: {reminders: [{at: '20:00', title: 'Bedtime', lead: 30}]},
      names: {'light.kitchen_island': {en: 'Island', fr: 'Îlot'}},
      climate_station: 7025251,
    }),
  });

  test('have no serious or critical axe finding, nor has the banner’s menu open', async ({house}) => {
    const scan = async () =>
      (await new AxeBuilder({page: house.page}).include('home-panel').analyze()).violations
        .filter(v => v.impact === 'serious' || v.impact === 'critical')
        .map(v => v.id);
    await openSettings(house);
    for (const id of ['stack', 'names', 'climate_station']) {
      await openSection(house, id);
      await expect(settings(house).locator('hp-config-form .form')).toBeVisible();
      expect(await scan(), id).toEqual([]);
    }
    // a number YAML read unquoted is the station's identifier as it is
    await expect(
      settings(house).locator('hp-climate-station-field').getByRole('textbox', {name: 'Climate identifier'}),
    ).toHaveValue('7025251');
    await settings(house).getByRole('button', {name: 'More for these options'}).click();
    await expect(settings(house).getByRole('menuitem', {name: 'Copy as YAML'})).toBeFocused();
    expect(await scan()).toEqual([]);
    // Escape closes the menu and gives the focus back to its button, and the sheet stays
    await house.page.keyboard.press('Escape');
    await expect(settings(house).getByRole('menu')).toBeHidden();
    await expect(settings(house).getByRole('button', {name: 'More for these options'})).toBeFocused();
    await expect(sheet(house)).toBeVisible();
  });
});

test.describe('a house with no YAML block and nothing saved', () => {
  test.use({houseOpts: {cfg: {}}});

  test('has no menu in the banner', async ({house}) => {
    await openSettings(house);
    await expect(settings(house).getByRole('button', {name: 'More for these options'})).toHaveCount(0);
  });
});

const MISTAKES = {
  ...FULL_CFG,
  car: {color: '#B03A2E', battery_kwh: 'big'},
  idle_stack: {reminders: [{at: '8pm'}]},
  peoples: ['Robin'],
};

test.describe('the config card, the options saved with mistakes', () => {
  test.use({houseOpts: saved(MISTAKES)});

  test('each line House settings edits opens it on its section with its field focused; a key it has no field for is a line', async ({
    house,
  }) => {
    await house.tab('home');
    const card = house.root().locator('.cfgerr');
    await expect(card).toContainText('Tap a setting to fix it in House settings.');
    await expect(card.locator('li')).toHaveCount(3);
    await expect(card.locator('.cfglink')).toHaveCount(2);
    await expect(card.locator('li').filter({hasText: 'peoples'}).locator('.cfglink')).toHaveCount(0);

    await card.locator('.cfglink[data-path="car.battery_kwh"]').click();
    await expect(sheet(house)).toBeVisible();
    if (phone()) await expect(settings(house).locator('select.secselect')).toHaveValue('house');
    else await expect(settings(house).locator('.sec[data-section="house"]')).toHaveAttribute('aria-current', 'page');
    await expect.poll(() => focusChain(house)).toContain('hp-field[car.battery_kwh]');
    await expect.poll(async () => (await focusChain(house)).at(-1)).toBe('input');

    await house.page.keyboard.press('Escape');
    await expect(sheet(house)).toBeHidden();
    await card.locator('.cfglink[data-path="idle_stack.reminders[0].at"]').click();
    await expect(sheet(house)).toBeVisible();
    await expect.poll(() => focusChain(house)).toContain('hp-field{at}');
    expect(await focusChain(house)).toContain('hp-reminders-editor');
  });
});

test.describe('the config card, the same mistakes in the YAML block', () => {
  test.use({houseOpts: {cfg: MISTAKES}});

  test('is as it always was: no link, and the YAML footer', async ({house}) => {
    await house.tab('home');
    const card = house.root().locator('.cfgerr');
    await expect(card.locator('li')).toHaveCount(3);
    await expect(card.locator('.cfglink')).toHaveCount(0);
    await expect(card).toContainText('Fix configuration.yaml and restart Home Assistant.');
  });
});

/** Every option of the schema, so that every section draws each of its elements with something in it. */
const EVERYTHING = {
  ...FULL_CFG,
  house_image: {day: '/wallpapers/house-day.svg', night: '/wallpapers/house-night.svg'},
  car: {name: 'Car', color: '#B03A2E', battery_kwh: 75},
  rooms: [{climate: 'climate.office', icon: 'desk'}, 'climate.living_room'],
  split_light_areas: ['kitchen'],
  light_links: [['office', 'living_room']],
  devices: {hide: ['switch.*_led'], show: ['input_boolean.away'], battery_low: 25},
  pins: [{entity: 'sensor.house_power', name: 'Grid'}],
  idle_stack: {enabled: true, sunrise_lights_off: true, reminders: [{at: '20:00', title: 'Bedtime', lead: 30}]},
  names: {'light.kitchen_island': {en: 'Island', fr: 'Îlot'}},
  climate_station: '7025251',
  ask: {entity: 'ai_task.generate_data', exclude: ['sensor.house_power'], cheat_sheet: 'https://example.com/ask'},
  review: {
    open_meteo: false,
    year_start: 9,
    figures: [{name: 'Showers', statistic: 'sensor.house_power', how: 'total'}],
  },
  upkeep: {enabled: true, backup_overdue_days: 14, update_platforms: ['hassio', 'marketplace']},
};

for (const lang of ['en', 'fr'] as const)
  test.describe(`every section on the full house, in ${lang === 'en' ? 'English' : 'French'}`, () => {
    test.use({houseOpts: {...saved(EVERYTHING), lang}});

    test('no field shows a raw key or an empty label, and Save is off with nothing changed', async ({house}) => {
      await openSettings(house);
      const ids = await settings(house)
        .locator('select.secselect option')
        .evaluateAll(l => l.map(o => (o as HTMLOptionElement).value));
      expect(ids).toHaveLength(13);
      for (const id of ids) {
        await openSection(house, id);
        await expect(settings(house).locator('hp-config-form .form')).toBeVisible();
        const found = await settings(house).evaluate(host => {
          const raw: string[] = [];
          const empty: string[] = [];
          let labelled = 0;
          const KEY_LIKE = /\b(?:houseSettings|form|config|stack)\.[a-z][\w.]*[a-z]\b/;
          const walk = (root: ParentNode) => {
            for (const el of Array.from(root.querySelectorAll('*'))) {
              const label = (el as unknown as {label?: unknown}).label;
              if (
                /^hp-(?:field|entity-picker|[a-z-]+-(?:field|editor))$/.test(el.localName) &&
                typeof label === 'string'
              ) {
                // a picker inside a field is named by the field's label
                const inField =
                  el.localName === 'hp-entity-picker' &&
                  (el.getRootNode() as ShadowRoot).host?.localName === 'hp-field';
                labelled++;
                if (!inField && label.trim() === '') empty.push(el.localName);
              }
              if (el.localName !== 'style' && el.localName !== 'script')
                for (const node of Array.from(el.childNodes))
                  if (node.nodeType === Node.TEXT_NODE && KEY_LIKE.test(node.textContent ?? ''))
                    raw.push(node.textContent!.trim());
              for (const name of ['aria-label', 'title', 'placeholder'])
                if (KEY_LIKE.test(el.getAttribute(name) ?? '')) raw.push(el.getAttribute(name)!);
              if (el.shadowRoot) walk(el.shadowRoot);
            }
          };
          walk(host.shadowRoot!);
          return {raw, empty, labelled};
        });
        expect(found, id).toEqual({raw: [], empty: [], labelled: expect.any(Number) as unknown});
        expect(found.labelled, id).toBeGreaterThan(0);
        await expect(save(house), id).toBeDisabled();
      }
    });
  });
