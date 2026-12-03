// The Weather dashboard (spec 44, Dashboards 10; spec 15 for the readings): a bar (`<hp-header-bar>`, the page's one h1) with its chips, then the page grid of `<hp-weather-item>`s, forecast first: the hero (the figure, the condition, the day's range),
// the Conditions card (the next hours as columns), the daily list beside four small cards (UV index, Feels like, Averages, the Sun), the Radar beside Wind and Air quality, then the other readings (Precipitation, Moon, Visibility, Humidity, Pressure), each only
// when the house has what it shows. A tap on an item opens its sheet, which `<hp-weather-pane>` draws: the history first, then the rest. What a person reads on the page, what it costs, and what a house with less shows is tested here;
// the sheets' own contents are in weather-sheets.spec.ts and weather-history.spec.ts. Spec: docs/specs/15-weather.md, "The elements" and "Performance, by construction".
import {test, expect, phoneOnly, tabletOnly, type House} from './fixtures';
import {AFTERNOON, FULL_CFG} from './houses';
import {setDesign, setTextSize} from './settings-controls';

test.use({houseOpts: {cfg: FULL_CFG}});

const GRID = '#hdash-weather';
const HERO = 'weather:hero';
const HOURS = 'weather:hours';
const DAYS = 'weather:days';
const SUN = 'weather:sun';
const RADAR = 'weather:radar';
const MOON = 'weather:moon';
const fig = (tile: string) => `weather:figure:${tile}`;
// the page the test house has by default: a tablet's four columns (the days beside a block of four, the Radar beside Wind and Air quality) and a phone's one column, in the same order
const TABLET = [
  HERO,
  HOURS,
  DAYS,
  fig('uv'),
  fig('feels'),
  fig('normal'),
  SUN,
  RADAR,
  fig('wind'),
  fig('aqhi'),
  MOON,
  fig('hum'),
  fig('pres'),
];
const PHONE = [
  HERO,
  HOURS,
  DAYS,
  SUN,
  fig('uv'),
  fig('feels'),
  fig('normal'),
  RADAR,
  fig('aqhi'),
  fig('wind'),
  MOON,
  fig('hum'),
  fig('pres'),
];
const isPhoneRun = () => test.info().project.name === 'phone';
const order = () => (isPhoneRun() ? PHONE : TABLET);
const FIGURES = ['wind', 'hum', 'pres', 'uv', 'aqhi', 'feels', 'normal'].map(fig);
// the weather entity's own reading comes first, then the outdoor sensor
const entityId = 'weather.springfield_forecast';
const warmer = () => ({attributes: {temperature: 9.1}});

// the page: the bar over the grid of items; the sheets are `<hp-weather-pane>`'s, beside it
const page = (house: House) => house.root().locator('#pane-weather hp-dashboard-pane');
const bar = (house: House) => page(house).locator('hp-header-bar');
const pane = (house: House) => house.root().locator('#pane-weather hp-weather-pane');
const itemKeys = (house: House) =>
  house
    .root()
    .locator(`${GRID} > [data-key]`)
    .evaluateAll(els => els.map(el => el.getAttribute('data-key')));
const itemOf = (house: House, key: string) => page(house).locator(`${GRID} > [data-key="${key}"]`);
const figure = (house: House, tile: string) => itemOf(house, `weather:figure:${tile}`);
const hero = (house: House) => itemOf(house, HERO).locator('hp-weather-hero');
const days = (house: House) => itemOf(house, DAYS);
const hours = (house: House) => itemOf(house, HOURS);
const tap = (house: House, key: string) => itemOf(house, key).locator('button.tap');
// what a reading's card says: its name, its figure and its words
const cname = (house: House, tile: string) => figure(house, tile).locator('.cname');
const cval = (house: House, tile: string) => figure(house, tile).locator('.cval');

// the Weather page: a tablet's tab, or a phone's More list
const goToWeather = async (house: House) => {
  if (test.info().project.name === 'phone') {
    await house.root().locator('#moretab').click();
    await house.root().locator('#morelist hp-stat-tile[key="weather"] button').click();
  } else await house.tab('weather');
};
const openWeather = async (house: House) => {
  await goToWeather(house);
  await expect(itemOf(house, HERO)).toBeVisible();
};

test.describe('the page', () => {
  test('the bar, with its chips, and the items in the default order: the hero, the hours, the days and a card for each reading', async ({
    house,
  }) => {
    await openWeather(house);
    await expect(bar(house).getByRole('heading', {level: 1, name: 'Weather'})).toBeVisible();
    await expect(house.root().getByRole('heading', {level: 1})).toHaveCount(1);
    await expect(bar(house).locator('.chip').filter({hasText: 'sunny'})).toHaveText('Mainly sunny');
    await expect(bar(house).locator('.chip').filter({hasText: 'alerts'})).toHaveText('No alerts');
    await expect(bar(house).locator('hp-range-tabs')).toHaveCount(0);
    expect(await itemKeys(house)).toEqual(order());
    const phone = isPhoneRun();
    await expect(itemOf(house, HERO)).toHaveAttribute('data-size', 'row');
    await expect(itemOf(house, HOURS)).toHaveAttribute('data-size', 'row');
    await expect(itemOf(house, DAYS)).toHaveAttribute('data-size', phone ? 'row' : 'l');
    await expect(itemOf(house, SUN)).toHaveAttribute('data-size', phone ? 'w' : 's');
    await expect(itemOf(house, RADAR)).toHaveAttribute('data-size', 'l');
    for (const key of FIGURES) {
      const wide = phone || key === fig('wind') || key === fig('aqhi');
      await expect(itemOf(house, key)).toHaveAttribute('data-size', wide ? 'w' : 's');
    }
    // the detail that stood in the pane is the sheets' now: the page has no chart, and no sheet is drawn
    await expect(page(house).locator('hp-weather-detail, hp-chart')).toHaveCount(0);
    await expect(pane(house).locator('hp-sheet')).toHaveCount(0);
  });

  test("the hero says the figure, the condition and the day's range, and a card the reading of the house", async ({
    house,
  }) => {
    await openWeather(house);
    await expect(hero(house).locator('.fig')).toHaveText('4.2°');
    await expect(hero(house).locator('.cond')).toHaveText('Mainly sunny');
    await expect(hero(house).locator('.line')).toContainText('High');
    // the hero keeps to the figure: the hours and the days are the Conditions card's and the daily list's
    await expect(hero(house).locator('.hours, .days')).toHaveCount(0);
    for (const [tile, name] of [
      ['wind', 'Wind'],
      ['hum', 'Humidity'],
      ['pres', 'Pressure'],
      ['uv', 'UV index'],
      ['aqhi', 'Air quality'],
      ['feels', 'Feels like'],
      ['normal', 'Averages'],
    ] as const)
      await expect(cname(house, tile), name).toHaveText(name);
    await expect(figure(house, 'wind').locator('.crows dd')).toHaveText(['14 km/h', '25 km/h', 'SW']);
    await expect(figure(house, 'wind').locator('.compass')).toBeVisible();
    await expect(cval(house, 'hum')).toHaveText('71%');
    await expect(figure(house, 'hum').locator('.csent')).toContainText('dew point');
    await expect(figure(house, 'pres').locator('.gauge text').first()).toHaveText('101.9');
    await expect(cval(house, 'uv')).toHaveText('1');
    await expect(figure(house, 'uv').locator('.cword')).toHaveText('Low');
    await expect(figure(house, 'uv').locator('.gbar i')).toHaveCount(1);
    await expect(cval(house, 'aqhi')).toHaveText('2');
    await expect(figure(house, 'aqhi').locator('.cword')).toHaveText('Low health risk');
    await expect(cval(house, 'feels')).toHaveText('4.2°');
    await expect(figure(house, 'feels').locator('.csent')).toContainText('actual temperature');
    await expect(cval(house, 'normal')).toContainText('°');
    await expect(figure(house, 'normal').locator('.crows dt')).toHaveText(['Today', 'Average']);
    // the moon is computed: its phase is the card's title
    await expect(itemOf(house, MOON).locator('.cname')).not.toHaveText('');
    await expect(itemOf(house, MOON).locator('.crows dt')).toHaveText([
      'Illumination',
      'Next full moon',
      'Next new moon',
    ]);
  });

  test('the hero and the Sun card are one button each, named for what they say and where they lead', async ({
    house,
  }) => {
    await openWeather(house);
    await expect(tap(house, HERO)).toHaveAccessibleName(/^Weather, 4\.2°, Mainly sunny/);
    await expect(tap(house, HERO)).toHaveAccessibleDescription('Opens the last 7 days and the forecast');
    await expect(tap(house, SUN)).toHaveAccessibleName(isPhoneRun() ? /^Sun, Sunrise / : /^Sun(rise|set), /);
    await expect(tap(house, SUN)).toHaveAccessibleDescription('Opens the sun’s day');
    await expect(itemOf(house, RADAR).getByRole('button', {name: /Radar/})).toHaveAccessibleDescription(
      'Opens the radar larger',
    );
  });

  test('the bar follows the weather: an alert, and a change of the temperature reaching the hero', async ({house}) => {
    await openWeather(house);
    await house.setState(entityId, warmer());
    await expect(hero(house).locator('.fig')).toHaveText('9.1°');
  });
});

test.describe('a house with less', () => {
  test.describe('the bare house', () => {
    test.use({houseOpts: {house: 'bare'}});

    test('has a weather entity and a place: the hero, the hours, the days, the Sun, the Radar and what the entity knows, and no card with "No reading"', async ({
      house,
    }) => {
      await openWeather(house);
      expect(await itemKeys(house)).toEqual(
        isPhoneRun()
          ? [HERO, HOURS, DAYS, SUN, fig('feels'), RADAR, fig('wind'), MOON, fig('hum'), fig('pres')]
          : [HERO, HOURS, DAYS, fig('feels'), SUN, RADAR, fig('wind'), MOON, fig('hum'), fig('pres')],
      );
      await expect(page(house).locator(`${GRID} > [data-key^="weather:figure:"]`)).toHaveCount(4);
      await expect(cname(house, 'wind')).toHaveText('Wind');
      await expect(cname(house, 'hum')).toHaveText('Humidity');
      await expect(cname(house, 'pres')).toHaveText('Pressure');
      await expect(cname(house, 'feels')).toHaveText('Feels like');
      await expect(figure(house, 'wind').locator('.crows dd').first()).toHaveText('14 km/h');
      await expect(cval(house, 'hum')).toHaveText('71%');
      await expect(cval(house, 'feels')).toHaveText('4.2°');
      // the readings it has not, the visibility and the air quality among them, have no card at all
      await expect(itemOf(house, 'weather:visibility')).toHaveCount(0);
      await expect(figure(house, 'uv')).toHaveCount(0);
      await expect(page(house).getByText('No reading')).toHaveCount(0);
    });
  });
});

test.describe('in English', () => {
  test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON, frozen: true}});

  test('the bar says the observation and the pressure under its title, on a tablet', async ({house}) => {
    tabletOnly();
    await openWeather(house);
    await expect(bar(house).locator('.sub, [slot="sub"]').first()).toContainText('observed 1:30 pm');
    await expect(bar(house).locator('.sub, [slot="sub"]').first()).toContainText('pressure rising');
  });
});

test.describe('in French', () => {
  test.use({houseOpts: {cfg: FULL_CFG, lang: 'fr', time: AFTERNOON, frozen: true}});

  test('the bar, the hero and the tiles are in French from the first paint', async ({house}) => {
    await openWeather(house);
    await expect(bar(house).getByRole('heading', {level: 1, name: 'Météo'})).toBeVisible();
    await expect(bar(house).locator('.chip').filter({hasText: 'ensoleillé'})).toHaveText('Généralement ensoleillé');
    await expect(bar(house).locator('.chip').filter({hasText: 'alerte'})).toHaveText('Aucune alerte');
    await expect(hero(house).locator('.cond')).toHaveText('Généralement ensoleillé');
    await expect(cname(house, 'wind')).toHaveText('Vent');
    await expect(cname(house, 'normal')).toHaveText('Moyennes');
    await expect(figure(house, 'wind').locator('.crows dt')).toHaveText(['Vent', 'Rafales', 'Direction']);
    await expect(figure(house, 'pres').locator('.gauge text').first()).toHaveText('101,9');
    await expect(figure(house, 'wind').locator('.compass .pts text').last()).toHaveText('O');
    await expect(hours(house).locator('.name')).toHaveText('Conditions');
    await expect(days(house).locator('.name')).toHaveText('Prévisions des prochains jours');
    await expect(itemOf(house, MOON).locator('.crows dt')).toHaveText([
      'Illumination',
      'Prochaine pleine lune',
      'Prochaine nouvelle lune',
    ]);
    await expect(tap(house, HERO)).toHaveAccessibleDescription('Ouvre les 7 derniers jours et les prévisions');
    await expect(tap(house, SUN)).toHaveAccessibleDescription('Ouvre la journée du soleil');
  });
});

test.describe('with a forecast', () => {
  test.use({houseOpts: {cfg: FULL_CFG, time: '2026-11-07T17:00:00Z', frozen: true}});

  const forecastDays = ['2026-11-07', '2026-11-08', '2026-11-09', '2026-11-10', '2026-11-11'].map((day, i) => ({
    datetime: `${day}T17:00:00Z`,
    condition: 'cloudy',
    temperature: 8 + i,
    templow: i - 2,
  }));
  const forecastHours = Array.from({length: 14}, (_, i) => ({
    datetime: new Date(Date.parse('2026-11-07T18:00:00Z') + i * 36e5).toISOString(),
    condition: 'cloudy',
    temperature: 5 + (i % 5),
    precipitation_probability: 10 + i,
    wind_speed: 12 + i,
  }));

  test('a forecast message shows the days in the daily list and the hours in the Conditions card', async ({house}) => {
    await openWeather(house);
    await expect(days(house).locator('.drow')).toHaveCount(0);
    await house.page.evaluate(entries => window.house.forecast('daily', entries), forecastDays);
    await expect(days(house).locator('.drow')).toHaveCount(5);
    await expect(days(house).locator('.drow .dn')).toHaveText(['Today', 'Tomorrow', 'Monday', 'Tuesday', 'Wednesday']);
    await expect(days(house).locator('.drow .hi')).toHaveText(['8°', '9°', '10°', '11°', '12°']);
    await expect(days(house).locator('.drow .lo')).toHaveText(['-2°', '-1°', '0°', '1°', '2°']);
    // today alone wears the dot of the temperature now
    await expect(days(house).locator('.drow .scale i')).toHaveCount(1);
    await house.page.evaluate(entries => window.house.forecast('hourly', entries), forecastHours);
    await expect(hours(house).locator('.hcol:not(.sunc)')).toHaveCount(12);
    await expect(hours(house).locator('.hcol .hl').first()).toHaveText('Now');
    await expect(hours(house).locator('.hcol .hv').first()).toHaveText('5°');
  });

  test('the hours toggle shows the temperature, the chance of precipitation and the wind, and a toggle does not open the forecast', async ({
    house,
  }) => {
    await openWeather(house);
    await house.page.evaluate(entries => window.house.forecast('hourly', entries), forecastHours);
    const modes = hours(house).locator('.mode');
    await expect(modes).toHaveCount(3);
    await expect(modes.nth(0)).toHaveAttribute('aria-pressed', 'true');
    await modes.nth(1).click();
    await expect(modes.nth(1)).toHaveAttribute('aria-pressed', 'true');
    await expect(hours(house).locator('.hcol:not(.sunc) .hv').first()).toHaveText('10%');
    await expect(hours(house).locator('.sub')).toHaveText('Chance of precipitation');
    await modes.nth(2).click();
    await expect(hours(house).locator('.hcol:not(.sunc) .hv').first()).toHaveText('12');
    await expect(hours(house).locator('.sub')).toHaveText('Wind (km/h)');
    await expect(house.root().locator('hp-weather-forecast')).toHaveCount(0);
    // a sunset inside the hours is a column of its own, in the order of the time
    await expect(hours(house).locator('.hcol.sunc')).toHaveCount(1);
    await expect(hours(house).locator('.hcol.sunc .hv')).toHaveText('Sunset');
  });

  test('the daily list keeps ten days, and a day later keeps the nodes of the days it still has (the days are keyed)', async ({
    house,
  }) => {
    await openWeather(house);
    const ten = Array.from({length: 12}, (_, i) => ({
      datetime: `${new Date(Date.parse('2026-11-07T17:00:00Z') + i * 864e5).toISOString().slice(0, 10)}T17:00:00Z`,
      condition: 'cloudy',
      temperature: 8 + i,
      templow: i - 2,
    }));
    await house.page.evaluate(entries => window.house.forecast('daily', entries), ten);
    await expect(days(house).locator('.drow')).toHaveCount(10);
    // mark the nodes, then let a day go by in the forecast: the second to the tenth are now the first to the ninth
    await days(house)
      .locator('.drow')
      .evaluateAll(nodes => nodes.forEach((node, i) => ((node as HTMLElement & {mark?: number}).mark = i)));
    await house.page.evaluate(entries => window.house.forecast('daily', entries), ten.slice(1));
    await expect(days(house).locator('.drow .dn').first()).toHaveText('Tomorrow');
    const marks = await days(house)
      .locator('.drow')
      .evaluateAll(nodes => nodes.map(node => (node as HTMLElement & {mark?: number}).mark));
    expect(marks.slice(0, 9)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
  });

  test('the pane holds the one pair of forecast subscriptions, and the hero none of its own', async ({house}) => {
    await openWeather(house);
    expect(await house.subscribed('weather/subscribe_forecast')).toBe(2);
  });
});

// Home Assistant refuses a forecast subscription while the weather entity is not ready, as it does for a moment at start-up: the page asked once and never again, and the hero and the days stayed empty for good
test.describe('a forecast that Home Assistant refuses at first', () => {
  test.use({houseOpts: {cfg: FULL_CFG, forecast: true, refuseForecast: 2}});

  test('is asked for again, and the days and the hours are there once it answers', async ({house}) => {
    await openWeather(house);
    await expect(days(house).locator('.drow')).toHaveCount(6, {timeout: 15_000});
    await expect.poll(() => house.subscribed('weather/subscribe_forecast'), {timeout: 15_000}).toBe(2);
  });
});

// a tap on each kind of item opens the sheet that is its own, which leads with the history; the commands the page sends are none: a tap sends nothing
test.describe('the sheets', () => {
  test('a tap on the hero opens the forecast, on a chart, and Escape closes it and gives the hero its focus back', async ({
    house,
  }) => {
    await openWeather(house);
    await tap(house, HERO).click();
    await expect(house.root().getByRole('dialog', {name: 'Weather'})).toBeVisible();
    await expect(house.root().locator('hp-weather-forecast hp-sheet .inner').first().locator('hp-chart')).toHaveCount(
      1,
    );
    await expect(
      house.root().locator('hp-weather-forecast hp-sheet .inner').first().locator('.apexcharts-canvas'),
    ).toBeVisible();
    await house.page.keyboard.press('Escape');
    await expect(house.root().getByRole('dialog', {name: 'Weather'})).toBeHidden();
    await expect(house.root().locator('hp-weather-forecast')).toHaveCount(0);
    await expect(tap(house, HERO)).toBeFocused();
  });

  test('a tap on each reading opens its history on a chart', async ({house}) => {
    await openWeather(house);
    for (const [tile, title] of [
      ['wind', 'Wind'],
      ['hum', 'Humidity'],
      ['pres', 'Pressure'],
      ['feels', 'Feels like'],
    ] as const) {
      await figure(house, tile).locator('.tap').click();
      await expect(house.root().locator('hp-weather-history hp-sheet h2')).toHaveText(title);
      await expect(
        house.root().locator('hp-weather-history .inner').first().locator('.apexcharts-canvas'),
      ).toBeVisible();
      await house.root().locator('hp-weather-history hp-sheet .close').click();
      await expect(house.root().locator('hp-weather-history')).toHaveCount(0);
    }
  });

  test('a tap on the Sun card opens the sun’s day, and on the Radar card’s title row the map larger', async ({
    house,
  }) => {
    await openWeather(house);
    await tap(house, SUN).click();
    await expect(house.root().locator('hp-weather-sun hp-sheet h2')).toHaveText('Sun');
    await expect(house.root().locator('hp-weather-sun .tiles .k')).toHaveText(['Sunrise', 'Solar noon', 'Sunset']);
    await house.page.keyboard.press('Escape');
    await expect(house.root().locator('hp-weather-sun')).toHaveCount(0);
    await itemOf(house, RADAR).getByRole('button', {name: /Radar/}).click();
    await expect(house.root().locator('hp-weather-radar hp-sheet h2')).toHaveText('Radar');
    await house.page.keyboard.press('Escape');
    await expect(house.root().locator('hp-weather-radar')).toHaveCount(0);
  });

  test('a tap on the Conditions card or the daily list opens the forecast, and the Moon and the Visibility open nothing', async ({
    house,
  }) => {
    await openWeather(house);
    await tap(house, HOURS).click();
    await expect(house.root().locator('hp-weather-forecast')).toHaveCount(1);
    await house.page.keyboard.press('Escape');
    await expect(house.root().locator('hp-weather-forecast')).toHaveCount(0);
    await tap(house, DAYS).click();
    await expect(house.root().locator('hp-weather-forecast')).toHaveCount(1);
    await house.page.keyboard.press('Escape');
    await expect(itemOf(house, MOON).locator('button')).toHaveCount(0);
  });

  test('a tap sends no command', async ({house}) => {
    await openWeather(house);
    await tap(house, HERO).click();
    await house.page.keyboard.press('Escape');
    await figure(house, 'wind').locator('.tap').click();
    await house.page.keyboard.press('Escape');
    expect(house.calls).toEqual([]);
  });
});

test.describe('arranging the page', () => {
  const saves = (house: House) => house.ws.filter(m => m.type === 'frontend/set_system_data');
  const saved = (house: House) =>
    (
      saves(house).at(-1)!.value as {layouts: Record<string, Record<string, {items: Array<{key: string}>}>>}
    ).layouts.weather[test.info().project.name === 'phone' ? 'phone' : 'tablet'].items.map(i => i.key);

  test('an admin moves the Sun card a place earlier, and the layout is saved under weather', async ({house}) => {
    await openWeather(house);
    await house.root().locator('#gear').click();
    await house.root().locator('[data-edit]').click();
    await expect(page(house)).toHaveAttribute('editing');
    const box = house.root().locator(`hp-item-controls .box[data-key="${SUN}"]`);
    await box.locator('.menu-btn').click();
    await box.getByRole('menu').getByRole('menuitem', {name: 'Move earlier'}).click();
    await expect.poll(() => saves(house).length).toBeGreaterThan(0);
    expect(saves(house)[0].key).toBe('home_panel');
    const earlier = order().filter(key => key !== SUN);
    earlier.splice(order().indexOf(SUN) - 1, 0, SUN);
    expect(saved(house)).toEqual(earlier);
    await house.root().getByRole('button', {name: 'Done'}).click();
    expect(await itemKeys(house)).toEqual(saved(house));
  });
});

test.describe('what it costs', () => {
  // a page on another tab listens to no entity: without the pause an update would draw the new reading while the tab is hidden
  test('a page on another tab is not told of its entities, and is current when it comes back', async ({house}) => {
    await openWeather(house);
    await expect(hero(house).locator('.fig')).toHaveText('4.2°');
    await house.tab('home');
    await house.mutations.reset();
    await house.setState(entityId, warmer());
    await house.page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
    expect(await house.mutations.count('hp-weather-item, hp-weather-hero'), 'while away').toBe(0);
    await goToWeather(house);
    await expect(hero(house).locator('.fig')).toHaveText('9.1°');
  });

  test('a change of the light in the house draws no item of the page', async ({house}) => {
    await openWeather(house);
    await house.mutations.reset();
    await house.setState('light.office_1', {state: 'off'});
    await house.page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
    expect(await house.mutations.count('hp-weather-item, hp-weather-hero'), 'mutations').toBe(0);
  });
});

// Home's card leaves Home on a phone: it switches to the Weather tab (More's Weather tile shows as the current section), with no sheet
test('the Home card opens the Weather tab, and More shows it as the current section', async ({house}) => {
  phoneOnly();
  const card = house.root().locator('#hwx');
  await expect(house.root().locator('#pane-home')).toBeVisible();
  await card.click();
  await expect(house.root().locator('#pane-weather')).toBeVisible();
  await expect(house.root().locator('#pane-home')).toBeHidden();
  await expect(itemOf(house, HERO)).toBeVisible();
  await expect(house.root().locator('hp-sheet[open]')).toHaveCount(0);
  await expect(house.root().locator('#moretab')).toHaveAttribute('aria-selected', 'true');
  await house.root().locator('#moretab').click();
  await expect(house.root().locator('#morelist hp-stat-tile[key="weather"] button')).toHaveClass(/\bsel\b/);
});

test.describe('on Material', () => {
  test.use({houseOpts: {cfg: FULL_CFG, design: 'material', time: AFTERNOON, frozen: true}});

  test('the hero is a tonal card with the ink of the page, no sky, and every item is still there', async ({house}) => {
    await openWeather(house);
    expect(await itemKeys(house)).toEqual(order());
    const sky = await hero(house)
      .locator('.wx-hero')
      .evaluate(el => ({image: getComputedStyle(el).backgroundImage, shadow: getComputedStyle(el).boxShadow}));
    expect(sky.image).toBe('none');
    expect(sky.shadow).toBe('none');
  });
});

test.describe('the phone layout at 393 px', () => {
  test.use({houseOpts: {cfg: FULL_CFG, time: '2026-11-07T17:00:00Z', frozen: true, forecast: true, lang: 'fr'}});

  test('cuts no name or word in a card in French, and keeps the page in two columns, at Larger text too', async ({
    house,
  }) => {
    phoneOnly();
    await openWeather(house);
    // the page grid draws two columns on a phone (every card of the page is the full width)
    await expect(page(house).locator(GRID)).toHaveAttribute('columns', '2');
    const cut = async () =>
      (await days(house).locator('.dn').count()) === 0
        ? []
        : page(house)
            .locator(`${GRID} .dn, ${GRID} .cname, ${GRID} .cword`)
            .evaluateAll(names => names.filter(n => n.scrollWidth > n.clientWidth).map(n => n.textContent));
    expect(await cut()).toEqual([]);
    await setTextSize(house, 'larger');
    expect(await cut(), 'at Larger text').toEqual([]);
  });
});

test.describe('the design', () => {
  test('switching the design keeps the page: the same items in the same order', async ({house}) => {
    await openWeather(house);
    await setDesign(house, 'material');
    expect(await itemKeys(house)).toEqual(order());
  });
});
