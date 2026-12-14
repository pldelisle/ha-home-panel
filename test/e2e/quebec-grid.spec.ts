// The Québec grid dashboard (spec 55): a Québec grid button in the dock after Energy and under More on a phone, shown only in a house that has the package's demand sensor. Its page is a bar ("Québec grid", who publishes the data and when its demand was
// last updated under it, and the range tabs 2 days, Week, Month and Year) over the page grid of `<hp-quebec-item>`s: the demand right now with its three pills, the year’s saying where the recorder starts, the demand chart, where the electricity comes from (the stack of the sources and the latest published hour's
// rows), the neighbours (a diverging bar for each and what comes in), the exchanges, the shape of the day and the energy used each day; the source line the licence asks for is at the foot of the page. A tap on the demand, the mix, the neighbours or the exchanges opens that chart at full size in
// a sheet with the range tabs. The house is the bare house with the package's fifteen sensors and two real days of the three feeds (test/houses/quebec-grid.mjs), the clock fixed at 2026-12-13 23:20 in the house's zone. The default house has no such sensor: no button, no row.
import AxeBuilder from '@axe-core/playwright';
import {test, expect, isPhone, tabletOnly, fontsLoaded, type House} from './fixtures';

const NOW = '2026-12-13T23:20:00-05:00';
test.use({houseOpts: {house: 'quebec-grid', time: NOW, frozen: true}});

const page = (house: House) => house.root().locator('#pane-quebec hp-dashboard-pane');
const bar = (house: House) => page(house).locator('hp-header-bar');
const GRID = '#hdash-quebec';
const itemKeys = (house: House) =>
  house
    .root()
    .locator(`${GRID} > [data-key]`)
    .evaluateAll(els => els.map(el => el.getAttribute('data-key')));
const itemOf = (house: House, part: string) => page(house).locator(`hp-quebec-item[data-key="quebec:${part}"]`);
const cardOf = (house: House, part: string) => itemOf(house, part).locator('section.qg-card');
const sheetOf = (house: House) => house.root().locator('hp-quebec-pane hp-sheet');
const ORDER = ['now', 'demand', 'mix', 'ties', 'exchanges', 'day', 'daily'].map(part => `quebec:${part}`);
const dockButton = (house: House) => house.root().locator('#rail [data-tab="quebec"]');
const moreTile = (house: House) => house.root().locator('#morelist hp-stat-tile[key="quebec"]');

test.describe('a house with the Québec grid package', () => {
  test.beforeEach(({house}) => house.tab('quebec'));

  test('the bar says Québec grid as the page’s one heading, with who publishes the data and when it was last updated under it', async ({
    house,
  }) => {
    await expect(bar(house).getByRole('heading', {level: 1, name: 'Québec grid'})).toBeVisible();
    await expect(house.root().getByRole('heading', {level: 1})).toHaveCount(1);
    await expect(bar(house).locator('.sub')).toHaveText('Hydro-Québec · updated 11:00 pm');
  });

  test('the range tabs are 2 days, Week, Month and Year, with the first chosen', async ({house}) => {
    const tabs = bar(house).getByRole('tab');
    await expect(tabs).toHaveText(['2 days', 'Week', 'Month', 'Year']);
    await expect(tabs.first()).toHaveAttribute('aria-selected', 'true');
    await bar(house).getByRole('tab', {name: 'Week'}).click();
    await expect(bar(house).getByRole('tab', {name: 'Week'})).toHaveAttribute('aria-selected', 'true');
    await expect(cardOf(house, 'demand').locator('.qg-sub')).toHaveText('Last 7 days');
  });

  test('the seven cards come in the order of the spec, and the source line is at the foot of the page', async ({
    house,
  }) => {
    expect(await itemKeys(house)).toEqual(ORDER);
    await expect(page(house).getByText('Source: Hydro-Québec open data (CC BY-NC 4.0)')).toBeVisible();
  });

  test('the demand right now says the figure, how it compares with this time yesterday and three pills, the year’s saying where the recorder starts', async ({
    house,
  }) => {
    const card = cardOf(house, 'now');
    await expect(card.locator('.qg-big')).toHaveText('21,271');
    await expect(card.locator('.qg-line')).toHaveText(
      /^at\s11:00\spm · [\d,]+\sMW\s(less|more)\sthan this time yesterday$/,
    );
    await expect(card.locator('.qg-pill-label')).toHaveText([
      'Last hour average',
      'Peak this month',
      'Peak since Oct 15',
    ]);
  });

  test('where it comes from says the latest hour’s total and a row for each source, with its share', async ({
    house,
  }) => {
    const card = cardOf(house, 'mix');
    await expect(card.locator('.qg-big')).toHaveText('23,433');
    await expect(card.locator('.qg-mix-side .qg-line')).toHaveText('MW produced at 7:30 pm');
    await expect(card.locator('.qg-row-name')).toHaveText(['Hydro', 'Wind', 'Solar', 'Thermal', 'Other renewables']);
    await expect(card.locator('.qg-row-mw').first()).toHaveText('20,164 MW');
  });

  test('the neighbours say the net and each neighbour’s side, and New Brunswick has no data', async ({house}) => {
    const card = cardOf(house, 'ties');
    await expect(card.locator('.qg-big')).toHaveText('2,143 MW');
    await expect(card.locator('.qg-line').first()).toHaveText('coming into Québec');
    await expect(card.locator('.qg-tie-name')).toHaveText(['New England', 'New York', 'Ontario', 'New Brunswick']);
    await expect(card.locator('.qg-tie-text')).toHaveText(['out 136', 'in 1,000', 'in 1,279', 'no data']);
    await expect(card.locator('.qg-stack i')).toHaveCount(5);
  });

  test('a chart is drawn in the demand card, with its legend and the outside temperature', async ({house}) => {
    const card = cardOf(house, 'demand');
    await expect(card.locator('hp-quebec-chart svg[role="img"]')).toBeVisible();
    await expect(card.locator('hp-quebec-chart .qg-legend li')).toHaveText([
      'Every 15 min',
      'Peak this month',
      'Outside',
    ]);
    await expect(card.locator('hp-quebec-chart svg')).toHaveAttribute(
      'aria-label',
      /^Demand, Last 48 hours: 21,271\sMW to [\d,]+\sMW$/,
    );
  });

  test('a tap on the demand card opens its chart in a sheet with the range tabs; Close closes it and the focus returns', async ({
    house,
  }) => {
    await fontsLoaded(house);
    const tap = cardOf(house, 'demand').locator('button.qg-tap');
    await tap.click();
    const sheet = sheetOf(house);
    await expect(sheet.getByRole('dialog')).toBeVisible();
    await expect(sheet.getByRole('heading', {name: 'Demand'})).toBeVisible();
    await expect(sheet.locator('hp-quebec-chart svg[role="img"]')).toBeVisible();
    await sheet.getByRole('tab', {name: 'Month'}).click();
    // the sheet's tab is the page's range: the bar follows
    await expect(bar(house).getByRole('tab', {name: 'Month'})).toHaveAttribute('aria-selected', 'true');
    await sheet.getByRole('button', {name: 'Close'}).click();
    await expect(sheet.getByRole('dialog')).toHaveCount(0);
    await expect(tap).toBeFocused();
  });

  test('the Neighbours card opens the exchanges over the range, and the mix card its stack', async ({house}) => {
    await cardOf(house, 'ties').locator('button.qg-tap').click();
    await expect(sheetOf(house).getByRole('heading', {name: 'Exchanges'})).toBeVisible();
    await sheetOf(house).getByRole('button', {name: 'Close'}).click();
    await cardOf(house, 'mix').locator('button.qg-tap').click();
    await expect(sheetOf(house).getByRole('heading', {name: 'Where it comes from'})).toBeVisible();
    await expect(sheetOf(house).locator('.qg-legend li')).toHaveText([
      'Hydro',
      'Wind',
      'Solar',
      'Thermal',
      'Other renewables',
    ]);
  });

  test('the shape of the day and the energy used each day open nothing', async ({house}) => {
    await expect(cardOf(house, 'day').locator('button')).toHaveCount(0);
    await expect(cardOf(house, 'daily').locator('button')).toHaveCount(0);
  });

  test('the page has no serious or critical accessibility finding, with its sheet open or not', async ({house}) => {
    await fontsLoaded(house);
    await expect(cardOf(house, 'day').locator('hp-quebec-chart svg[role="img"]')).toBeVisible();
    const scan = async () =>
      (await new AxeBuilder({page: house.page}).include('home-panel').analyze()).violations.filter(v =>
        ['serious', 'critical'].includes(v.impact ?? ''),
      );
    expect((await scan()).map(v => `${v.id}: ${v.help}`)).toEqual([]);
    await cardOf(house, 'exchanges').locator('button.qg-tap').click();
    await expect(sheetOf(house).getByRole('dialog')).toBeVisible();
    expect((await scan()).map(v => `${v.id}: ${v.help}`)).toEqual([]);
  });

  test('the dock has the button after Energy, and a phone has it under More', async ({house}) => {
    if (isPhone(house)) {
      await house.root().locator('#moretab').click();
      // the More word is the demand now
      await expect(moreTile(house).locator('small')).toHaveText('21,271 MW');
      return;
    }
    tabletOnly();
    await expect(dockButton(house)).toBeVisible();
    const tabs = await house
      .root()
      .locator('#rail [data-tab]')
      .evaluateAll(els => els.map(el => (el as HTMLElement).dataset['tab']));
    expect(tabs.indexOf('quebec')).toBe(tabs.indexOf('energy') + 1);
  });
});

test.describe('a house without the package’s sensors', () => {
  test.use({houseOpts: {house: 'bare'}});

  test('has no Québec grid button, no row under More and no pane', async ({house}) => {
    // the registry draws a button for every subject and hides the ones the house does not have
    await expect(dockButton(house)).toBeHidden();
    await expect(house.root().locator('#pane-quebec')).toBeHidden();
    if (isPhone(house)) {
      await house.root().locator('#moretab').click();
      await expect(moreTile(house)).toHaveCount(0);
    }
  });
});
