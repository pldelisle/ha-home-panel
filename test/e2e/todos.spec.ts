// The to-do lists (spec 31, B13): one tile per list on Home, saying how many items are left and the first; a tap opens the list's sheet, where an
// item is checked (`todo.update_item`, struck at once and restored when the call fails) and one field adds an item (`todo.add_item`). Due dates are shown.
// The test house has a shopping list (Milk, Eggs, Coffee beans due tomorrow, Bread done) and chores (Water the plants, Take out the bins due in two
// days, the furnace filter done). Read back: the screen and the calls Home Assistant got.
import {test, expect, expectCall, type House} from './fixtures';
import {AFTERNOON, FULL_CFG} from './houses';

test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON, frozen: true}});

const SHOPPING = 'todo.shopping_list';
const CHORES = 'todo.chores';
const tile = (house: House, id: string) => house.root().locator(`hp-todo-tiles hp-device-tile[data-entity="${id}"]`);
const sheet = (house: House) => house.root().locator('hp-todo-sheet');
const item = (house: House, uid: string) => sheet(house).locator(`.titem[data-uid="${uid}"]`);
const box = (house: House, name: string) => sheet(house).getByRole('checkbox', {name});
const sent = (house: House) => house.calls.filter(c => c.startsWith('todo.'));
const toast = (house: House) => house.root().locator('hp-toast #toast');

const openList = async (house: House, id: string) => {
  await house.tab('home');
  await tile(house, id).locator('button.tap').click();
  await expect(sheet(house).locator('.titems')).toBeVisible();
};

test('Home has one tile per list, saying the number left and the first item', async ({house}) => {
  await house.tab('home');
  await expect(house.root().locator('hp-todo-tiles h2')).toHaveText('To-do lists');
  // the tiles are Home's device part, in the right column with the calendar's tile before them
  await expect(house.root().locator('.hright hp-devices-home hp-todo-tiles')).toBeVisible();
  await expect(house.root().locator('#hscenes hp-todo-tiles')).toHaveCount(0);
  await expect(tile(house, SHOPPING).locator('.state .now')).toHaveText('3 left');
  await expect(tile(house, SHOPPING)).toContainText('Milk');
  await expect(tile(house, SHOPPING).locator('.name')).toHaveText('Shopping list');
  await expect(tile(house, CHORES).locator('.state .now')).toHaveText('2 left');
  await expect(tile(house, CHORES)).toContainText('Water the plants');
});

test('a tap opens the sheet: the open items first with their due dates, the done ones struck; nothing is sent', async ({
  house,
}) => {
  await openList(house, SHOPPING);
  await expect(sheet(house).locator('.titem .tsum')).toHaveText(['Milk', 'Eggs', 'Coffee beans', 'Bread']);
  await expect(item(house, 'shop-3').locator('.tdue')).toHaveText(/^Due /);
  await expect(item(house, 'shop-1').locator('.tdue')).toHaveCount(0);
  await expect(box(house, 'Milk')).not.toBeChecked();
  await expect(box(house, 'Bread')).toBeChecked();
  await expect(item(house, 'shop-4')).toHaveClass(/\bdone\b/);
  await expect(sheet(house).locator('hp-sheet > [slot="sub"]')).toHaveText('3 left');
  expect(sent(house)).toEqual([]);
});

test('checking an item calls todo.update_item, strikes it at once, and the tile follows', async ({house}) => {
  await openList(house, SHOPPING);
  await box(house, 'Milk').check();
  await expectCall(
    house,
    /^todo\.update_item \{"entity_id":"todo\.shopping_list","item":"shop-1","status":"completed"\}$/,
  );
  await expect(item(house, 'shop-1')).toHaveClass(/\bdone\b/);
  await expect(sheet(house).locator('hp-sheet > [slot="sub"]')).toHaveText('2 left');
  await expect(tile(house, SHOPPING).locator('.state .now')).toHaveText('2 left');
  await expect(tile(house, SHOPPING)).toContainText('Eggs');
  // Home Assistant reports it: the item is done for good
  await house.todoItems(SHOPPING, [
    {uid: 'shop-1', summary: 'Milk', status: 'completed'},
    {uid: 'shop-2', summary: 'Eggs', status: 'needs_action'},
    {uid: 'shop-3', summary: 'Coffee beans', status: 'needs_action'},
    {uid: 'shop-4', summary: 'Bread', status: 'completed'},
  ]);
  await expect(item(house, 'shop-1')).toHaveClass(/\bdone\b/);
  await expect(box(house, 'Milk')).toBeChecked();
});

test('a done item is unchecked with status needs_action', async ({house}) => {
  await openList(house, CHORES);
  await box(house, 'Change the furnace filter').uncheck();
  await expectCall(
    house,
    /^todo\.update_item \{"entity_id":"todo\.chores","item":"chore-3","status":"needs_action"\}$/,
  );
  await expect(item(house, 'chore-3')).not.toHaveClass(/\bdone\b/);
  await expect(sheet(house).locator('hp-sheet > [slot="sub"]')).toHaveText('3 left');
});

test('a failed check is restored, with the reason in a toast, and no call is recorded', async ({house}) => {
  await openList(house, SHOPPING);
  await house.failNext('todo.update_item');
  // a click, not `check()`: the box is put back so fast that the check's own read of the box would see no change
  await box(house, 'Milk').click();
  await expect(toast(house)).toContainText("Didn't work: the service call failed on purpose");
  await expect(box(house, 'Milk')).not.toBeChecked();
  await expect(item(house, 'shop-1')).not.toHaveClass(/\bdone\b/);
  await expect(sheet(house).locator('hp-sheet > [slot="sub"]')).toHaveText('3 left');
  await expect(tile(house, SHOPPING).locator('.state .now')).toHaveText('3 left');
  expect(sent(house)).toEqual([]);
  // the call after it works
  await box(house, 'Milk').check();
  await expectCall(house, /^todo\.update_item \{"entity_id":"todo\.shopping_list","item":"shop-1"/);
  await expect(box(house, 'Milk')).toBeChecked();
});

test('one field adds an item with todo.add_item, then empties; Home Assistant’s push shows it', async ({house}) => {
  await openList(house, SHOPPING);
  const field = sheet(house).getByRole('textbox', {name: 'Add an item'});
  await field.fill('Butter');
  await sheet(house).getByRole('button', {name: 'Add'}).click();
  await expectCall(house, /^todo\.add_item \{"entity_id":"todo\.shopping_list","item":"Butter"\}$/);
  await expect(field).toHaveValue('');
  await house.todoItems(SHOPPING, [
    {uid: 'shop-1', summary: 'Milk', status: 'needs_action'},
    {uid: 'shop-5', summary: 'Butter', status: 'needs_action'},
  ]);
  await expect(sheet(house).locator('.titem .tsum')).toHaveText(['Milk', 'Butter']);
  await expect(tile(house, SHOPPING).locator('.state .now')).toHaveText('2 left');
});

test('an empty field adds nothing; a failed add keeps the words typed', async ({house}) => {
  await openList(house, SHOPPING);
  const field = sheet(house).getByRole('textbox', {name: 'Add an item'});
  await field.fill('   ');
  await field.press('Enter');
  expect(sent(house)).toEqual([]);
  await house.failNext('todo.add_item');
  await field.fill('Butter');
  await field.press('Enter');
  await expect(toast(house)).toContainText("Didn't work");
  await expect(field).toHaveValue('Butter');
  expect(sent(house)).toEqual([]);
});

test('a sheet follows its list while it is open, and lets go of it on Escape', async ({house}) => {
  await house.tab('home');
  const SUBSCRIBE = 'todo/item/subscribe';
  await expect(tile(house, CHORES)).toBeVisible();
  const before = await house.subscribed(SUBSCRIBE);
  await tile(house, CHORES).locator('button.tap').click();
  await expect(sheet(house).locator('.titems')).toBeVisible();
  await expect.poll(() => house.subscribed(SUBSCRIBE)).toBe(before + 1);
  await house.page.keyboard.press('Escape');
  await expect(sheet(house)).toHaveCount(0);
  await expect.poll(() => house.subscribed(SUBSCRIBE)).toBe(before);
});

test('Escape closes the sheet and Home stays', async ({house}) => {
  await openList(house, CHORES);
  await house.page.keyboard.press('Escape');
  await expect(sheet(house)).toHaveCount(0);
  await expect(tile(house, CHORES)).toBeVisible();
});

test.describe('in French', () => {
  test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON, frozen: true, lang: 'fr'}});

  test('the tile and the sheet speak French, the due date with its colon spaced', async ({house}) => {
    await house.tab('home');
    await expect(tile(house, SHOPPING).locator('.state .now')).toHaveText('3 à faire');
    await tile(house, SHOPPING).locator('button.tap').click();
    await expect(item(house, 'shop-3').locator('.tdue')).toHaveText(/^Échéance : /);
    await expect(sheet(house).getByRole('button', {name: 'Ajouter'})).toBeVisible();
  });
});
