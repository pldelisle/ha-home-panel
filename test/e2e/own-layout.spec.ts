// A person's own layout (spec 41, D10): someone who is not an admin arranges Home for themselves alone and the write is their user data, never the house's; an admin chooses For everyone
// or Just me in the edit bar, and sees the house's layout under For everyone; "Use the house's" takes the person's own away. The dock stays the house's in Just me: no wobble, no +.
import {test, expect, type House} from './fixtures';
import {AFTERNOON, FULL_CFG} from './houses';

/** the layout class of the project's screen: what the panel saves under */
const cls = () => (test.info().project.name.startsWith('phone') ? 'phone' : 'tablet');

const pane = (house: House) => house.root().locator('hp-home-pane');
const bar = (house: House) => house.root().getByRole('toolbar', {name: 'Edit this page'});
const keys = (house: House) =>
  house
    .root()
    .locator('#hhome > [data-key]:not([hidden])')
    .evaluateAll(els => els.map(el => el.getAttribute('data-key')!).filter(key => key !== 'heading:rooms'));
const centre = async (house: House, key: string) => {
  const box = (await house.root().locator(`#hhome > [data-key="${key}"]`).boundingBox())!;
  return {x: box.x + box.width / 2, y: box.y + box.height / 2};
};
const drag = async (house: House, from: string, to: string) => {
  const a = await centre(house, from);
  const b = await centre(house, to);
  await house.page.mouse.move(a.x, a.y);
  await house.page.mouse.down();
  await house.page.mouse.move(b.x, b.y);
  await house.page.mouse.up();
  await house.clock.runFor(100);
};
/** Edit this page, from the Settings popup */
const enter = async (house: House) => {
  await house.tab('home');
  await house.root().locator('#gear').click();
  await house.root().locator('[data-edit]').click();
  await expect(pane(house)).toHaveAttribute('editing');
};
const writes = (house: House, type: string) => house.ws.filter(m => m.type === type);
type Saved = {value: {layouts?: {home?: Record<string, {items: {key: string}[]}>}}};

test.describe('someone who is not an admin', () => {
  test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON, admin: false}});

  test('reorders Home for themselves: the write is their user data, the dock does not move and has no +', async ({
    house,
  }) => {
    await enter(house);
    await expect(bar(house).locator('.editowner')).toHaveText('Just me');
    await expect(bar(house).getByRole('button', {name: "Use the house's"})).toBeVisible();
    await expect(house.root().locator('#rail .rtabs')).not.toHaveAttribute('data-arranging');
    await expect(house.root().locator('#addtab')).toHaveCount(0);
    // Who's home on a phone; a tablet has no such card (the header's people say it), so the smart stack there
    const card = cls() === 'phone' ? 'card:people' : 'card:stack';
    await drag(house, card, 'card:weather');
    await expect.poll(() => writes(house, 'frontend/set_user_data').length).toBeGreaterThan(0);
    const saved = (writes(house, 'frontend/set_user_data').at(-1) as unknown as Saved).value.layouts?.home?.[cls()];
    expect(saved?.items.map(i => i.key).filter(key => key === card)).toEqual([card]);
    expect(writes(house, 'frontend/set_system_data')).toEqual([]);
  });
});

test.describe('a person with a layout of their own', () => {
  // made up: the house puts the weather first, the person the people card first
  const HOUSE = {items: [{key: 'card:weather', size: 'w'}], hidden: []};
  const MINE = {items: [{key: 'card:people', size: 'w'}], hidden: []};
  const both = (admin: boolean) => ({
    cfg: FULL_CFG,
    time: AFTERNOON,
    admin,
    sysdata: {home_panel: {layouts: {home: {tablet: HOUSE, phone: HOUSE}}}},
    userdata: {home_panel: {layouts: {home: {tablet: MINE, phone: MINE}}}},
  });

  test.describe('who is not an admin', () => {
    test.use({houseOpts: both(false)});

    test("sees their own; Use the house's takes it away and the house's is back", async ({house}) => {
      await house.tab('home');
      await expect.poll(async () => (await keys(house))[0]).toBe('card:people');
      await enter(house);
      await bar(house).getByRole('button', {name: "Use the house's"}).click();
      await house.root().locator('hp-dialog').getByRole('button', {name: "Use the house's"}).click();
      await expect.poll(async () => (await keys(house))[0]).toBe('card:weather');
      const last = writes(house, 'frontend/set_user_data').at(-1) as unknown as Saved;
      expect(last.value.layouts?.home?.[cls()]).toBeUndefined();
      expect(writes(house, 'frontend/set_system_data')).toEqual([]);
    });
  });

  test.describe('who is an admin', () => {
    test.use({houseOpts: both(true)});

    test('starts on Just me; For everyone shows the house’s and moves the dock', async ({house}) => {
      await house.tab('home');
      await expect.poll(async () => (await keys(house))[0]).toBe('card:people');
      await enter(house);
      const owner = bar(house).locator('hp-seg');
      await expect(owner.getByRole('radio', {name: 'Just me'})).toHaveAttribute('aria-checked', 'true');
      await expect(house.root().locator('#rail .rtabs')).not.toHaveAttribute('data-arranging');
      await owner.getByRole('radio', {name: 'For everyone'}).click();
      await expect.poll(async () => (await keys(house))[0]).toBe('card:weather');
      await expect(bar(house).getByRole('button', {name: 'Reset this page'})).toBeVisible();
      await expect(house.root().locator('#rail .rtabs')).toHaveAttribute('data-arranging', '');
    });
  });
});
