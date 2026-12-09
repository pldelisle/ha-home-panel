// The Network sheets that chart a history (spec 27, Network 15): the Internet detail, a sheet over the screen on a tablet and on a phone alike that the Internet card opens: the response time, the speed and the speed tests over a day, a week, a month and a year,
// with the range tabs in its header; and the card's own 24-hour sparkline. What a person reads, and what the sheet costs: the chart library is fetched once, one statistics read for each opening and range, none on a reopening within the cache's fifteen minutes.
// The switch sheet is in network.spec.ts. Spec: docs/specs/27-network.md, "The elements"; ADR 0028 for the cache.
import AxeBuilder from '@axe-core/playwright';
import {test, expect, type House} from './fixtures';
import {FULL_CFG, KEEP_ENGLISH_NAMES} from './houses';

test.use({houseOpts: {cfg: FULL_CFG}});

const STATISTICS = 'recorder/statistics_during_period';
const HISTORY = 'history/history_during_period';
const CARD = 'hp-internet-card[data-key="network:internet"]';
const card = (house: House) => house.root().locator(CARD);
const tap = (house: House) => card(house).locator('button.tap');
const detail = (house: House) => house.root().locator('hp-internet-detail');
const sheet = (house: House) => detail(house).locator('hp-sheet');
const tab = (house: House, name: string) => detail(house).getByRole('tab', {name});
const titles = (house: House) => detail(house).locator('.inner h3');

// the statistics reads that name the line's speed: the sheet's (the card's sparkline asks for the response time alone)
const sheetReads = async (house: House) =>
  (await house.asked(STATISTICS)).filter(m => (m.statistic_ids as string[]).includes('sensor.network_download'));
const periods = async (house: House) => (await sheetReads(house)).map(m => m.period);
const testReads = async (house: House) =>
  (await house.asked(HISTORY)).filter(m => (m.entity_ids as string[]).includes('sensor.network_speedtest_download'));

const open = async (house: House) => {
  await house.tab('network');
  await expect(card(house).locator('.status')).toHaveText('Online');
  await tap(house).click();
  await expect(sheet(house)).toHaveAttribute('open', '');
};

test.describe('the Internet detail', () => {
  test('the Internet card opens a sheet over the screen: its state, the range tabs and the three charts, the day first', async ({
    house,
  }) => {
    await open(house);
    await expect(sheet(house).locator('h2')).toHaveText('Internet');
    await expect(sheet(house).locator('> [slot="sub"]')).toHaveText('Online');
    await expect(detail(house).getByRole('tablist')).toBeVisible();
    await expect(tab(house, 'Day')).toHaveAttribute('aria-selected', 'true');
    await expect(titles(house)).toHaveText([
      'Response time, last 24 hours',
      'Speed, last 24 hours',
      'Speed tests, last 24 hours',
    ]);
    await expect(detail(house).locator('hp-chart')).toHaveCount(3);
    await expect(detail(house).getByRole('img', {name: /^Speed tests, last 24 hours\./})).toBeVisible();
    // the sheet is over the screen: it covers the page, on a tablet as on a phone
    const [box, view] = [await sheet(house).locator('.sheet').boundingBox(), house.page.viewportSize()!];
    expect(box!.width).toBeGreaterThan(view.width / 2);
  });

  test('says what each chart draws, and the speed tests carry the plan’s dashed lines', async ({house}) => {
    await open(house);
    const captions = detail(house).locator('.inner > p:not(.loading)');
    await expect(captions).toHaveText([
      'The quickest answer of the internet checks. Lower is better.',
      'What the line carried, on average. It shows how busy the internet was, not the most it can do.',
      "One point for each speed test. The dashed lines are the plan's speed.",
    ]);
    await expect(detail(house).locator('[data-chart="speed"] .legend span')).toHaveText(['Download', 'Upload']);
  });

  test('the page itself holds no chart, and a closed sheet holds nothing', async ({house}) => {
    await house.tab('network');
    await expect(card(house).locator('svg.spark')).toBeVisible();
    await expect(house.root().locator('hp-chart')).toHaveCount(0);
    expect(house.chunksWith('ApexCharts'), 'the library is not fetched by the page').toHaveLength(0);
    await tap(house).click();
    await expect(detail(house).locator('hp-chart')).toHaveCount(3);
    await house.page.keyboard.press('Escape');
    await expect(sheet(house)).toHaveCount(0);
    await expect(house.root().locator('hp-chart')).toHaveCount(0);
  });

  test('the chart library is fetched once, and one statistics read is made for the opening: none for a reopening within the cache’s time', async ({
    house,
  }) => {
    await open(house);
    await expect(detail(house).locator('hp-chart')).toHaveCount(3);
    await expect.poll(() => house.chunksWith('ApexCharts'), 'the chart library').toHaveLength(1);
    expect(await periods(house)).toEqual(['5minute']);
    expect(await testReads(house), 'the speed tests are the state history, read once').toHaveLength(1);
    await house.page.keyboard.press('Escape');
    await expect(sheet(house)).toHaveCount(0);
    await tap(house).click();
    await expect(detail(house).locator('hp-chart')).toHaveCount(3);
    expect(await periods(house), 'a reopening is the cache').toEqual(['5minute']);
    expect(await testReads(house)).toHaveLength(1);
    expect(house.chunksWith('ApexCharts'), 'the library once for the visit').toHaveLength(1);
  });

  test('another range is one read of its own, and a range seen before is the cache', async ({house}) => {
    await open(house);
    await expect(detail(house).locator('hp-chart')).toHaveCount(3);
    await tab(house, 'Week').click();
    await expect(titles(house).first()).toHaveText('Response time, last 7 days');
    await expect.poll(() => periods(house)).toEqual(['5minute', 'hour']);
    await tab(house, 'Year').click();
    await expect(titles(house).first()).toHaveText('Response time, last 12 months');
    await expect.poll(() => periods(house)).toEqual(['5minute', 'hour', 'day']);
    await tab(house, 'Day').click();
    await expect(titles(house).first()).toHaveText('Response time, last 24 hours');
    await expect(detail(house).locator('hp-chart')).toHaveCount(3);
    expect(await periods(house), 'the day again is the cache').toEqual(['5minute', 'hour', 'day']);
    await expect(tab(house, 'Day')).toHaveAttribute('aria-selected', 'true');
  });

  test('the range chosen is kept for the next opening', async ({house}) => {
    await open(house);
    await tab(house, 'Month').click();
    await expect(titles(house).first()).toHaveText('Response time, last 30 days');
    await house.page.keyboard.press('Escape');
    await tap(house).click();
    await expect(tab(house, 'Month')).toHaveAttribute('aria-selected', 'true');
    await expect(titles(house).first()).toHaveText('Response time, last 30 days');
  });

  test('Escape closes the sheet and the focus goes back to the card’s button; so does the Close button', async ({
    house,
  }) => {
    await house.tab('network');
    await tap(house).focus();
    await house.page.keyboard.press('Enter');
    await expect(sheet(house)).toHaveAttribute('open', '');
    await house.page.keyboard.press('Escape');
    await expect(sheet(house)).toHaveCount(0);
    await expect(tap(house)).toBeFocused();
    await tap(house).click();
    await detail(house).getByRole('button', {name: 'Close'}).click();
    await expect(sheet(house)).toHaveCount(0);
    await expect(tap(house)).toBeFocused();
  });

  test('the card’s sparkline is the day’s response time, read for the card once, with its own sentence', async ({
    house,
  }) => {
    await house.tab('network');
    const spark = card(house).locator('svg.spark');
    await expect(spark).toBeVisible();
    await expect(spark).toHaveAttribute('aria-label', /^Response time over the last 24 hours, from \d+ ms to \d+ ms$/);
    const cards = (await house.asked(STATISTICS)).filter(m =>
      (m.statistic_ids as string[]).includes('sensor.network_rtt_cloudflare'),
    );
    expect(cards.map(m => [m.period, m.statistic_ids])).toEqual([
      ['5minute', ['sensor.network_rtt_cloudflare', 'sensor.network_rtt_google']],
    ]);
    expect(await sheetReads(house), 'the sheet has not been opened').toHaveLength(0);
  });

  test('a recorder that is down says so in the sheet, and the card goes without a sparkline', async ({house}) => {
    await house.page.evaluate(() => window.house.failStatistics('all'));
    await open(house);
    await expect(detail(house).locator('.inner p')).toHaveText('History is not available right now.');
    await expect(detail(house).locator('hp-chart')).toHaveCount(0);
    await house.page.keyboard.press('Escape');
    await expect(card(house).locator('svg.spark')).toHaveCount(0);
    // the failure is logged, once for the card's read and once for the sheet's, and the fixture would fail on it
    expect(house.errors.length).toBeGreaterThan(0);
    for (const error of house.errors) expect(error).toContain('home-panel network internet history');
    house.errors.length = 0;
  });

  test('has no serious or critical accessibility finding', async ({house}) => {
    await open(house);
    await expect(detail(house).locator('hp-chart')).toHaveCount(3);
    await expect(detail(house).locator('.apexcharts-svg').first()).toBeVisible();
    const {violations} = await new AxeBuilder({page: house.page}).include('home-panel').analyze();
    expect(violations.filter(v => v.impact === 'serious' || v.impact === 'critical').map(v => v.id)).toEqual([]);
  });
});

test.describe('in French', () => {
  test.use({houseOpts: {cfg: {...FULL_CFG, names: KEEP_ENGLISH_NAMES}, lang: 'fr'}});

  test('the sheet, its tabs, its charts and the sparkline are in French from the first paint', async ({house}) => {
    await house.tab('network');
    await expect(card(house).locator('svg.spark')).toHaveAttribute(
      'aria-label',
      /^Temps de réponse des dernières 24 heures, de \d+\u00a0ms à \d+\u00a0ms$/,
    );
    await expect(tap(house)).toHaveAccessibleName('Historique d’Internet');
    await tap(house).click();
    await expect(sheet(house).locator('h2')).toHaveText('Internet');
    await expect(detail(house).getByRole('tablist')).toBeVisible();
    await expect(tab(house, 'Jour')).toHaveAttribute('aria-selected', 'true');
    await expect(titles(house)).toHaveText([
      'Temps de réponse, dernières 24 heures',
      'Vitesse, dernières 24 heures',
      'Tests de vitesse, dernières 24 heures',
    ]);
    await tab(house, 'Semaine').click();
    await expect(titles(house).first()).toHaveText('Temps de réponse, 7 derniers jours');
  });
});
