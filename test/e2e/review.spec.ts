// The Review tab (spec 45, Review 7): a bar (`<hp-header-bar>`, the page's one h1) with the period as its sub-line, a period stepper and the Month choice, then the page grid of `<hp-review-item>`s: the cover and the electricity card,
// whose tap opens the electricity sheet (`<hp-review-pane>`: the use per day first, then every figure with its comparison). The test house's recorder reaches back two years (`longRecorder`): its grid power is 1 kW with a half-kW swing over
// the day, a tenth higher in an even year, so October 2026 used 818 kWh against 744 kWh in October 2025. The clock is 7 November 2026, so the tab opens on October.
import AxeBuilder from '@axe-core/playwright';
import {test, expect, type House} from './fixtures';
import {AFTERNOON, FULL_CFG} from './houses';

test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON, longRecorder: true}});

const page = (house: House) => house.root().locator('#pane-review hp-dashboard-pane');
const bar = (house: House) => page(house).locator('hp-header-bar');
const GRID = '#hdash-review';
const itemKeys = (house: House) =>
  house
    .root()
    .locator(`${GRID} > hp-review-item`)
    .evaluateAll(els => els.map(el => el.getAttribute('data-key')));
const itemOf = (house: House, key: string) => page(house).locator(`hp-review-item[data-key="${key}"]`);
const power = (house: House) => itemOf(house, 'review:power');
const sheet = (house: House) => house.root().locator('hp-review-pane hp-sheet');
const STATISTICS = 'recorder/statistics_during_period';

const isPhone = () => test.info().project.name === 'phone';

// the Review is under More on a phone
const open = async (house: House) => {
  if (isPhone()) {
    await house.root().locator('#moretab').click();
    await house.root().locator('#morelist hp-stat-tile[key="review"] button').click();
    await expect(house.root().locator('#pane-review')).toBeVisible();
  } else await house.tab('review');
};

test.describe('the page', () => {
  test.beforeEach(async ({house}) => {
    await open(house);
  });

  test('the bar: the name as the page’s heading, the month as its sub-line, the stepper and Month', async ({house}) => {
    await expect(bar(house).getByRole('heading', {level: 1, name: 'Review'})).toBeVisible();
    await expect(bar(house).locator('.sub')).toHaveText('October 2026');
    await expect(bar(house).locator('.period')).toHaveText('October 2026');
    await expect(bar(house).getByRole('button', {name: 'Next month'})).toBeEnabled();
    await expect(bar(house).getByRole('button', {name: 'Previous month'})).toBeEnabled();
    await expect(bar(house).locator('hp-range-tabs [role="tab"]')).toHaveText(['Month']);
    await expect(bar(house).locator('hp-range-tabs [role="tab"][aria-selected="true"]')).toHaveText('Month');
  });

  test('the cover and the electricity card, in order, with the month’s figures and its sentence', async ({house}) => {
    expect(await itemKeys(house)).toEqual(['review:cover', 'review:power']);
    const cover = itemOf(house, 'review:cover').locator('hp-hero-card');
    await expect(cover.locator('.fig')).toHaveText('October2026');
    await expect(cover.locator('.chip').first()).toContainText('818 kWh used');
    await expect(power(house).locator('.headline')).toHaveText(
      'The house used 10% more electricity than October last year',
    );
    await expect(power(house).locator('.strip .bar')).toHaveCount(13);
    await expect(power(house).locator('.strip .bar.current small')).toHaveText('Oct');
    await expect(power(house).locator('.cell .label')).toHaveText(['Used', 'From the grid', 'Base load']);
    await expect(power(house).locator('.cell').first().locator('.rv-delta')).toHaveText('+10%');
    // the card is a region named by its title, its strip in words beside it
    await expect(power(house).getByRole('region', {name: 'Electricity'})).toBeVisible();
    await expect(power(house).locator('.sr').first()).toContainText('Electricity used each month: ');
  });

  test('stepping back reads the month before, and the stepper stops at the current month', async ({house}) => {
    await bar(house).getByRole('button', {name: 'Previous month'}).click();
    await expect(bar(house).locator('.sub')).toHaveText('September 2026');
    await expect(power(house).locator('.headline')).toHaveText(
      'The house used 10% more electricity than September last year',
    );
    const asked = (await house.asked(STATISTICS)).filter(m => m.period === 'hour' && m.end_time);
    expect(asked.some(m => (m.start_time as string).startsWith('2026-09-01'))).toBe(true);
    await bar(house).getByRole('button', {name: 'Next month'}).click();
    await bar(house).getByRole('button', {name: 'Next month'}).click();
    // November, so far: the same days last year, and no month after it
    await expect(bar(house).locator('.sub')).toHaveText('1 to 7 November');
    await expect(bar(house).getByRole('button', {name: 'Next month'})).toBeDisabled();
    await expect(power(house).locator('.headline')).toHaveText(
      'The house used 10% more electricity than the same days last year',
    );
  });

  test('the electricity sheet opens on a tap, the chart first and every figure in text', async ({house}) => {
    await power(house).locator('button.tap').click();
    await expect(sheet(house).locator('hp-chart .apexcharts-canvas')).toBeVisible();
    await expect(sheet(house).locator('h3').first()).toHaveText('Use per day');
    await expect(sheet(house).locator('.figures tbody th')).toContainText(['Used', 'From the grid', 'Base load']);
    await expect(sheet(house).locator('tr[data-figure="used"] td').first()).toHaveText('818 kWh');
    await expect(sheet(house).locator('tr[data-figure="used"] td').nth(1)).toContainText('October 2025');
  });

  test('has no serious or critical accessibility finding', async ({house}) => {
    await expect(power(house).locator('.strip')).toBeVisible();
    const {violations} = await new AxeBuilder({page: house.page}).include('home-panel').analyze();
    expect(violations.filter(v => v.impact === 'serious' || v.impact === 'critical').map(v => v.id)).toEqual([]);
  });
});

test.describe('in French', () => {
  test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON, longRecorder: true, lang: 'fr'}});

  test('the bar and the sentence are French', async ({house}) => {
    await open(house);
    await expect(bar(house).getByRole('heading', {level: 1, name: 'Bilan'})).toBeVisible();
    await expect(bar(house).locator('.sub')).toHaveText('octobre 2026');
    await expect(power(house).locator('.headline')).toHaveText(
      'La maison a consommé 10 % plus d’électricité qu’en octobre l’an dernier',
    );
  });
});

// the page is the shell's: an admin arranges it as Home, and the order is saved under `review`
test('an admin moves the cover a place later, and the layout is saved under review', async ({house}) => {
  const saves = () => house.ws.filter(m => m.type === 'frontend/set_system_data');
  await open(house);
  await house.root().locator('#gear').click();
  await house.root().locator('[data-edit]').click();
  await expect(page(house)).toHaveAttribute('editing');
  const box = house.root().locator('hp-item-controls .box[data-key="review:cover"]');
  await box.locator('.menu-btn').click();
  await box.getByRole('menu').getByRole('menuitem', {name: 'Move later'}).click();
  await expect.poll(() => saves().length).toBeGreaterThan(0);
  const value = saves().at(-1)!.value as {layouts: Record<string, Record<string, {items: Array<{key: string}>}>>};
  expect(value.layouts.review[isPhone() ? 'phone' : 'tablet'].items.map(i => i.key)).toEqual([
    'review:power',
    'review:cover',
  ]);
});

test.describe('a house with no meter', () => {
  test.use({houseOpts: {house: 'bare', time: AFTERNOON}});

  test('has no Review tab', async ({house}) => {
    await expect(house.root().locator('hp-home-pane, #pane-home').first()).toBeVisible();
    await expect(house.root().locator('[data-tab="review"]:visible')).toHaveCount(0);
  });
});
