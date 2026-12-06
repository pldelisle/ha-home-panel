// The swipe between sections on a phone (spec 40, "The wide layout and the swipe", ticket C16): a sideways swipe on a page's ground shows the next or the
// previous dock row, walking the bar and then what sits under More, and stops at the ends. It never starts on a tile that slides or on a chart.
// Driven as a person drives it, with a pointer; what is read back is the dock's current button, the setting and the pane on screen.
import {test, expect, chromiumOnly, phoneOnly, type House} from './fixtures';
import {FULL_CFG} from './houses';

test.use({houseOpts: {cfg: FULL_CFG}, hasTouch: true});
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

/** a finger down at (x, y), moved by (dx, dy) in steps and lifted: real touch events, which the browser may take as a pan (CDP, as a device sends them) */
const touchDrag = async (house: House, x: number, y: number, dx: number, dy = 0) => {
  chromiumOnly('a finger is sent as real touch events through CDP, which only Chromium has');
  const cdp = await house.page.context().newCDPSession(house.page);
  const send = (type: string, px?: number, py?: number) =>
    cdp.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: px === undefined ? [] : [{x: px, y: py!}],
    });
  await send('touchStart', x, y);
  for (let i = 1; i <= 10; i++) await send('touchMove', x + (dx * i) / 10, y + (dy * i) / 10);
  await send('touchEnd');
  await cdp.detach();
};

/** a swipe starting on the pane's ground: its header's empty end, or on a page with no pane header (Home, and the dashboards with a bar: a closed sheet's own header is not on screen), the pane's edge */
const swipe = async (house: House, key: string, dx: number, dy = 0) => {
  const header = house.root().locator(`#pane-${key} hp-pane-header:visible`).first();
  if (await header.count()) {
    const box = (await header.boundingBox())!;
    // the header's title is at its start: the swipe starts at its middle, and goes the way it asks
    await drag(house, box.x + box.width / 2 + (dx < 0 ? 40 : -40), box.y + box.height / 2, dx, dy);
    return;
  }
  // a dashboard's ground is its bar, in the empty space between its name and its buttons (the cards under it are tiles and charts, which a swipe does not start on)
  const bar = house.root().locator(`#pane-${key} hp-header-bar`).first();
  if (await bar.count()) {
    const box = (await bar.boundingBox())!;
    await drag(house, box.x + box.width / 2 + (dx < 0 ? 40 : -40), box.y + 28, dx, dy);
    return;
  }
  const box = (await house.root().locator(`#pane-${key}`).boundingBox())!;
  await drag(house, dx < 0 ? box.x + box.width - 2 : box.x + 8, 420, dx, dy);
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

test('the swipe walks the bar and then what sits under More, and stops at the last row', async ({house}) => {
  for (const key of ['lights', 'climate', 'car', 'weather']) {
    await swipe(house, key === 'lights' ? 'home' : previous(key), -120);
    await expect(house.root().locator(`#pane-${key}`)).toBeVisible();
  }
  // Weather is under More: the More button is the dock's current one
  await expect(house.root().locator('#moretab')).toHaveAttribute('aria-selected', 'true');
  // to the end of the rows, then one more that does nothing
  for (const key of ['energy', 'review', 'air', 'media', 'cams', 'network', 'auto']) {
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

const ROWS = [
  'home',
  'lights',
  'climate',
  'car',
  'weather',
  'energy',
  'review',
  'air',
  'media',
  'cams',
  'network',
  'auto',
];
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
  // Air is a dashboard (Dashboards 9): its charts are in the sheets its cards open, the history first; the outside card's sheet leads with the outdoor chart
  await house.root().locator('#pane-air hp-air-item[data-key="air:outside"] hp-chart-card button.tap').click();
  const chart = house.root().locator('#pane-air hp-chart .apexcharts-canvas').first();
  await expect(chart).toBeVisible();
  await chart.scrollIntoViewIfNeeded();
  const box = (await chart.boundingBox())!;
  await drag(house, box.x + box.width * 0.8, box.y + box.height / 2, -box.width * 0.6);
  await expect(house.root().locator('#pane-air')).toBeVisible();
  await expect(chart).toBeVisible();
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

test('a finger’s swipe works: the browser leaves the sideways move to the panes', async ({house}) => {
  const box = (await house.root().locator('#pane-home').boundingBox())!;
  await touchDrag(house, box.x + box.width - 2, 420, -120);
  await expect(tabButton(house, 'lights')).toHaveAttribute('aria-selected', 'true');
  expect(await stored(house)).toBe('lights');
  // the bar's ground, as `swipe` finds it: its first line, between the name and the buttons (on a phone the chips are a second line, a sideways scroller of their own)
  const lights = (await house.root().locator('#pane-lights hp-header-bar').first().boundingBox())!;
  await touchDrag(house, lights.x + lights.width / 2 - 40, lights.y + 28, 120);
  await expect(tabButton(house, 'home')).toHaveAttribute('aria-selected', 'true');
});

test('a finger’s slide in a sideways scroller scrolls it and does not change the section', async ({house}) => {
  const scroller = house.root().locator('#pane-home .hscenes');
  await scroller.scrollIntoViewIfNeeded();
  const box = (await scroller.boundingBox())!;
  await touchDrag(house, box.x + box.width - 30, box.y + box.height / 2, -150);
  await expect.poll(() => scroller.evaluate(el => el.scrollLeft)).toBeGreaterThan(0);
  await expect(tabButton(house, 'home')).toHaveAttribute('aria-selected', 'true');
});

test('a swipe starting within 20 px of the left edge is the browser’s back gesture and does nothing', async ({
  house,
}) => {
  await touchDrag(house, 10, 420, 150);
  await touchDrag(house, 10, 420, -150);
  await expect(tabButton(house, 'home')).toHaveAttribute('aria-selected', 'true');
});

test('focus inside the pane that goes follows to the new pane; focus elsewhere stays', async ({house}) => {
  const box = (await house.root().locator('#pane-home').boundingBox())!;
  await house.root().locator('#pane-home button').first().focus();
  await touchDrag(house, box.x + box.width - 2, 420, -120);
  await expect(tabButton(house, 'lights')).toHaveAttribute('aria-selected', 'true');
  await expect(house.root().locator('#pane-lights')).toBeFocused();
  // focus on the dock stays where it is
  await tabButton(house, 'lights').focus();
  const lights = (await house.root().locator('#pane-lights hp-header-bar').first().boundingBox())!;
  await touchDrag(house, lights.x + lights.width / 2 + 40, lights.y + 28, -120);
  await expect(tabButton(house, 'climate')).toHaveAttribute('aria-selected', 'true');
  await expect(tabButton(house, 'lights')).toBeFocused();
});
