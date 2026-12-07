// The settings form's kit (spec 42, Install 8) on the harness's kit page (`?kit=form`, kit.mjs): <hp-entity-picker> by keyboard alone, <hp-reorder-list> by its buttons and by a drag, <hp-field>'s
// controls and what each says, <hp-config-form>'s one `field-change` and its read-only form, French, and axe with the picker open and closed, in both designs and both themes.
// The pure rules are test/unit/ui/entity-picker-keys.test.ts and picker-options.test.ts; the baselines are visual/form-kit.spec.ts.
import AxeBuilder from '@axe-core/playwright';
import type {Locator} from '@playwright/test';
import {test, expect, clickTextBox, type House} from './fixtures';

type KitEvent = {type: string; id?: string; path?: string; value?: unknown; key?: string; from?: number; to?: number};

async function openFormKit(house: House): Promise<Locator> {
  const url = new URL(house.page.url());
  url.searchParams.set('house', 'bare');
  url.searchParams.set('kit', 'form');
  await house.page.goto(url.pathname + url.search);
  const kit = house.root().locator('#kit');
  await expect(kit).toBeVisible();
  await expect(kit.locator('hp-config-form')).toHaveCount(4);
  await expect(kit.locator('#form-empty').getByRole('textbox', {name: 'Name'})).toBeVisible();
  return kit;
}

const heard = (house: House): Promise<KitEvent[]> =>
  house.page.evaluate(() => (window as unknown as {kit: {events: KitEvent[]}}).kit.events);
const forget = (house: House): Promise<void> =>
  house.page.evaluate(() => {
    (window as unknown as {kit: {events: KitEvent[]}}).kit.events.length = 0;
  });
const rowNames = (list: Locator) => list.locator('li .name').allTextContents();

test.describe('the entity picker, by keyboard alone', () => {
  test('is an editable combobox with a list: it names its list, says it is closed, and opens on Down with the first option active', async ({
    house,
  }) => {
    const kit = await openFormKit(house);
    const picker = kit.locator('#picker');
    const box = picker.getByRole('combobox', {name: 'Light'});
    await expect(box).toHaveAttribute('aria-autocomplete', 'list');
    await expect(box).toHaveAttribute('aria-expanded', 'false');
    await expect(picker.getByRole('listbox')).toBeHidden();
    await box.focus();
    await house.page.keyboard.press('ArrowDown');
    await expect(box).toHaveAttribute('aria-expanded', 'true');
    await expect(picker.getByRole('listbox', {name: 'Light'})).toBeVisible();
    const first = picker.getByRole('option').first();
    await expect(first).toHaveAttribute('aria-selected', 'true');
    const id = await first.getAttribute('id');
    // the focus stays in the box: the option is named by aria-activedescendant
    await expect(box).toHaveAttribute('aria-activedescendant', id!);
    await expect(box).toBeFocused();
    // the box is described by its help line
    await expect(box).toHaveAccessibleDescription('The light to dim.');
  });

  test('Down and Up move through the options and wrap, Alt+Down opens without moving, Alt+Up and Escape close, Enter chooses once', async ({
    house,
  }) => {
    const kit = await openFormKit(house);
    const picker = kit.locator('#picker');
    const box = picker.getByRole('combobox');
    const options = picker.getByRole('option');
    await box.focus();
    await house.page.keyboard.press('Alt+ArrowDown');
    await expect(box).toHaveAttribute('aria-expanded', 'true');
    await expect(picker.locator('[role="option"][aria-selected="true"]')).toHaveCount(0);
    await house.page.keyboard.press('Escape');
    await expect(box).toHaveAttribute('aria-expanded', 'false');
    // Up from closed opens on the last row shown; Down from there wraps to the first
    await house.page.keyboard.press('ArrowUp');
    await expect(options.last()).toHaveAttribute('aria-selected', 'true');
    await house.page.keyboard.press('ArrowDown');
    await expect(options.first()).toHaveAttribute('aria-selected', 'true');
    await house.page.keyboard.press('ArrowDown');
    await expect(options.nth(1)).toHaveAttribute('aria-selected', 'true');
    await house.page.keyboard.press('ArrowUp');
    await expect(options.first()).toHaveAttribute('aria-selected', 'true');
    // Alt+Up closes without choosing
    await forget(house);
    await house.page.keyboard.press('Alt+ArrowUp');
    await expect(box).toHaveAttribute('aria-expanded', 'false');
    await expect(box).not.toHaveAttribute('aria-activedescendant');
    expect(await heard(house)).toEqual([]);
    // Down opens again on the first, the next goes to the second, and Enter chooses it
    await house.page.keyboard.press('ArrowDown');
    await expect(options.first()).toHaveAttribute('aria-selected', 'true');
    await house.page.keyboard.press('ArrowDown');
    await house.page.keyboard.press('Enter');
    await expect(box).toHaveAttribute('aria-expanded', 'false');
    expect(await heard(house)).toEqual([{type: 'pick', id: 'picker', value: 'light.kitchen_2'}]);
    await expect(box).toHaveValue('Lamp 2');
    await expect(box).toBeFocused();
  });

  test('typing filters on the name, the room and the id, ignoring case and accents; Enter with nothing active chooses nothing', async ({
    house,
  }) => {
    const kit = await openFormKit(house);
    const picker = kit.locator('#picker');
    const box = picker.getByRole('combobox');
    const options = picker.getByRole('option');
    await box.focus();
    await house.page.keyboard.type('CAFE');
    await expect(options).toHaveCount(1);
    await expect(options.first()).toContainText('Café bar light');
    await expect(options.first()).toContainText('Kitchen · light.cafe_bar');
    await box.fill('sejour lamp 7');
    await expect(options).toHaveCount(1);
    await expect(options.first()).toContainText('Salle de séjour');
    await box.fill('sensor.hall');
    await expect(options).toHaveCount(1);
    await expect(options.first()).toContainText('Hall temperature');
    await forget(house);
    await house.page.keyboard.press('Enter');
    expect(await heard(house)).toEqual([]);
    await box.fill('zzz');
    await expect(options).toHaveCount(0);
    await expect(picker.getByText('Nothing matches').first()).toBeVisible();
  });

  test('draws at most fifty rows and says how many more match', async ({house}) => {
    const kit = await openFormKit(house);
    const picker = kit.locator('#picker');
    const box = picker.getByRole('combobox');
    await box.focus();
    await house.page.keyboard.press('ArrowDown');
    await expect(picker.getByRole('option')).toHaveCount(50);
    await expect(picker.getByText('16 more matches. Keep typing to narrow them down.')).toBeVisible();
    await box.fill('lamp 1');
    // Lamp 1 and Lamp 10 to 16 in each of four rooms: 32 rows, no line
    await expect(picker.getByRole('option')).toHaveCount(32);
    await expect(picker.getByText(/more match/)).toHaveCount(0);
  });

  test('Escape closes the list and, with the list shut, clears the box with one change; Tab leaves with the list shut', async ({
    house,
  }) => {
    const kit = await openFormKit(house);
    const picker = kit.locator('#picker-open');
    const box = picker.getByRole('combobox');
    await expect(box).toHaveValue('Lamp 3');
    await box.focus();
    await house.page.keyboard.type('x');
    await expect(box).toHaveValue('Lamp 3x');
    await forget(house);
    await house.page.keyboard.press('Escape');
    await expect(box).toHaveAttribute('aria-expanded', 'false');
    await expect(box).toHaveValue('Lamp 3x');
    expect(await heard(house)).toEqual([]);
    await house.page.keyboard.press('Escape');
    await expect(box).toHaveValue('');
    await expect(box).toBeFocused();
    expect(await heard(house)).toEqual([{type: 'pick', id: 'picker-open', value: ''}]);
    await house.page.keyboard.press('ArrowDown');
    await expect(box).toHaveAttribute('aria-expanded', 'true');
    await house.page.keyboard.press('Tab');
    await expect(box).toHaveAttribute('aria-expanded', 'false');
  });

  test('Home and End are the text box’s own: they move the insertion point and take the visual focus back to the box', async ({
    house,
  }) => {
    const kit = await openFormKit(house);
    const picker = kit.locator('#picker');
    const box = picker.getByRole('combobox');
    await box.focus();
    await house.page.keyboard.type('lamp');
    await house.page.keyboard.press('ArrowDown');
    const active = picker.locator('[role="option"][aria-selected="true"]');
    await expect(active).toHaveCount(1);
    await house.page.keyboard.press('Home');
    await expect(active).toHaveCount(0);
    await expect(box).not.toHaveAttribute('aria-activedescendant');
    await expect(box).toHaveAttribute('aria-expanded', 'true');
    await house.page.keyboard.type('x');
    await expect(box).toHaveValue('xlamp');
    await house.page.keyboard.press('End');
    await house.page.keyboard.type('y');
    await expect(box).toHaveValue('xlampy');
  });

  test('the clear button empties it, by keyboard, with one change event, and the focus goes back to the box', async ({
    house,
  }) => {
    const kit = await openFormKit(house);
    const picker = kit.locator('#picker-open');
    const box = picker.getByRole('combobox');
    await box.focus();
    await forget(house);
    await house.page.keyboard.press('Tab');
    await expect(picker.getByRole('button', {name: 'Clear'})).toBeFocused();
    await house.page.keyboard.press('Enter');
    expect(await heard(house)).toEqual([{type: 'pick', id: 'picker-open', value: ''}]);
    await expect(box).toHaveValue('');
    await expect(box).toBeFocused();
    await expect(picker.getByRole('button', {name: 'Clear'})).toHaveCount(0);
  });

  test('a click on a row chooses it, and says it once', async ({house}) => {
    const kit = await openFormKit(house);
    const picker = kit.locator('#picker');
    await clickTextBox(picker.getByRole('combobox'));
    await forget(house);
    await picker.getByRole('option', {name: /Lamp 4.*Office/}).click();
    expect(await heard(house)).toEqual([{type: 'pick', id: 'picker', value: 'light.office_4'}]);
  });
});

test.describe('the reorderable list', () => {
  test('is a named list; every row has Move up, Move down and Remove named for it, and the ends cannot go further', async ({
    house,
  }) => {
    const kit = await openFormKit(house);
    const list = kit.locator('#scenes');
    await expect(list.getByRole('list', {name: 'Scenes'})).toBeVisible();
    await expect(list.getByRole('listitem')).toHaveCount(4);
    await expect(list.getByRole('button', {name: 'Move Dinner up'})).toBeEnabled();
    await expect(list.getByRole('button', {name: 'Remove Dinner'})).toBeEnabled();
    await expect(list.getByRole('button', {name: 'Move Morning up'})).toBeDisabled();
    await expect(list.getByRole('button', {name: 'Move Good night down'})).toBeDisabled();
    await expect(list.getByRole('button', {name: 'Add'})).toBeVisible();
  });

  test('the buttons move, remove and add, each saying one event, and the focus stays on the button pressed', async ({
    house,
  }) => {
    const kit = await openFormKit(house);
    const list = kit.locator('#scenes');
    await forget(house);
    await list.getByRole('button', {name: 'Move Morning down'}).press('Enter');
    await expect(list.getByRole('button', {name: 'Move Morning down'})).toBeFocused();
    expect(await rowNames(list)).toEqual(['Movie night', 'Morning', 'Dinner', 'Good night']);
    await list.getByRole('button', {name: 'Move Dinner up'}).click();
    expect(await rowNames(list)).toEqual(['Movie night', 'Dinner', 'Morning', 'Good night']);
    // at the end the button is disabled, and the focus goes to its twin
    await list.getByRole('button', {name: 'Move Morning down'}).press('Enter');
    await expect(list.getByRole('button', {name: 'Move Morning up'})).toBeFocused();
    expect(await rowNames(list)).toEqual(['Movie night', 'Dinner', 'Good night', 'Morning']);
    await list.getByRole('button', {name: 'Remove Dinner'}).click();
    await list.getByRole('button', {name: 'Add'}).click();
    expect(await rowNames(list)).toEqual(['Movie night', 'Good night', 'Morning', 'Scene 4']);
    expect(await heard(house)).toEqual([
      {type: 'move', id: 'scenes', key: 'morning', from: 0, to: 1},
      {type: 'move', id: 'scenes', key: 'dinner', from: 2, to: 1},
      {type: 'move', id: 'scenes', key: 'morning', from: 2, to: 3},
      {type: 'remove', id: 'scenes', key: 'dinner'},
      {type: 'add', id: 'scenes'},
    ]);
  });

  test('a drag by the handle moves a row, says one move, and a tap on a button is still a tap', async ({house}) => {
    const kit = await openFormKit(house);
    const list = kit.locator('#scenes');
    await forget(house);
    await list.scrollIntoViewIfNeeded();
    const handle = list.locator('li').first().locator('.handle');
    const target = list.locator('li').nth(2);
    const from = (await handle.boundingBox())!;
    const over = (await target.boundingBox())!;
    const {mouse} = house.page;
    await mouse.move(from.x + from.width / 2, from.y + from.height / 2);
    await mouse.down();
    await mouse.move(from.x + from.width / 2, from.y + from.height / 2 + 20, {steps: 4});
    await mouse.move(over.x + over.width / 2, over.y + over.height - 6, {steps: 8});
    await mouse.up();
    await expect.poll(() => rowNames(list)).toEqual(['Movie night', 'Dinner', 'Morning', 'Good night']);
    expect(await heard(house)).toEqual([{type: 'move', id: 'scenes', key: 'morning', from: 0, to: 2}]);
    // the buttons are not handles: pressing one starts no drag (the drop has settled first)
    await house.page.waitForTimeout(150);
    await list.getByRole('button', {name: 'Move Morning up'}).click();
    expect(await rowNames(list)).toEqual(['Movie night', 'Morning', 'Dinner', 'Good night']);
  });
});

test.describe('the fields', () => {
  test('each is labelled and described by its help; a field with problems is invalid and says them', async ({
    house,
  }) => {
    const kit = await openFormKit(house);
    const form = kit.locator('#form-problem');
    for (const [role, name] of [
      ['textbox', 'Name'],
      ['spinbutton', 'Idle time'],
      ['combobox', 'Time of day'],
      ['textbox', 'Web address'],
    ] as const) {
      const control = form.getByRole(role, {name});
      await expect(control, name).toHaveAttribute('aria-invalid', 'true');
      await expect(control, name).toHaveAccessibleDescription(
        new RegExp(`Help for .*${name.split(' ')[0].toLowerCase()}`),
      );
      await expect(control, name).toHaveAccessibleDescription(new RegExp(`${name} is not right\\.`));
    }
    await expect(kit.locator('#form-filled').getByRole('textbox', {name: 'Name'})).toHaveAttribute(
      'aria-invalid',
      'false',
    );
    await expect(form.getByRole('spinbutton', {name: 'Idle time'})).toHaveAccessibleDescription(/seconds/);
    // the switch is named with its problem, the choice and the list are groups described the same way
    await expect(form.getByRole('switch', {name: /Show the clock\. Show the clock is not right\./})).toBeVisible();
    await expect(form.getByRole('group', {name: 'Look'})).toHaveAccessibleDescription(/Look is not right\./);
    await expect(form.getByRole('group', {name: 'Lights to dim'})).toHaveAccessibleDescription(
      /Lights to dim is not right\./,
    );
    await expect(form.getByRole('combobox', {name: 'Light'})).toHaveAttribute('aria-invalid', 'true');
  });

  test('a choice is the kit’s segmented control up to four options and a native select beyond', async ({house}) => {
    const kit = await openFormKit(house);
    const form = kit.locator('#form-filled');
    await expect(form.getByRole('radiogroup', {name: 'Look'})).toBeVisible();
    await expect(form.getByRole('radio', {name: 'Day'})).toHaveAttribute('aria-checked', 'true');
    await expect(form.locator('select')).toHaveCount(1);
    await expect(form.getByRole('combobox', {name: 'Time of day'})).toHaveValue('b');
    await forget(house);
    await form.getByRole('radio', {name: 'Night'}).click();
    await form.getByRole('combobox', {name: 'Time of day'}).selectOption('a');
    expect(await heard(house)).toEqual([
      {type: 'field-change', id: 'form-filled', path: 'kit.choice', value: 'night'},
      {type: 'field-change', id: 'form-filled', path: 'kit.many', value: 'a'},
    ]);
  });

  test('text, number, switch, time, web address and colour each say one field-change with their path and value', async ({
    house,
  }) => {
    const kit = await openFormKit(house);
    const form = kit.locator('#form-empty');
    await forget(house);
    await form.getByRole('textbox', {name: 'Name'}).fill('Hall');
    await form.getByRole('spinbutton', {name: 'Idle time'}).fill('12.5');
    await form.getByRole('switch', {name: 'Show the clock'}).click();
    await form.getByLabel('Wake up').fill('07:15');
    await form.getByRole('textbox', {name: 'Web address'}).fill('https://example.com');
    await form.locator('input.ctl[placeholder="#rrggbb"]').fill('#a1b2c3');
    await form.getByRole('spinbutton', {name: 'Idle time'}).fill('');
    const said = await heard(house);
    expect(said.every(e => e.type === 'field-change' && e.id === 'form-empty')).toBe(true);
    const last = (key: string) => said.filter(e => e.path === `kit.${key}`).at(-1)?.value;
    expect(last('text')).toBe('Hall');
    expect(said.filter(e => e.path === 'kit.number').map(e => e.value)).toContain(12.5);
    expect(last('number')).toBeNull();
    expect(last('yesno')).toBe(true);
    expect(last('time')).toBe('07:15');
    expect(last('url')).toBe('https://example.com');
    expect(last('color')).toBe('#a1b2c3');
    // the number keeps what was typed: its box was not rewritten under the cursor
    await form.getByRole('spinbutton', {name: 'Idle time'}).pressSequentially('1.5');
    await expect(form.getByRole('spinbutton', {name: 'Idle time'})).toHaveValue('1.5');
  });

  test('a colour has the native picker beside its hex box, which follows the hex', async ({house}) => {
    const kit = await openFormKit(house);
    const form = kit.locator('#form-filled');
    const swatch = form.locator('input[type="color"]');
    await expect(swatch).toHaveValue('#3a7bd5');
    await form.locator('input.ctl[placeholder="#rrggbb"]').fill('#fff');
    await expect(swatch).toHaveValue('#ffffff');
    await swatch.fill('#102030');
    await expect(form.locator('input.ctl[placeholder="#rrggbb"]')).toHaveValue('#102030');
  });

  test('an entity field and a list of entities pick, move, remove and add through the form’s one event', async ({
    house,
  }) => {
    const kit = await openFormKit(house);
    const form = kit.locator('#form-filled');
    await forget(house);
    const entity = form.getByRole('combobox', {name: 'Light'});
    await expect(entity).toHaveValue('Lamp 3');
    await entity.fill('lamp 9 office');
    await house.page.keyboard.press('ArrowDown');
    await house.page.keyboard.press('Enter');
    const list = form.getByRole('list', {name: 'Lights to dim'});
    await expect(list.getByRole('listitem')).toHaveCount(3);
    await form.getByRole('button', {name: 'Move Lamp 1 up'}).click();
    await form.getByRole('button', {name: 'Remove Lamp 2'}).click();
    // Add opens a picker with the focus in it, of the lights not in the list yet
    await form.getByRole('group', {name: 'Lights to dim'}).getByRole('button', {name: 'Add'}).click();
    const adder = form.locator('hp-entity-picker.adder');
    await expect(adder.getByRole('combobox')).toBeFocused();
    await house.page.keyboard.type('kitchen lamp 1');
    await expect(adder.getByRole('option').filter({hasText: /light\.kitchen_1(?!\d)/})).toHaveCount(0); // already in the list
    await house.page.keyboard.press('Control+a');
    await house.page.keyboard.type('cafe');
    await house.page.keyboard.press('ArrowDown');
    await house.page.keyboard.press('Enter');
    expect(await heard(house)).toEqual([
      {type: 'field-change', id: 'form-filled', path: 'kit.entity', value: 'light.office_9'},
      {
        type: 'field-change',
        id: 'form-filled',
        path: 'kit.entities',
        value: ['light.kitchen_1', 'light.office_3', 'light.living_room_2'],
      },
      {
        type: 'field-change',
        id: 'form-filled',
        path: 'kit.entities',
        value: ['light.kitchen_1', 'light.office_3'],
      },
      {
        type: 'field-change',
        id: 'form-filled',
        path: 'kit.entities',
        value: ['light.kitchen_1', 'light.office_3', 'light.cafe_bar'],
      },
    ]);
  });

  test('a list of values draws each element’s field in its row; a move, a remove and an add say the whole list at its path', async ({
    house,
  }) => {
    const kit = await openFormKit(house);
    const form = kit.locator('#form-filled');
    const people = form.getByRole('group', {name: 'People'});
    await expect(people.getByRole('listitem')).toHaveCount(2);
    await forget(house);
    await people.getByRole('textbox', {name: 'Person'}).first().fill('Alexis');
    await expect(people.getByRole('textbox', {name: 'Person'}).first()).toHaveValue('Alexis');
    await people.getByRole('button', {name: 'Move Alexis down'}).press('Enter');
    await expect(people.getByRole('textbox', {name: 'Person'}).nth(1)).toHaveValue('Alexis');
    // the focus follows the row to its new place, on its twin at the end
    await expect(people.getByRole('button', {name: 'Move Alexis up'})).toBeFocused();
    await people.getByRole('button', {name: 'Remove Sam'}).click();
    await people.getByRole('button', {name: 'Add'}).click();
    await expect(people.getByRole('textbox', {name: 'Person'})).toHaveCount(2);
    expect(await heard(house)).toEqual([
      {type: 'field-change', id: 'form-filled', path: 'kit.people[0]', value: 'Alexis'},
      {type: 'field-change', id: 'form-filled', path: 'kit.people', value: ['Sam', 'Alexis']},
      {type: 'field-change', id: 'form-filled', path: 'kit.people', value: ['Alexis']},
      {type: 'field-change', id: 'form-filled', path: 'kit.people', value: ['Alexis', '']},
    ]);
  });

  test('a list of blocks draws each element’s fields in its row, each saying its own path; Add says an empty block', async ({
    house,
  }) => {
    const kit = await openFormKit(house);
    const form = kit.locator('#form-filled');
    const pins = form.getByRole('group', {name: 'Pins'});
    await expect(pins.getByRole('listitem')).toHaveCount(2);
    await expect(pins.getByRole('textbox', {name: 'Pin title'})).toHaveCount(2);
    await expect(pins.getByRole('combobox', {name: 'Pinned entity'}).first()).toHaveValue('Hall temperature');
    await forget(house);
    await pins.getByRole('textbox', {name: 'Pin title'}).nth(1).fill('Café');
    await pins.getByRole('button', {name: 'Move Café up'}).click();
    await expect(pins.getByRole('textbox', {name: 'Pin title'}).first()).toHaveValue('Café');
    await pins.getByRole('button', {name: 'Add'}).click();
    await expect(pins.getByRole('listitem')).toHaveCount(3);
    await pins.getByRole('textbox', {name: 'Pin title'}).nth(2).fill('Hall again');
    expect(await heard(house)).toEqual([
      {type: 'field-change', id: 'form-filled', path: 'kit.pins[1].name', value: 'Café'},
      {
        type: 'field-change',
        id: 'form-filled',
        path: 'kit.pins',
        value: [
          {entity: 'light.cafe_bar', name: 'Café'},
          {entity: 'sensor.hall_temperature', name: 'Hall'},
        ],
      },
      {
        type: 'field-change',
        id: 'form-filled',
        path: 'kit.pins',
        value: [{entity: 'light.cafe_bar', name: 'Café'}, {entity: 'sensor.hall_temperature', name: 'Hall'}, {}],
      },
      {type: 'field-change', id: 'form-filled', path: 'kit.pins[2].name', value: 'Hall again'},
    ]);
  });

  test('a list says its own problems once, and leaves its elements’ to their fields', async ({house}) => {
    const kit = await openFormKit(house);
    const pins = kit.locator('#form-problem').getByRole('group', {name: 'Pins'});
    await expect(pins).toHaveAccessibleDescription('Help for pins. Pins is not right.');
    await expect(pins.getByRole('combobox', {name: 'Pinned entity'}).first()).toHaveAttribute('aria-invalid', 'true');
    await expect(pins.getByRole('combobox', {name: 'Pinned entity'}).first()).toHaveAccessibleDescription(
      /Pinned entity is not right\./,
    );
  });

  test('a read-only form draws every field disabled', async ({house}) => {
    const kit = await openFormKit(house);
    const form = kit.locator('#form-readonly');
    await expect(form.getByRole('textbox', {name: 'Name'})).toBeDisabled();
    await expect(form.getByRole('spinbutton', {name: 'Idle time'})).toBeDisabled();
    await expect(form.getByRole('switch', {name: 'Show the clock'})).toBeDisabled();
    await expect(form.getByRole('radio', {name: 'Night'})).toBeDisabled();
    await expect(form.getByRole('combobox', {name: 'Time of day'})).toBeDisabled();
    await expect(form.getByLabel('Wake up')).toBeDisabled();
    await expect(form.getByRole('textbox', {name: 'Web address'})).toBeDisabled();
    await expect(form.locator('input.ctl[placeholder="#rrggbb"]')).toBeDisabled();
    await expect(form.getByRole('combobox', {name: 'Light'})).toBeDisabled();
    for (const b of await form.getByRole('button').all()) await expect(b).toBeDisabled();
  });
});

test.describe('French', () => {
  test.use({houseOpts: {lang: 'fr'}});
  test('the clear button, the lines under the list and the list’s buttons are in French', async ({house}) => {
    const kit = await openFormKit(house);
    const picker = kit.locator('#picker-open');
    await expect(picker.getByRole('button', {name: 'Effacer'})).toBeVisible();
    await picker.getByRole('combobox').fill('');
    await house.page.keyboard.press('ArrowDown');
    await expect(picker.getByText('16 autres résultats. Continuez à écrire pour préciser.')).toBeVisible();
    await picker.getByRole('combobox').fill('zzz');
    await expect(picker.getByText('Rien ne correspond').first()).toBeVisible();
    const list = kit.locator('#scenes');
    await expect(list.getByRole('button', {name: 'Monter Dinner'})).toBeVisible();
    await expect(list.getByRole('button', {name: 'Descendre Dinner'})).toBeVisible();
    await expect(list.getByRole('button', {name: 'Retirer Dinner'})).toBeVisible();
    await expect(list.getByRole('button', {name: 'Ajouter'})).toBeVisible();
  });
});

for (const design of ['apple', 'material'] as const)
  for (const theme of ['light', 'dark'] as const)
    test.describe(`axe, ${design}, ${theme}`, () => {
      test.use({houseOpts: {design, theme}});
      const scan = async (house: House) => {
        const results = await new AxeBuilder({page: house.page}).include([['home-panel', '#kit']]).analyze();
        const blocking = results.violations.filter(v => v.impact === 'serious' || v.impact === 'critical');
        expect(
          blocking.map(v => `${v.id}: ${v.nodes.map(n => n.target.join(' ')).join(' | ')}`),
          'serious or critical findings',
        ).toEqual([]);
      };

      test('finds nothing serious on the kit page with the picker open', async ({house}) => {
        const kit = await openFormKit(house);
        await expect(kit.locator('#picker-open').getByRole('option').first()).toBeVisible();
        await scan(house);
      });

      test('finds nothing serious with the pickers closed, and with one open by keyboard', async ({house}) => {
        const kit = await openFormKit(house);
        await kit.locator('#picker-open').evaluate((el: HTMLElement & {open: boolean}) => (el.open = false));
        await expect(kit.locator('#picker-open').getByRole('listbox')).toBeHidden();
        await scan(house);
        await kit.locator('#picker').getByRole('combobox').focus();
        await house.page.keyboard.press('ArrowDown');
        await expect(kit.locator('#picker').getByRole('listbox')).toBeVisible();
        await scan(house);
      });
    });
