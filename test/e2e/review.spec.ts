// The Review tab (spec 45, Reviews 7 to 13): a bar (`<hp-header-bar>`, the page's one h1) with the period as its sub-line, a period stepper and the Month choice, then the page grid of `<hp-review-item>`s: the cover, the
// electricity card, the costs and where it went, each of which opens its sheet (`<hp-review-pane>`: its chart first, then every figure). The test house's recorder reaches back two years (`longRecorder`): its grid power is 1 kW with
// a half-kW swing over the day, a tenth higher in an even year, so October 2026 used 818 kWh against 744 kWh in October 2025; every other power (the rooms', the water heater's, the charger's) is a twentieth of it. The house is priced
// by a tariff in the settings, 10¢ a kWh and 50¢ a day. The clock is 7 November 2026, so the tab opens on October.
import AxeBuilder from '@axe-core/playwright';
import {test, expect, type House} from './fixtures';
import {AFTERNOON, FULL_CFG, SOLAR_BATTERY_PREFS} from './houses';

const PRICED = {...FULL_CFG, review: {tariff: {price: 0.1, fixed_per_day: 0.5}}};
test.use({houseOpts: {cfg: PRICED, time: AFTERNOON, longRecorder: true}});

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

const isPhone = () => test.info().project.name.startsWith('phone');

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

  test('the bar: the name as the page’s heading, the month as its sub-line, the stepper, Month and Year', async ({
    house,
  }) => {
    await expect(bar(house).getByRole('heading', {level: 1, name: 'Review'})).toBeVisible();
    await expect(bar(house).locator('.sub')).toHaveText('October 2026');
    await expect(bar(house).locator('.period')).toHaveText('October 2026');
    await expect(bar(house).getByRole('button', {name: 'Next month'})).toBeEnabled();
    await expect(bar(house).getByRole('button', {name: 'Previous month'})).toBeEnabled();
    await expect(bar(house).locator('hp-range-tabs [role="tab"]')).toHaveText(['Month', 'Year']);
    await expect(bar(house).locator('hp-range-tabs [role="tab"][aria-selected="true"]')).toHaveText('Month');
  });

  test('the cover and the electricity card, in order, with the month’s figures and its sentence', async ({house}) => {
    expect(await itemKeys(house)).toEqual([
      'review:cover',
      'review:power',
      'review:costs',
      'review:devices',
      'review:rhythm',
      'review:weather',
      'review:indoor',
      'review:car',
    ]);
    const cover = itemOf(house, 'review:cover').locator('hp-hero-card');
    await expect(cover.locator('.fig')).toHaveText('October2026');
    await expect(cover.locator('.chip').first()).toContainText('818 kWh used');
    await expect(cover.locator('.chip').nth(1)).toContainText('$97 of energy');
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

  test('Year: the year so far against the same days last year, twelve months each beside last year’s; Month and Year keep the year', async ({
    house,
  }) => {
    await bar(house).locator('hp-range-tabs [role="tab"]', {hasText: 'Year'}).click();
    await expect(bar(house).locator('hp-range-tabs [role="tab"][aria-selected="true"]')).toHaveText('Year');
    await expect(bar(house).locator('.sub')).toHaveText('2026, so far');
    await expect(bar(house).getByRole('button', {name: 'Next year'})).toBeDisabled();
    // the hours' cards are a month's: the year leaves them out
    await expect
      .poll(() => itemKeys(house))
      .toEqual(['review:cover', 'review:power', 'review:costs', 'review:devices', 'review:weather', 'review:car']);
    await expect(itemOf(house, 'review:cover').locator('hp-hero-card .fig')).toHaveText('2026so far');
    await expect(power(house).locator('.headline')).toHaveText(
      'The house used 10% more electricity than the same days last year',
    );
    await expect(power(house).locator('.strip .bar')).toHaveCount(12);
    await expect(power(house).locator('.strip .bar i.before')).toHaveCount(12);
    await expect(power(house).locator('.cell .label')).toHaveText(['Used', 'From the grid']);
    await expect(power(house).locator('.sr').first()).toContainText(
      'Electricity used each month, beside last year’s: ',
    );
    // the days are read by the day, to the end of yesterday
    const days = (await house.asked(STATISTICS)).filter(m => m.period === 'day');
    expect(days.some(m => (m.start_time as string).startsWith('2025-12-31'))).toBe(true);
    await bar(house).getByRole('button', {name: 'Previous year'}).click();
    await expect(bar(house).locator('.sub')).toHaveText('2025');
    await expect(power(house).locator('.headline')).toHaveText('The house used 9% less electricity than last year');
    // back to Month: the year's last month
    await bar(house).locator('hp-range-tabs [role="tab"]', {hasText: 'Month'}).click();
    await expect(bar(house).locator('.sub')).toHaveText('December 2025');
    await bar(house).locator('hp-range-tabs [role="tab"]', {hasText: 'Year'}).click();
    await expect(bar(house).locator('.sub')).toHaveText('2025');
    const {violations} = await new AxeBuilder({page: house.page}).include('home-panel').analyze();
    expect(violations.filter(v => v.impact === 'serious' || v.impact === 'critical').map(v => v.id)).toEqual([]);
  });

  test('the car: km driven from its odometer, kWh charged at home from the charger’s power and what it cost; its sheet the km of each day', async ({
    house,
  }) => {
    // the odometer reads 40 km more each day; the charger's power is a twentieth of the house's, 0.055 kW in an even year, and each hour is priced at 10¢
    const car = itemOf(house, 'review:car');
    await car.scrollIntoViewIfNeeded();
    await expect(car.locator('.headline')).toHaveText('1,240 km driven, 40.9 kWh charged at home');
    await expect(car.locator('.cell .label')).toHaveText([
      'Driven',
      'Charged at home',
      'Per 100 km',
      'Cost of charging',
    ]);
    await expect(car.locator('.cell .value')).toHaveText(['1,240 km', '40.9 kWh', '3.3 kWh', '$4.09']);
    await expect(car.getByRole('region', {name: 'Car'})).toBeVisible();
    await car.locator('button.tap').click();
    await expect(sheet(house).locator('hp-chart .apexcharts-canvas')).toBeVisible();
    await expect(sheet(house).locator('h3')).toHaveText(['Distance per day', 'The month’s figures']);
    const {violations} = await new AxeBuilder({page: house.page}).include('home-panel').analyze();
    expect(violations.filter(v => v.impact === 'serious' || v.impact === 'critical').map(v => v.id)).toEqual([]);
  });

  test('the electricity sheet opens on a tap, the chart first and every figure in text', async ({house}) => {
    await power(house).locator('button.tap').click();
    await expect(sheet(house).locator('hp-chart .apexcharts-canvas')).toBeVisible();
    await expect(sheet(house).locator('h3').first()).toHaveText('Use per day');
    await expect(sheet(house).locator('.figures tbody th')).toContainText(['Used', 'From the grid', 'Base load']);
    await expect(sheet(house).locator('tr[data-figure="used"] td').first()).toHaveText('818 kWh');
    await expect(sheet(house).locator('tr[data-figure="used"] td').nth(1)).toContainText('October 2025');
  });

  test('the costs: the month against last year, the price of a kWh and where the prices come from; its sheet the cost per day first', async ({
    house,
  }) => {
    const costs = itemOf(house, 'review:costs');
    await expect(costs.locator('.headline')).toHaveText('Energy cost $97, $7 more than October last year');
    await expect(costs.locator('.cell .label')).toHaveText(['Total', 'Per kWh', 'Per day']);
    await expect(costs.locator('.cell .value')).toHaveText(['$97', '$0.12', '$3.14']);
    await expect(costs.locator('.rv-source')).toHaveText('From the tariff in the settings');
    await expect(costs.getByRole('region', {name: 'Energy cost'})).toBeVisible();
    await costs.locator('button.tap').click();
    await expect(sheet(house).locator('hp-chart .apexcharts-canvas')).toBeVisible();
    await expect(sheet(house).locator('h3').first()).toHaveText('Cost per day');
    await expect(sheet(house).locator('.figures tbody th')).toHaveText([
      'Bought',
      'Fixed costs',
      'Total',
      'Per kWh',
      'Per day',
    ]);
    await expect(sheet(house).locator('tr[data-figure="fixed"] td').first()).toHaveText('$15.50');
    const {violations} = await new AxeBuilder({page: house.page}).include('home-panel').analyze();
    expect(violations.filter(v => v.impact === 'serious' || v.impact === 'critical').map(v => v.id)).toEqual([]);
  });

  test('where it went: the uses as bars and everything else, their shares adding to 100 %; its sheet the uses ranked', async ({
    house,
  }) => {
    const devices = itemOf(house, 'review:devices');
    await expect(devices.locator('.headline')).toHaveText('Heating used the most, 20% of the house');
    await expect(devices.locator('.use-name')).toHaveText([
      'Heating',
      'Water heater',
      'Car charging',
      'Everything else',
    ]);
    const shares = await devices.locator('.use-fig').allTextContents();
    expect(shares.reduce((sum, text) => sum + Number(/(\d+)%/.exec(text)![1]), 0)).toBe(100);
    await expect(devices.getByRole('region', {name: 'Where it went'})).toBeVisible();
    await devices.locator('button.tap').click();
    await expect(sheet(house).locator('hp-chart .apexcharts-canvas')).toBeVisible();
    await expect(sheet(house).locator('h3').first()).toHaveText('Each use');
    await expect(sheet(house).locator('.uses tbody th')).toHaveText([
      'Heating',
      'Water heater',
      'Car charging',
      'Everything else',
    ]);
    await expect(sheet(house).locator('tr[data-use="heat"] td').nth(3)).toHaveText('+10%');
  });

  test('the day’s rhythm: the month’s hours as a curve, the busiest hour marked and worded; its sheet beside September, dashed', async ({
    house,
  }) => {
    // the house's power peaks at noon UTC, 8 a.m. in Toronto in October
    const card = itemOf(house, 'review:rhythm').locator('hp-chart-card');
    await card.scrollIntoViewIfNeeded();
    await expect(card.locator('.sub')).toHaveText('Busiest around 8 am');
    await expect(card.locator('.now')).toHaveCount(1);
    await expect(itemOf(house, 'review:rhythm').getByRole('region', {name: 'Daily rhythm'})).toBeVisible();
    await expect(card.locator('button.tap')).toHaveAttribute(
      'aria-label',
      /Lowest 550\sW at 8\spm, highest 1\.6\skW at 8\sam/,
    );
    await card.locator('button.tap').click();
    await expect(sheet(house).locator('hp-chart .apexcharts-canvas')).toBeVisible();
    await expect(sheet(house).locator('h3').first()).toHaveText('Average power by hour of day');
    // the month before is read for the sheet and drawn beside it
    await expect(sheet(house).locator('table.sr thead th')).toHaveText(['Hour', 'October 2026', 'September 2026']);
    await expect(sheet(house).locator('.figures tbody th')).toHaveText(['Busiest hour', 'Highest hour from the grid']);
    await expect(sheet(house).locator('tr[data-figure="busiest"] td')).toHaveText('1.6 kW around 8 am');
  });

  test('indoors: the house’s median with its warmest and coolest room; its sheet every room, sorted by any column from the keyboard', async ({
    house,
  }) => {
    // each room's temperature swings a degree either way around its state (20.0, 20.4, 20.8 and 21.2 °C), the office's CO₂ up to 80 % above 640 ppm: 7 hours a day above 1000
    const indoor = itemOf(house, 'review:indoor');
    await indoor.scrollIntoViewIfNeeded();
    await expect(indoor.locator('.headline')).toHaveText(
      'A median of 20.6° inside, Garage the warmest and Living room the coolest',
    );
    await expect(indoor.locator('.cell .label')).toHaveText(['Median inside', 'Humidity', 'Warmest', 'Coolest']);
    await expect(indoor.locator('.cell .value')).toHaveText(['20.6°', '38%', 'Garage · 21.2°', 'Living room · 20.0°']);
    await expect(indoor.getByRole('region', {name: 'Indoors'})).toBeVisible();
    await expect(itemOf(house, 'review:cover').locator('hp-hero-card .chip').last()).toContainText(
      '20.6° average inside',
    );
    await indoor.locator('button.tap').click();
    const rows = sheet(house).locator('table.rooms tbody tr');
    await expect(rows).toHaveCount(4);
    await expect(sheet(house).locator('table.rooms tbody th')).toHaveText([
      'Garage',
      'Bedroom',
      'Office',
      'Living room',
    ]);
    await expect(sheet(house).locator('tr[data-room="office"] td').nth(4)).toHaveText('640 ppm');
    await expect(sheet(house).locator('tr[data-room="office"] td').nth(5)).toHaveText('217 h');
    await expect(sheet(house).locator('tr[data-room="garage"] td').nth(4)).toHaveText('—');
    const median = sheet(house).locator('th[aria-sort]').nth(1);
    await expect(median).toHaveAttribute('aria-sort', 'descending');
    // the median's button again turns the order round; the room's, then, sorts by name
    await median.locator('button').focus();
    await house.page.keyboard.press('Enter');
    await expect(median).toHaveAttribute('aria-sort', 'ascending');
    await expect(sheet(house).locator('table.rooms tbody th').first()).toHaveText('Living room');
    await sheet(house).getByRole('button', {name: 'Sort by Room'}).focus();
    await house.page.keyboard.press('Space');
    await expect(sheet(house).locator('table.rooms tbody th')).toHaveText([
      'Bedroom',
      'Garage',
      'Living room',
      'Office',
    ]);
    const {violations} = await new AxeBuilder({page: house.page}).include('home-panel').analyze();
    expect(violations.filter(v => v.impact === 'serious' || v.impact === 'critical').map(v => v.id)).toEqual([]);
  });

  test('has no serious or critical accessibility finding', async ({house}) => {
    await expect(power(house).locator('.strip')).toBeVisible();
    const {violations} = await new AxeBuilder({page: house.page}).include('home-panel').analyze();
    expect(violations.filter(v => v.impact === 'serious' || v.impact === 'critical').map(v => v.id)).toEqual([]);
  });
});

test.describe('in French', () => {
  test.use({houseOpts: {cfg: PRICED, time: AFTERNOON, longRecorder: true, lang: 'fr'}});

  test('the bar and the sentence are French', async ({house}) => {
    await open(house);
    await expect(bar(house).getByRole('heading', {level: 1, name: 'Bilan'})).toBeVisible();
    await expect(bar(house).locator('.sub')).toHaveText('octobre 2026');
    await expect(power(house).locator('.headline')).toHaveText(
      'La maison a consommé 10 % plus d’électricité qu’en octobre l’an dernier',
    );
    await expect(itemOf(house, 'review:costs').locator('.headline')).toHaveText(
      'L’énergie a coûté 97 $, 7 $ de plus qu’en octobre l’an dernier',
    );
    await expect(itemOf(house, 'review:devices').locator('.headline')).toHaveText(
      'Chauffage a consommé le plus, 20 % de la maison',
    );
  });
});

test.describe('a house with no price', () => {
  test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON, longRecorder: true}});

  test('has no costs card, and its cover says so once', async ({house}) => {
    await open(house);
    await expect(power(house).locator('.strip')).toBeVisible();
    expect(await itemKeys(house)).toEqual([
      'review:cover',
      'review:power',
      'review:devices',
      'review:rhythm',
      'review:weather',
      'review:indoor',
      'review:car',
    ]);
    await expect(itemOf(house, 'review:cover').locator('hp-hero-card .chip').nth(1)).toContainText(
      'No prices: add a tariff in the settings',
    );
  });
});

// The weather (Review 10): a Canadian house with a station in its config, whose days and normals ECCC answers (an invented station; every request is answered here, never the internet): October 2026 at 7 °C a day
// (5 to 10), 2 mm a day; October 2025 at 8 °C; the station's October normal 8.4 °C, 300 degree days and 80 mm over 1981–2010. Open-Meteo is never asked.
const STATION = '7000001';
const NORMALS: Record<number, number> = {1: 8.4, 5: 13, 8: 3.8, 32: 300, 56: 80};
const ecccReply = (url: URL) => {
  const collection = /collections\/([^/]+)\/items/.exec(url.pathname)?.[1];
  const feature = (properties: Record<string, unknown>) => ({
    type: 'Feature',
    geometry: {type: 'Point', coordinates: [-75.7, 45.4]},
    properties,
  });
  if (collection === 'climate-stations')
    return [feature({CLIMATE_IDENTIFIER: STATION, STATION_NAME: 'TEST STATION', HAS_DAILY_DATA: 'Y'})];
  if (collection === 'climate-normals')
    return Object.entries(NORMALS).flatMap(([id, value]) =>
      Array.from({length: 12}, (_, m) =>
        feature({
          NORMAL_ID: Number(id),
          MONTH: m + 1,
          VALUE: value,
          STATION_NAME: 'TEST STATION',
          PERIOD_BEGIN: 1981,
          PERIOD_END: 2010,
        }),
      ),
    );
  if (collection === 'climate-daily') {
    const [first, last] = (url.searchParams.get('datetime') ?? '/').split('/');
    const mean = first.startsWith('2025') ? 8 : 7;
    const days: unknown[] = [];
    for (let at = Date.parse(`${first}T12:00:00Z`); at <= Date.parse(`${last}T12:00:00Z`); at += 864e5)
      days.push(
        feature({
          LOCAL_DATE: `${new Date(at).toISOString().slice(0, 10)} 00:00:00`,
          MEAN_TEMPERATURE: mean,
          MIN_TEMPERATURE: mean - 2,
          MAX_TEMPERATURE: mean + 3,
          TOTAL_PRECIPITATION: 2,
        }),
      );
    return days;
  }
  return [];
};

test.describe('the weather against normal, from Environment Canada', () => {
  test.use({houseOpts: {cfg: {...PRICED, climate_station: STATION}, time: AFTERNOON, longRecorder: true}});

  test('the card, its sheet with the station named, the cover’s outside; Open-Meteo never asked', async ({house}) => {
    const openMeteo: string[] = [];
    await house.page.route(/open-meteo\.com/, r => {
      openMeteo.push(r.request().url());
      return r.abort();
    });
    await house.page.route(/^https:\/\/api\.weather\.gc\.ca\//, r =>
      r.fulfill({
        contentType: 'application/json',
        headers: {'access-control-allow-origin': '*'},
        body: JSON.stringify({type: 'FeatureCollection', features: ecccReply(new URL(r.request().url()))}),
      }),
    );
    await open(house);
    const weather = itemOf(house, 'review:weather');
    await weather.scrollIntoViewIfNeeded();
    await expect(weather.locator('.headline')).toHaveText('1.4° colder than normal');
    await expect(weather.locator('.cell .label')).toHaveText(['Average outside', 'Degree days', 'Precipitation']);
    await expect(weather.locator('.cell .value')).toHaveText(['7.0°', '341', '62.0 mm']);
    await expect(weather.locator('.rv-source')).toHaveText('Environment Canada, TEST STATION, normal 1981–2010');
    await expect(weather.getByRole('region', {name: 'Weather'})).toBeVisible();
    await expect(itemOf(house, 'review:cover').locator('hp-hero-card .chip').nth(2)).toContainText(
      '7.0° average outside',
    );
    await weather.locator('button.tap').click();
    await expect(sheet(house).locator('hp-chart .apexcharts-canvas').first()).toBeVisible();
    await expect(sheet(house).locator('h3')).toHaveText([
      'Temperature per day',
      'Precipitation per day',
      'The month’s figures',
    ]);
    await expect(sheet(house).locator('tr[data-figure="degreeDaysLastYear"] td').nth(2)).toHaveText('+10%');
    const {violations} = await new AxeBuilder({page: house.page}).include('home-panel').analyze();
    expect(violations.filter(v => v.impact === 'serious' || v.impact === 'critical').map(v => v.id)).toEqual([]);
    expect(openMeteo).toEqual([]);
  });
});

// The heat pump (Review 13): its electricity a twentieth of the house's power (40.9 kWh in October 2026, 37.2 kWh in October 2025), over the weather's degree days (341 and 310): the same per degree day
test.describe('the heat pump against the degree days', () => {
  test.use({
    houseOpts: {
      cfg: {
        ...PRICED,
        climate_station: STATION,
        review: {...PRICED.review, heat_pump: {energy: 'sensor.heater_energy'}},
      },
      time: AFTERNOON,
      longRecorder: true,
    },
  });

  test('its use per degree day against last year; its sheet the days against the degree days', async ({house}) => {
    await house.page.route(/open-meteo\.com/, r => r.abort());
    await house.page.route(/^https:\/\/api\.weather\.gc\.ca\//, r =>
      r.fulfill({
        contentType: 'application/json',
        headers: {'access-control-allow-origin': '*'},
        body: JSON.stringify({type: 'FeatureCollection', features: ecccReply(new URL(r.request().url()))}),
      }),
    );
    await open(house);
    const hp = itemOf(house, 'review:heat-pump');
    await hp.scrollIntoViewIfNeeded();
    await expect(hp.locator('.headline')).toHaveText(
      'The heat pump used about as much per degree day as October last year',
    );
    await expect(hp.locator('.cell .label')).toHaveText(['Used', 'Per degree day']);
    await expect(hp.locator('.cell .value')).toHaveText(['40.9 kWh', '0.12 kWh']);
    await expect(hp.locator('.cell').first().locator('.rv-delta')).toHaveText('+10%');
    await hp.locator('button.tap').click();
    await expect(sheet(house).locator('hp-chart .apexcharts-canvas')).toBeVisible();
    await expect(sheet(house).locator('h3')).toHaveText([
      'Electricity per day against degree days',
      'The month’s figures',
    ]);
    const {violations} = await new AxeBuilder({page: house.page}).include('home-panel').analyze();
    expect(violations.filter(v => v.impact === 'serious' || v.impact === 'critical').map(v => v.id)).toEqual([]);
  });
});

// The panels and the battery (Review 14), the water and the gas (Review 15), from an energy dashboard: panels that make 3 kW at noon and send back what is over 1 kW, a battery that takes 3 kWh a day and gives back 2.7 kWh
test.describe('an energy dashboard with solar panels, a battery, water and gas', () => {
  test.use({houseOpts: {cfg: PRICED, time: AFTERNOON, longRecorder: true, energyPrefs: SOLAR_BATTERY_PREFS}});

  test('the Solar and Battery cards and sheets; the electricity sheet stacks them', async ({house}) => {
    await open(house);
    const solar = itemOf(house, 'review:solar');
    await solar.scrollIntoViewIfNeeded();
    await expect(solar.locator('.headline')).toHaveText('The panels made 706 kWh, 46% of it used at home');
    await expect(solar.locator('.cell .value')).toHaveText(['706 kWh', '46%', '3.2 kW']);
    const battery = itemOf(house, 'review:battery');
    await battery.scrollIntoViewIfNeeded();
    await expect(battery.locator('.headline')).toHaveText('The battery gave back 83.7 kWh, 90% of what it took');
    await expect(battery.locator('.cell .value')).toHaveText(['93.0 kWh', '83.7 kWh', '90%', '−$0.93']);
    await battery.locator('button.tap').click();
    await expect(sheet(house).locator('hp-chart .apexcharts-canvas')).toBeVisible();
    await expect(sheet(house).locator('h3')).toHaveText(['Charged and discharged per day', 'The month’s figures']);
    await expect(sheet(house).locator('tr[data-figure] td.num:first-of-type')).toHaveText([
      '93.0 kWh',
      '83.7 kWh',
      '90%',
      '−$0.93',
      '24.8',
      '31 days',
      '1.2 kW',
      '1.6 kW',
    ]);
    const {violations} = await new AxeBuilder({page: house.page}).include('home-panel').analyze();
    expect(violations.filter(v => v.impact === 'serious' || v.impact === 'critical').map(v => v.id)).toEqual([]);
    // the electricity sheet stacks the panels and the battery (Review 7) and lists them
    await house.page.keyboard.press('Escape');
    await expect(sheet(house)).toHaveCount(0);
    await power(house).locator('button.tap').click();
    await expect(sheet(house).locator('hp-chart .apexcharts-canvas')).toBeVisible();
    for (const key of ['exported', 'solar', 'fromBattery', 'toBattery', 'selfSufficiency'])
      await expect(sheet(house).locator(`tr[data-figure="${key}"]`)).toBeVisible();
  });

  // Review 15: water at 20 L an hour from 06:00 to 22:00 (320 L a day), gas at 0.1 an hour whatever the weather, so no line tells heating apart
  test('the Water and Gas cards and sheets', async ({house}) => {
    await open(house);
    const water = itemOf(house, 'review:water');
    await water.scrollIntoViewIfNeeded();
    await expect(water.locator('.headline')).toHaveText('9,920 L of water, about as much as October last year');
    await expect(water.locator('.cell .label')).toHaveText(['Used', 'Per day']);
    await expect(water.locator('.cell .value')).toHaveText(['9,920 L', '320 L']);
    await water.locator('button.tap').click();
    await expect(sheet(house).locator('hp-chart .apexcharts-canvas')).toBeVisible();
    await expect(sheet(house).locator('h3')).toHaveText(['Water per day', 'The month’s figures']);
    await house.page.keyboard.press('Escape');
    await expect(sheet(house)).toHaveCount(0);
    const gas = itemOf(house, 'review:gas');
    await gas.scrollIntoViewIfNeeded();
    await expect(gas.locator('.headline')).toHaveText('74.4 of gas, about as much as October last year');
    await expect(gas.locator('.cell .label')).toHaveText(['Used', 'Per degree day']);
    await expect(gas.locator('.rv-source')).toHaveText("Heating and hot water can't be told apart this month");
    await gas.locator('button.tap').click();
    await expect(sheet(house).locator('hp-chart .apexcharts-canvas')).toBeVisible();
    await expect(sheet(house).locator('h3')).toHaveText(['Gas per day against degree days', 'The month’s figures']);
    await expect(sheet(house).locator('.rv-note')).toHaveText("Heating and hot water can't be told apart this month");
    const {violations} = await new AxeBuilder({page: house.page}).include('home-panel').analyze();
    expect(violations.filter(v => v.impact === 'serious' || v.impact === 'critical').map(v => v.id)).toEqual([]);
  });
});

// Review 16: the household's own figures, on the invented panels' power (3 kW at noon, so above 2 kW once a day) and the battery's charge, and a sensor that keeps no statistics
const FIGURES = [
  {name: 'Sunny spells', statistic: 'sensor.review_solar_power', how: 'runs', threshold: 2, icon: 'lsun'},
  {name: 'Battery charge', statistic: 'sensor.review_battery_soc', how: 'mean'},
  {name: 'Office CO₂', statistic: 'sensor.office_purifier_co2', how: 'max'},
];
test.describe('the household’s own figures', () => {
  test.use({
    houseOpts: {
      cfg: {...PRICED, review: {...PRICED.review, figures: FIGURES}},
      time: AFTERNOON,
      longRecorder: true,
      energyPrefs: SOLAR_BATTERY_PREFS,
    },
  });

  test('each figure is a card with its sentence, and opens its sheet', async ({house}) => {
    await open(house);
    const runs = itemOf(house, 'review:figure:0');
    await runs.scrollIntoViewIfNeeded();
    await expect(runs.locator('.name')).toHaveText('Sunny spells');
    await expect(runs.locator('.headline')).toHaveText('31 times, about the same as October last year');
    const mean = itemOf(house, 'review:figure:1');
    await expect(mean.locator('.fig')).toHaveText('48.8');
    await expect(itemOf(house, 'review:figure:2').locator('.headline')).toHaveText('No statistics for this sensor');
    await runs.locator('button.tap').click();
    await expect(sheet(house).locator('hp-chart .apexcharts-canvas')).toBeVisible();
    await expect(sheet(house).locator('h3')).toHaveText(['Each day', 'The month’s figures']);
    await expect(sheet(house).locator('tr[data-figure="value"] th')).toHaveText('Times above 2');
    const {violations} = await new AxeBuilder({page: house.page}).include('home-panel').analyze();
    expect(violations.filter(v => v.impact === 'serious' || v.impact === 'critical').map(v => v.id)).toEqual([]);
    await house.page.keyboard.press('Escape');
    await expect(sheet(house)).toHaveCount(0);
    await mean.locator('button.tap').click();
    await expect(sheet(house).locator('tr[data-figure="value"] th')).toHaveText('Mean');
  });
});

// the AI Task answers a text whose numbers are the month's (818 kWh, $97, October 2025), so the check passes
const WRITER = 'ai_task.local_model';
const SUMMARY = 'The house used 818 kWh in October, more than in October 2025.\n\nThe energy cost $97.';
const summaryOf = (house: House) => itemOf(house, 'review:summary');
const summaryCfg = {...PRICED, ask: {entity: WRITER}};
const summaryOpts = {
  cfg: summaryCfg,
  time: AFTERNOON,
  longRecorder: true,
  aiTask: {replies: {'energy review': {text: SUMMARY}}},
};
const setReply = (house: House, reply: unknown) =>
  house.page.evaluate(
    reply =>
      Object.assign((window as unknown as {AI_TASK: {replies: object}}).AI_TASK.replies, {'energy review': reply}),
    reply,
  );

test.describe('the summary written by AI', () => {
  test.use({houseOpts: summaryOpts});

  test('Write asks the AI Task, checks its numbers, shows the text labelled as AI’s and keeps an admin’s', async ({
    house,
  }) => {
    await open(house);
    const card = summaryOf(house);
    await expect(card.getByRole('region', {name: 'In short'})).toBeVisible();
    // the card waits for every read its observations are made of (the month, the weather, the rooms' hours, the car), which a busy phone runner takes longer than 5 s over
    await expect(card.locator('.summary-text')).toHaveText(/written by the house’s AI/, {timeout: 20_000});
    await expect(card.locator('.ai-label')).toHaveText('Written by AI from the figures below');
    await card.getByRole('button', {name: 'Write'}).click();
    await expect(card.locator('.summary-text p')).toHaveText([
      'The house used 818 kWh in October, more than in October 2025.',
      'The energy cost $97.',
    ]);
    await expect(card.getByRole('button', {name: 'Write again'})).toBeVisible();
    // the prompt: the figures in sentences, never an entity id or a room's name
    const [call] = await house.generated();
    const data = call.data as {entity_id: string; instructions: string};
    expect(data.entity_id).toBe(WRITER);
    expect(data.instructions).toContain('Electricity: Used, 818 kWh, 10% more than October last year');
    expect(data.instructions).not.toMatch(/sensor\.|climate\.|ai_task\.|Office|Bedroom|Living/);
    // kept for every screen: an admin's
    const kept = await house.page.evaluate(
      () => (window as unknown as {SYSDATA: Record<string, Record<string, {text: string; lang: string}>>}).SYSDATA,
    );
    expect(kept.home_panel_review['2026-10']).toMatchObject({text: SUMMARY, lang: 'en'});
    const {violations} = await new AxeBuilder({page: house.page}).include('home-panel').analyze();
    expect(violations.filter(v => v.impact === 'serious' || v.impact === 'critical').map(v => v.id)).toEqual([]);

    // another screen, or this one again: the kept text is shown without asking the AI Task
    await house.page.addInitScript(value => {
      (window as unknown as {SYSDATA: object}).SYSDATA = value;
    }, kept);
    await house.page.reload();
    await house.root().locator('#rail').first().waitFor({state: 'attached'});
    await open(house);
    await expect(summaryOf(house).locator('.summary-text p').first()).toHaveText(
      'The house used 818 kWh in October, more than in October 2025.',
    );
    expect(await house.generated()).toHaveLength(0);
  });

  test('a text with a number not in the figures is dropped, and Write again tries again', async ({house}) => {
    await setReply(house, {text: 'The house used 1,234 kWh in October.'});
    await open(house);
    const card = summaryOf(house);
    await card.getByRole('button', {name: 'Write'}).click();
    await expect(card.locator('.summary-text')).toHaveText('The summary couldn’t be checked. Try again');
    await setReply(house, {text: SUMMARY});
    await card.getByRole('button', {name: 'Write again'}).click();
    await expect(card.locator('.summary-text p').first()).toHaveText(
      'The house used 818 kWh in October, more than in October 2025.',
    );
  });

  test('Cancel stops waiting, and the card offers Write again', async ({house}) => {
    await house.page.evaluate(() => Object.assign((window as unknown as {AI_TASK: object}).AI_TASK, {delayMs: 20_000}));
    await open(house);
    const card = summaryOf(house);
    await card.getByRole('button', {name: 'Write'}).click();
    await expect(card.locator('.summary-text')).toHaveText('Writing…');
    await expect(card.getByRole('region', {name: 'In short'})).toHaveAttribute('aria-busy', 'true');
    await card.getByRole('button', {name: 'Cancel'}).click();
    await expect(card.getByRole('button', {name: 'Write', exact: true})).toBeVisible();
    await expect(card.locator('.summary-text')).toHaveText(/written by the house’s AI/, {timeout: 20_000});
  });

  test('its sheet lists the figures it is written from', async ({house}) => {
    await open(house);
    await summaryOf(house).getByRole('button', {name: 'The figures'}).click();
    await expect(sheet(house).locator('.observations li').first()).toHaveText('Period: October 2026.');
    await expect(sheet(house).locator('.observations li').nth(1)).toHaveText(
      'Electricity: Used, 818 kWh, 10% more than October last year (October 2025: 744 kWh).',
    );
  });
});

test.describe('the summary written by AI for a member', () => {
  test.use({houseOpts: {...summaryOpts, admin: false}});

  test('is shown, and not kept', async ({house}) => {
    await open(house);
    const card = summaryOf(house);
    await card.getByRole('button', {name: 'Write'}).click();
    await expect(card.locator('.summary-text p').first()).toHaveText(
      'The house used 818 kWh in October, more than in October 2025.',
    );
    const kept = await house.page.evaluate(() => (window as unknown as {SYSDATA?: Record<string, unknown>}).SYSDATA);
    expect(kept?.home_panel_review).toBeUndefined();
  });
});

test.describe('the summary written by AI that takes too long', () => {
  test.use({houseOpts: summaryOpts});

  test('says so after thirty seconds', async ({house}) => {
    await house.page.evaluate(() =>
      Object.assign((window as unknown as {AI_TASK: object}).AI_TASK, {delayMs: 120_000}),
    );
    await open(house);
    const card = summaryOf(house);
    await card.getByRole('button', {name: 'Write'}).click();
    await expect(card.locator('.summary-text')).toHaveText('Writing…');
    await house.clock.runFor(30_001);
    await expect(card.locator('.summary-text')).toHaveText('The AI took too long. Try again');
  });
});

test.describe('the weather with Open-Meteo turned off', () => {
  test.use({houseOpts: {cfg: {...FULL_CFG, review: {open_meteo: false}}, time: AFTERNOON, longRecorder: true}});

  test('no station answers, and nothing is fetched from Open-Meteo', async ({house}) => {
    const openMeteo: string[] = [];
    await house.page.route(/open-meteo\.com/, r => {
      openMeteo.push(r.request().url());
      return r.abort();
    });
    await open(house);
    const weather = itemOf(house, 'review:weather');
    await weather.scrollIntoViewIfNeeded();
    await expect(weather.locator('.headline')).not.toHaveText('Reading the month…');
    expect(openMeteo).toEqual([]);
  });
});

// the page is the shell's: an admin arranges it as Home, and the order is saved under `review`
test.describe('a heating season: the year from September', () => {
  test.use({
    houseOpts: {cfg: {...PRICED, review: {...PRICED.review, year_start: 9}}, time: AFTERNOON, longRecorder: true},
  });

  test('the year is labelled and read from September across the calendar year', async ({house}) => {
    await open(house);
    await bar(house).locator('hp-range-tabs [role="tab"]', {hasText: 'Year'}).click();
    await expect(bar(house).locator('.sub')).toHaveText('Sep 2026 – Aug 2027, so far');
    await bar(house).getByRole('button', {name: 'Previous year'}).click();
    await expect(bar(house).locator('.sub')).toHaveText('Sep 2025 – Aug 2026');
    // four months of an odd year and eight of an even one, against the other way round
    await expect(power(house).locator('.headline')).toHaveText('The house used 3% more electricity than last year');
    await expect(power(house).locator('.strip .bar small')).toHaveText([
      'Sep',
      'Oct',
      'Nov',
      'Dec',
      'Jan',
      'Feb',
      'Mar',
      'Apr',
      'May',
      'Jun',
      'Jul',
      'Aug',
    ]);
    const days = (await house.asked(STATISTICS)).filter(m => m.period === 'day');
    expect(days.some(m => (m.start_time as string).startsWith('2025-08-31'))).toBe(true);
  });
});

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
    'review:costs',
    'review:devices',
    'review:rhythm',
    'review:weather',
    'review:indoor',
    'review:car',
  ]);
});

test.describe('a house with no meter', () => {
  test.use({houseOpts: {house: 'bare', time: AFTERNOON}});

  test('has no Review tab', async ({house}) => {
    await expect(house.root().locator('hp-home-pane, #pane-home').first()).toBeVisible();
    await expect(house.root().locator('[data-tab="review"]:visible')).toHaveCount(0);
  });
});

// About this review (Review 18): the cover's sheet says where the figures come from, what was left out and what leaves the house
test.describe('About this review', () => {
  const lists = (house: House) => sheet(house).locator('section.block');

  test('the cover opens it: its three lists, in order', async ({house}) => {
    await open(house);
    await itemOf(house, 'review:cover').locator('hp-hero-card button.tap').click();
    await expect(sheet(house).getByRole('heading', {name: 'About this review'})).toBeVisible();
    await expect(lists(house).locator('h3')).toHaveText([
      'Where the figures come from',
      'What was left out',
      'What leaves the house',
    ]);
    await expect(lists(house).first().locator('li')).toContainText(['Prices from the tariff in the settings']);
    await expect(lists(house).last().locator('li').last()).toHaveText(
      'Everything else is computed on this screen from Home Assistant’s statistics. Nothing is stored but a summary an admin writes.',
    );
  });

  test.describe('in French', () => {
    test.use({houseOpts: {cfg: PRICED, time: AFTERNOON, longRecorder: true, lang: 'fr'}});

    test('the same lists, in Québec French', async ({house}) => {
      await open(house);
      await itemOf(house, 'review:cover').locator('hp-hero-card button.tap').click();
      await expect(sheet(house).getByRole('heading', {name: 'À propos de ce bilan'})).toBeVisible();
      await expect(lists(house).first().locator('li')).toContainText(['Les prix viennent du tarif des réglages']);
    });
  });
});

// the "new" dot (Review 18): from the 1st to the 3rd of a month the dock's Review entry says "New review" until the tab is opened on this device
test.describe('the "new" dot', () => {
  // the dock's entry for the Review: its own on a tablet, More's on a phone
  const entry = (house: House) => house.root().locator(isPhone() ? '#moretab' : '#rail [data-tab="review"]');

  test.describe('on the 2nd', () => {
    test.use({houseOpts: {cfg: PRICED, time: '2026-12-02T10:00:00-05:00', longRecorder: true}});

    test('shows until the tab is opened, then stays gone after a reload', async ({house}) => {
      await expect(entry(house)).toHaveAttribute('data-alert', '');
      if (!isPhone()) await expect(entry(house)).toHaveAttribute('aria-label', 'Review, New review');
      await open(house);
      await expect(entry(house)).not.toHaveAttribute('data-alert');
      await house.page.reload();
      await expect(house.root().locator('#rail')).toBeVisible();
      await expect(entry(house)).not.toHaveAttribute('data-alert');
    });
  });

  test.describe('on the 4th', () => {
    test.use({houseOpts: {cfg: PRICED, time: '2026-12-04T10:00:00-05:00', longRecorder: true}});

    test('does not show', async ({house}) => {
      await expect(house.root().locator('#rail')).toBeVisible();
      await expect(entry(house)).not.toHaveAttribute('data-alert');
    });
  });
});
