// The Weather sheets by day (spec 15): a card opens its sheet, the day strip changes the day, the Actual / Feels like toggle and the Conditions card's mode switch the chart, a daily row opens the sheet on its day, and the chart's scrub has its keys. The sheet is
// `<hp-weather-sheet>`; its figures are tested as data in test/unit/features/weather/sheet-data.test.ts, so this file proves what a person does: the tablist of days, the slider of the chart and the segmented toggle. Spec: docs/specs/15-weather.md, "The elements".
import {test, expect, type House} from './fixtures';
import {AFTERNOON, FULL_CFG} from './houses';

test.use({houseOpts: {cfg: FULL_CFG, time: '2026-11-07T17:00:00Z', frozen: true}});

const GRID = '#hdash-weather';
const itemOf = (house: House, key: string) => house.root().locator(`${GRID} > [data-key="${key}"]`);
const sheet = (house: House) => house.root().locator('hp-weather-sheet');
const dayTab = (house: House, day: string) => sheet(house).locator(`[role="tab"][data-day="${day}"]`);

const forecastDays = ['2026-11-07', '2026-11-08', '2026-11-09', '2026-11-10', '2026-11-11'].map((day, i) => ({
  datetime: `${day}T17:00:00Z`,
  condition: 'cloudy',
  temperature: 8 + i,
  templow: i - 2,
}));
const forecastHours = Array.from({length: 72}, (_, i) => ({
  datetime: new Date(Date.parse('2026-11-07T05:00:00Z') + i * 36e5).toISOString(),
  condition: 'cloudy',
  temperature: 5 + (i % 24) / 3,
  apparent_temperature: 3 + (i % 24) / 3,
  precipitation_probability: (i % 24) * 3,
  wind_speed: 12 + (i % 24),
}));

async function openWeather(house: House) {
  if (test.info().project.name.startsWith('phone')) {
    await house.root().locator('#moretab').click();
    await house.root().locator('#morelist hp-stat-tile[key="weather"] button').click();
  } else await house.tab('weather');
  await expect(itemOf(house, 'weather:hero')).toBeVisible();
}

async function goToWeather(house: House) {
  await openWeather(house);
  await house.page.evaluate(
    ([days, hours]) => {
      window.house.forecast('daily', days);
      window.house.forecast('hourly', hours);
    },
    [forecastDays, forecastHours] as const,
  );
}

test('a card opens its sheet: the figure, its word, a chart and the facts, under the day strip', async ({house}) => {
  await goToWeather(house);
  await itemOf(house, 'weather:figure:wind').locator('.tap').click();
  await expect(sheet(house).locator('hp-sheet h2')).toHaveText('Wind');
  await expect(sheet(house).getByRole('tablist', {name: 'Days'})).toBeVisible();
  await expect(sheet(house).locator('.head .fig')).not.toHaveText('');
  await expect(sheet(house).getByRole('slider').first()).toBeVisible();
  await expect(sheet(house).locator('.facts dt').first()).toBeVisible();
});

test('the day strip changes the day: a tab, the arrows and the keys', async ({house}) => {
  await goToWeather(house);
  await itemOf(house, 'weather:hero').locator('button.tap').click();
  await expect(dayTab(house, '2026-11-07')).toHaveAttribute('aria-selected', 'true');
  await expect(sheet(house).locator('.date')).toHaveText('Saturday, November 7');
  await dayTab(house, '2026-11-09').click();
  await expect(dayTab(house, '2026-11-09')).toHaveAttribute('aria-selected', 'true');
  await expect(sheet(house).locator('.date')).toHaveText('Monday, November 9');
  await sheet(house).getByRole('button', {name: 'Next day'}).click();
  await expect(sheet(house).locator('.date')).toHaveText('Tuesday, November 10');
  await sheet(house).getByRole('button', {name: 'Previous day'}).click();
  await expect(sheet(house).locator('.date')).toHaveText('Monday, November 9');
  await dayTab(house, '2026-11-09').focus();
  await house.page.keyboard.press('ArrowRight');
  await expect(dayTab(house, '2026-11-10')).toHaveAttribute('aria-selected', 'true');
});

test('the Actual and Feels like toggle switches the temperature chart and its sentence', async ({house}) => {
  await goToWeather(house);
  await itemOf(house, 'weather:hero').locator('button.tap').click();
  const card = sheet(house).locator('.chart-card').first();
  const toggle = card.locator('hp-seg');
  const before = await card.locator('.explain').innerText();
  await expect(toggle.getByRole('radio', {name: 'Actual'})).toBeChecked();
  await toggle.getByRole('radio', {name: 'Feels like'}).click();
  await expect(toggle.getByRole('radio', {name: 'Feels like'})).toBeChecked();
  await expect(card.locator('.explain')).not.toHaveText(before);
});

test('the Conditions card’s mode opens the sheet on the matching chart', async ({house}) => {
  await goToWeather(house);
  const hours = itemOf(house, 'weather:hours');
  await hours.locator('.mode').nth(2).click();
  // a finger lands on the hours, which lie over the card's tap (so they scroll on a narrow card) and open the same sheet
  await hours.locator('.hcols').click();
  await expect(sheet(house).locator('.chart-card[data-focus] h3')).toHaveText('Wind (km/h)');
});

test('a row of the daily list opens the sheet on that day', async ({house}) => {
  await goToWeather(house);
  await expect(itemOf(house, 'weather:days').locator('.drow')).toHaveCount(5);
  await itemOf(house, 'weather:days').locator('.dtap').nth(2).click();
  await expect(sheet(house).locator('hp-sheet h2')).toHaveText('Conditions');
  await expect(dayTab(house, '2026-11-09')).toHaveAttribute('aria-selected', 'true');
});

test('the chart’s scrub has its keys: an hour, six hours, the ends', async ({house}) => {
  await goToWeather(house);
  await itemOf(house, 'weather:hero').locator('button.tap').click();
  const slider = sheet(house).locator('.chart-card').first().getByRole('slider');
  const readout = sheet(house).locator('.chart-card').first().locator('.readout .at');
  await slider.focus();
  await house.page.keyboard.press('Home');
  await expect(readout).toHaveText('12:00 am');
  await house.page.keyboard.press('ArrowRight');
  await expect(readout).toHaveText('1:00 am');
  await house.page.keyboard.press('PageUp');
  await expect(readout).toHaveText('7:00 am');
  await house.page.keyboard.press('End');
  await expect(readout).toHaveText('11:00 pm');
});

test('the Sun sheet lists the light, and the Moon sheet scrubs the ruler by keys and pages the calendar', async ({
  house,
}) => {
  await goToWeather(house);
  await itemOf(house, 'weather:sun').locator('button.tap').click();
  await expect(sheet(house).locator('[data-row]')).toHaveText([
    /First light/,
    /Sunrise today/,
    /Sunset today/,
    /Last light/,
    /Total daylight/,
  ]);
  await expect(sheet(house).getByText(/Longest daylight/)).toBeVisible();
  await house.page.keyboard.press('Escape');
  await itemOf(house, 'weather:moon').locator('button.tap').click();
  const ruler = sheet(house).getByRole('slider').first();
  const moment = sheet(house).locator('.moonhead .sub');
  const was = await moment.innerText();
  await ruler.focus();
  await house.page.keyboard.press('ArrowRight');
  await expect(moment).not.toHaveText(was);
  const title = sheet(house).getByRole('grid');
  await sheet(house).getByRole('button', {name: 'Next month'}).click();
  await expect(title).toHaveAttribute('aria-label', 'December 2026');
});

test.describe('a phone and a tablet alike', () => {
  test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON, frozen: true}});

  test('a sheet closes with Escape and gives the focus back to its card', async ({house}) => {
    await goToWeather(house);
    const tap = itemOf(house, 'weather:figure:hum').locator('.tap');
    await tap.click();
    await expect(sheet(house).locator('hp-sheet h2')).toHaveText('Humidity');
    await house.page.keyboard.press('Escape');
    await expect(sheet(house)).toHaveCount(0);
    await expect(tap).toBeFocused();
  });
});

// the recorder's hour that the clock is in has its row, drawn at the hour's middle: at five past midnight that is ahead of the clock, and the sheet once said "No data for this day" for today
// (and, with the house's one daily forecast, had no tomorrow) until half past; the clock is pinned at each end of the day, and no hourly forecast is delivered, so the hours are the recorder's
for (const [name, time, today, tomorrow] of [
  ['just after midnight', '2026-12-06T00:05:00-05:00', '2026-12-06', '2026-12-07'],
  ['just before the next midnight', '2026-12-06T23:55:00-05:00', '2026-12-06', '2026-12-07'],
] as const) {
  test.describe(`the Conditions sheet ${name}`, () => {
    test.use({houseOpts: {cfg: FULL_CFG, time, frozen: true, forecast: true}});

    test('draws today’s charts, with tomorrow in the strip', async ({house}) => {
      await openWeather(house);
      await itemOf(house, 'weather:hero').locator('button.tap').click();
      await expect(dayTab(house, today)).toHaveAttribute('aria-selected', 'true');
      await expect(dayTab(house, tomorrow)).toBeVisible();
      await expect(sheet(house).locator('.chart-card svg').first()).toBeVisible();
      await expect(sheet(house).getByText('No data for this day')).toHaveCount(0);
      await dayTab(house, tomorrow).click();
      await expect(dayTab(house, tomorrow)).toHaveAttribute('aria-selected', 'true');
    });
  });
}
