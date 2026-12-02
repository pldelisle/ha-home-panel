// The Weather dashboard (spec 44, Dashboards 10; spec 15 for the readings): a bar (`<hp-header-bar>`, the page's one h1) with its chips, then the page grid of `<hp-weather-item>`s: the hero (the sky, the figure, the next hours and the days), the Sun card,
// a tile for each reading the house has and the Radar card. A tap on an item opens its sheet, which `<hp-weather-pane>` draws: the history first, then the rest. What a person reads on the page, what it costs, and what a house with less shows is tested here;
// the sheets' own contents are in weather-sheets.spec.ts and weather-history.spec.ts. Spec: docs/specs/15-weather.md, "The elements" and "Performance, by construction".
import {test, expect, phoneOnly, tabletOnly, type House} from './fixtures';
import {AFTERNOON, FULL_CFG} from './houses';
import {setDesign, setTextSize} from './settings-controls';

test.use({houseOpts: {cfg: FULL_CFG}});

const GRID = '#hdash-weather';
const HERO = 'weather:hero';
const SUN = 'weather:sun';
const RADAR = 'weather:radar';
const FIGURES = ['wind', 'hum', 'pres', 'uv', 'aqhi', 'feels', 'normal'].map(tile => `weather:figure:${tile}`);
const ORDER = [HERO, SUN, ...FIGURES, RADAR];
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
const tap = (house: House, key: string) => itemOf(house, key).locator('button.tap');
// what each figure tile says: its name, then its reading
const names = (house: House) => page(house).locator(`${GRID} hp-device-tile .name`);
const states = (house: House) => page(house).locator(`${GRID} hp-device-tile .state`);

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
  test('the bar, with its chips, and the items in the default order: the hero, the Sun, the readings and the Radar', async ({
    house,
  }) => {
    await openWeather(house);
    await expect(bar(house).getByRole('heading', {level: 1, name: 'Weather'})).toBeVisible();
    await expect(house.root().getByRole('heading', {level: 1})).toHaveCount(1);
    await expect(bar(house).locator('.chip').filter({hasText: 'sunny'})).toHaveText('Mainly sunny');
    await expect(bar(house).locator('.chip').filter({hasText: 'alerts'})).toHaveText('No alerts');
    await expect(bar(house).locator('hp-range-tabs')).toHaveCount(0);
    expect(await itemKeys(house)).toEqual(ORDER);
    await expect(itemOf(house, HERO)).toHaveAttribute('data-size', 'row');
    await expect(itemOf(house, SUN)).toHaveAttribute('data-size', 'w');
    for (const key of FIGURES) await expect(itemOf(house, key)).toHaveAttribute('data-size', 's');
    await expect(itemOf(house, RADAR)).toHaveAttribute('data-size', 'l');
    // the detail that stood in the pane is the sheets' now: the page has no chart, and no sheet is drawn
    await expect(page(house).locator('hp-weather-detail, hp-chart')).toHaveCount(0);
    await expect(pane(house).locator('hp-sheet')).toHaveCount(0);
  });

  test("the hero says the figure, the condition and the day's range, and the tiles the readings of the house", async ({
    house,
  }) => {
    await openWeather(house);
    await expect(hero(house).locator('.fig')).toHaveText('4.2°');
    await expect(hero(house).locator('.cond')).toHaveText('Mainly sunny');
    await expect(names(house)).toHaveText([
      'Wind',
      'Humidity',
      'Pressure',
      'UV index',
      'Air quality',
      'Feels like',
      'Normal',
    ]);
    await expect(states(house)).toHaveText(['14 km/h', '71 %', '101.9 kPa', '1', '2', '4.2°', '6° / -2°']);
  });

  test('the hero and the Sun card are one button each, named for what they say and where they lead', async ({
    house,
  }) => {
    await openWeather(house);
    await expect(tap(house, HERO)).toHaveAccessibleName(/^Weather, 4\.2°, Mainly sunny/);
    await expect(tap(house, HERO)).toHaveAccessibleDescription('Opens the last 7 days and the forecast');
    await expect(tap(house, SUN)).toHaveAccessibleName(/^Sun, Sunrise /);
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

    test('has a weather entity and a place: the hero, the Sun, what the entity knows, and the Radar, and no tile with "No reading"', async ({
      house,
    }) => {
      await openWeather(house);
      expect(await itemKeys(house)).toEqual([
        HERO,
        SUN,
        'weather:figure:wind',
        'weather:figure:hum',
        'weather:figure:pres',
        'weather:figure:feels',
        RADAR,
      ]);
      await expect(names(house)).toHaveText(['Wind', 'Humidity', 'Pressure', 'Feels like']);
      await expect(states(house)).toHaveText(['14 km/h', '71 %', '101.9 kPa', '4.2°']);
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
    await expect(names(house).first()).toHaveText('Vent');
    await expect(states(house).nth(2)).toHaveText('101,9 kPa');
    await expect(tap(house, HERO)).toHaveAccessibleDescription('Ouvre les 7 derniers jours et les prévisions');
    await expect(tap(house, SUN)).toHaveAccessibleDescription('Ouvre la journée du soleil');
  });
});

test.describe('with a forecast', () => {
  test.use({houseOpts: {cfg: FULL_CFG, time: '2026-11-07T17:00:00Z', frozen: true}});

  const days = ['2026-11-07', '2026-11-08', '2026-11-09', '2026-11-10', '2026-11-11'].map((day, i) => ({
    datetime: `${day}T17:00:00Z`,
    condition: 'cloudy',
    temperature: 8 + i,
    templow: i - 2,
  }));
  const hours = Array.from({length: 12}, (_, i) => ({
    datetime: new Date(Date.parse('2026-11-07T18:00:00Z') + i * 36e5).toISOString(),
    condition: 'cloudy',
    temperature: 5 + (i % 5),
    precipitation_probability: 10,
  }));

  test('a forecast message shows the days and the hours on the hero (tablet: the days beside, the hours under)', async ({
    house,
  }) => {
    tabletOnly();
    await openWeather(house);
    await expect(hero(house).locator('.day')).toHaveCount(0);
    await house.page.evaluate(entries => window.house.forecast('daily', entries), days);
    await expect(hero(house).locator('.day')).toHaveCount(5);
    await expect(hero(house).locator('.day .dn')).toHaveText(['Today', 'Tomorrow', 'Monday', 'Tuesday', 'Wednesday']);
    await expect(hero(house).locator('.day .hi')).toHaveText(['8°', '9°', '10°', '11°', '12°']);
    await house.page.evaluate(entries => window.house.forecast('hourly', entries), hours);
    await expect(hero(house).locator('.hours .curve')).toHaveCount(1);
    await expect(hero(house).locator('.hours .hour')).not.toHaveCount(0);
  });

  test('a forecast a day later keeps the nodes of the days it still has (the days are keyed)', async ({house}) => {
    tabletOnly();
    await openWeather(house);
    await house.page.evaluate(entries => window.house.forecast('daily', entries), days);
    await expect(hero(house).locator('.day')).toHaveCount(5);
    // mark the five nodes, then let a day go by in the forecast: the second to the fifth are now the first to the fourth
    await hero(house)
      .locator('.day')
      .evaluateAll(nodes => nodes.forEach((node, i) => ((node as HTMLElement & {mark?: number}).mark = i)));
    const later = [
      ...days.slice(1),
      {datetime: '2026-11-12T17:00:00Z', condition: 'cloudy', temperature: 13, templow: 3},
    ];
    await house.page.evaluate(entries => window.house.forecast('daily', entries), later);
    await expect(hero(house).locator('.day .dn')).toHaveText([
      'Tomorrow',
      'Monday',
      'Tuesday',
      'Wednesday',
      'Thursday',
    ]);
    const marks = await hero(house)
      .locator('.day')
      .evaluateAll(nodes => nodes.map(node => (node as HTMLElement & {mark?: number}).mark));
    expect(marks).toEqual([1, 2, 3, 4, undefined]);
  });

  test('the pane holds the one pair of forecast subscriptions, and the hero none of its own', async ({house}) => {
    await openWeather(house);
    expect(await house.subscribed('weather/subscribe_forecast')).toBe(2);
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
    expect(saved(house)).toEqual([SUN, HERO, ...FIGURES, RADAR]);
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

test.describe('the hero', () => {
  test.use({
    houseOpts: {cfg: {...FULL_CFG, house_image: {day: '/day.png', night: '/night.png'}}, time: AFTERNOON, frozen: true},
  });

  test("shows the config's house picture under the figure on a wide card, as Home's card does", async ({house}) => {
    tabletOnly();
    await openWeather(house);
    await expect(hero(house).locator('.house img.day')).toHaveAttribute('src', '/day.png');
    await expect(hero(house).locator('.house img.night')).toBeHidden();
  });
});

test.describe('on Material', () => {
  test.use({houseOpts: {cfg: FULL_CFG, design: 'material', time: AFTERNOON, frozen: true}});

  test('the hero is a tonal card with the ink of the page, no sky, and every item is still there', async ({house}) => {
    await openWeather(house);
    expect(await itemKeys(house)).toEqual(ORDER);
    const sky = await hero(house)
      .locator('.wx-hero')
      .evaluate(el => ({image: getComputedStyle(el).backgroundImage, shadow: getComputedStyle(el).boxShadow}));
    expect(sky.image).toBe('none');
    expect(sky.shadow).toBe('none');
  });
});

test.describe('the phone layout at 393 px', () => {
  test.use({houseOpts: {cfg: FULL_CFG, time: '2026-11-07T17:00:00Z', frozen: true, forecast: true, lang: 'fr'}});

  test('cuts no day name in French, and keeps the page in two columns, at Larger text too', async ({house}) => {
    phoneOnly();
    await openWeather(house);
    // the page grid draws two columns on a phone (a `w` is the full width, a figure tile half of it)
    await expect(page(house).locator(GRID)).toHaveAttribute('columns', '2');
    const cut = async () =>
      (await hero(house).locator('.dn').count()) === 0
        ? []
        : hero(house)
            .locator('.dn')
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
    expect(await itemKeys(house)).toEqual(ORDER);
  });
});
