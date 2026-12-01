// The swipe between sections on a phone (spec 40, "The wide layout and the swipe", ticket C16): a sideways swipe on a page's ground shows the next or the
// previous dock row, walking the bar and then what sits under More, and stops at the ends. It never starts on a tile that slides or on a chart.
// Driven as a person drives it, with a pointer; what is read back is the dock's current button, the setting and the pane on screen.
import {test, expect, phoneOnly, type House} from './fixtures';
import {FULL_CFG} from './houses';

test.use({houseOpts: {cfg: FULL_CFG}});
test.beforeEach(() => phoneOnly());

const tabButton = (house: House, key: string) => house.root().locator(`#tab-${key}`);
const stored = (house: House) => house.page.evaluate(() => localStorage.getItem('home-panel-tab'));

/** a finger down at (x, y), moved by (dx, dy) and lifted */
const drag = async (house: House, x: number, y: number, dx: number, dy = 0) => {
  await house.page.mouse.move(x, y);
  await house.page.mouse.down();
  await house.page.mouse.move(x + dx, y + dy, {steps: 10});
  await house.page.mouse.up();
};

/** a swipe starting on the pane's ground: its header's empty end, or on Home, which has none, the pane's edge */
const swipe = async (house: House, key: string, dx: number, dy = 0) => {
  const header = house.root().locator(`#pane-${key} hp-pane-header`).first();
  if (await header.count()) {
    const box = (await header.boundingBox())!;
    // the header's title is at its start: the swipe starts at its middle, and goes the way it asks
    await drag(house, box.x + box.width / 2 + (dx < 0 ? 40 : -40), box.y + box.height / 2, dx, dy);
    return;
  }
  const box = (await house.root().locator(`#pane-${key}`).boundingBox())!;
  await drag(house, dx < 0 ? box.x + box.width - 2 : box.x + 2, 420, dx, dy);
};

test('a swipe to the left shows the next section and a swipe to the right the one before, and the dock follows', async ({
  house,
}) => {
  await expect(tabButton(house, 'home')).toHaveAttribute('aria-selected', 'true');
  await swipe(house, 'home', -120);
  await expect(house.root().locator('#pane-lights')).toBeVisible();
  await expect(tabButton(house, 'lights')).toHaveAttribute('aria-selected', 'true');
  await expect(tabButton(house, 'home')).toHaveAttribute('aria-selected', 'false');
  expect(await stored(house)).toBe('lights');
  await swipe(house, 'lights', 120);
  await expect(house.root().locator('#pane-home')).toBeVisible();
  await expect(tabButton(house, 'home')).toHaveAttribute('aria-selected', 'true');
  expect(await stored(house)).toBe('home');
});

test('a swipe does not move focus', async ({house}) => {
  await swipe(house, 'home', -120);
  await expect(tabButton(house, 'lights')).toHaveAttribute('aria-selected', 'true');
  // a tap on a tab moves focus to the pane it shows (WCAG 2.4.3); a swipe does not
  await expect(house.root().locator('#pane-lights')).not.toBeFocused();
  await expect(tabButton(house, 'lights')).not.toBeFocused();
});

test('the swipe walks the bar and then what sits under More, and stops at the last row', async ({house}) => {
  for (const key of ['lights', 'climate', 'car', 'weather']) {
    await swipe(house, key === 'lights' ? 'home' : previous(key), -120);
    await expect(house.root().locator(`#pane-${key}`)).toBeVisible();
  }
  // Weather is under More: the More button is the dock's current one
  await expect(house.root().locator('#moretab')).toHaveAttribute('aria-selected', 'true');
  // to the end of the rows, then one more that does nothing
  for (const key of ['energy', 'air', 'media', 'cams', 'auto']) {
    await swipe(house, previous(key), -120);
    await expect(house.root().locator(`#pane-${key}`)).toBeVisible();
  }
  await swipe(house, 'auto', -120);
  await expect(house.root().locator('#pane-auto')).toBeVisible();
  await expect(house.root().locator('#moretab')).toHaveAttribute('aria-selected', 'true');
});

test('Home is the first row: a swipe to the right on it goes nowhere', async ({house}) => {
  await swipe(house, 'home', 120);
  await expect(tabButton(house, 'home')).toHaveAttribute('aria-selected', 'true');
  await expect(house.root().locator('#pane-home')).toBeVisible();
});

const ROWS = ['home', 'lights', 'climate', 'car', 'weather', 'energy', 'air', 'media', 'cams', 'auto'];
const previous = (key: string) => ROWS[ROWS.indexOf(key) - 1];

test('a swipe that is mostly vertical, or too short, changes nothing', async ({house}) => {
  await swipe(house, 'home', -120, 40);
  await swipe(house, 'home', -50);
  await expect(tabButton(house, 'home')).toHaveAttribute('aria-selected', 'true');
  expect(await stored(house)).not.toBe('lights');
});

test('a slide on a light tile sets its level and does not change the section', async ({house}) => {
  await house.tab('lights');
  const tile = house.root().locator('hp-device-tile[slide]:visible').first();
  await tile.scrollIntoViewIfNeeded();
  const box = (await tile.boundingBox())!;
  await drag(house, box.x + box.width * 0.3, box.y + box.height * 0.6, box.width * 0.6);
  await expect(house.root().locator('#pane-lights')).toBeVisible();
  await expect(tabButton(house, 'lights')).toHaveAttribute('aria-selected', 'true');
  expect(house.calls.some(c => /^light\.turn_on /.test(c))).toBe(true);
});

test('a swipe that starts on a chart does not change the section', async ({house}) => {
  await house.root().locator('#moretab').click();
  await house.root().locator('#morelist hp-stat-tile[key="air"] button').click();
  const chart = house.root().locator('#pane-air hp-chart .apexcharts-canvas').first();
  await expect(chart).toBeVisible();
  await chart.scrollIntoViewIfNeeded();
  const box = (await chart.boundingBox())!;
  await drag(house, box.x + box.width * 0.8, box.y + box.height / 2, -box.width * 0.6);
  await expect(house.root().locator('#pane-air')).toBeVisible();
  await expect(house.root().locator('#moretab')).toHaveAttribute('aria-selected', 'true');
  expect(await stored(house)).toBe('air');
});

test('an element that opts out with data-no-swipe keeps its sideways gesture', async ({house}) => {
  await house
    .root()
    .locator('#pane-home')
    .evaluate(pane => {
      const grabber = document.createElement('div');
      grabber.id = 'optout';
      grabber.dataset.noSwipe = '';
      grabber.style.cssText = 'height:80px';
      pane.prepend(grabber);
    });
  const box = (await house.root().locator('#optout').boundingBox())!;
  await drag(house, box.x + box.width * 0.8, box.y + 40, -150);
  await expect(tabButton(house, 'home')).toHaveAttribute('aria-selected', 'true');
});
