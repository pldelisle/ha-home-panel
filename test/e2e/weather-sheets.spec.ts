// The Weather sheets (spec 44, Dashboards 10; spec 15, pull request 2): `<hp-weather-forecast>` (the hero's: the last seven days, the alerts, the forecast and the season), `<hp-weather-sun>` and `<hp-weather-radar>`, each a sheet
// over the screen that `<hp-weather-pane>` draws only while it is open; `<hp-chart>` for the charts and `mountRadar` for the radar (the page's Radar card and its sheet). What a person reads, and what the sheets cost: each test proves a mechanism by what it
// saves or loads. A figure's history is in weather-history.spec.ts and the page in weather.spec.ts. Spec: docs/specs/15-weather.md, "The elements" and "Performance, by construction".
import {test, expect, CHUNK_URL, type House} from './fixtures';
import {AFTERNOON, FULL_CFG} from './houses';
import {setTheme} from './settings-controls';

test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON}});

const forecast = (house: House) => house.root().locator('hp-weather-forecast');
const canvases = (house: House) => forecast(house).locator('hp-chart .apexcharts-canvas');
const STATISTICS = 'recorder/statistics_during_period';
// the weather entity's own reading shows in the hero's big figure
const entityId = 'weather.springfield_forecast';
const warmer = () => ({attributes: {temperature: 9.1}});
const RADAR_URL = '**/hacsfiles/weather-radar-card/weather-radar-card.js';
const hero = (house: House) => house.root().locator('#hdash-weather > [data-key="weather:hero"]');
const radarCard = (house: House) => house.root().locator('#hdash-weather > [data-key="weather:radar"]');

// the Weather Radar Card is a third party's element: this stand-in counts how often it is made and keeps the configuration it is given
const FAKE_CARD = `
  window.radar = {created: 0, configs: []};
  customElements.define('weather-radar-card', class extends HTMLElement {
    constructor() { super(); window.radar.created++; }
    setConfig(config) { window.radar.configs.push(config); }
    set hass(value) { this.seen = value; }
  });`;

const toggleTheme = (house: House) => setTheme(house, 'dark');

// the Weather page: a tablet's tab, or a phone's More list
async function goToWeather(house: House) {
  if (test.info().project.name === 'phone') {
    await house.root().locator('#moretab').click();
    await house.root().locator('#morelist hp-stat-tile[key="weather"] button').click();
  } else await house.tab('weather');
  await expect(hero(house)).toBeVisible();
}
const openForecast = async (house: House) => {
  await goToWeather(house);
  await hero(house).locator('button.tap').click();
  await expect(forecast(house).locator('hp-sheet .sheet')).toBeVisible();
};

test('the hero opens the sheet: the title, the last seven days first, then the days and the three charts', async ({
  house,
}) => {
  await openForecast(house);
  await expect(forecast(house).locator('hp-sheet h2')).toHaveText('Weather');
  await expect(forecast(house).locator('.inner h3').first()).toHaveText('Last 7 days');
  await expect(canvases(house)).toHaveCount(3);
  await expect(forecast(house).locator('#wdays')).toHaveText('No daily forecast yet.');
  // what the old detail drew of the sun, the radar and the tiles is the cards' now, not the sheet's
  await expect(forecast(house).locator('.sunarc, .radar, button[data-wx]')).toHaveCount(0);
});

test('a chart put back in the sheet draws again, whether the library came while it was away or not', async ({
  house,
}) => {
  // hold the library back, take a chart off the sheet, let the library through, and put the chart back
  let release!: () => void;
  const gate = new Promise<void>(resolve => (release = resolve));
  await house.page.route(CHUNK_URL, async r => {
    await gate;
    await r.continue();
  });
  await openForecast(house);
  await expect(forecast(house).locator('hp-chart')).toHaveCount(3);
  await forecast(house)
    .locator('hp-chart')
    .first()
    .evaluate(chart => {
      const w = window as unknown as {away: {chart: Element; parent: Node}};
      w.away = {chart, parent: chart.parentNode!};
      chart.remove();
    });
  release();
  await expect(canvases(house)).toHaveCount(2);
  await house.page.evaluate(() => {
    const {chart, parent} = (window as unknown as {away: {chart: Element; parent: Node}}).away;
    parent.appendChild(chart);
  });
  await expect(canvases(house)).toHaveCount(3);
  // and a chart that had drawn, taken off and put back
  await forecast(house)
    .locator('hp-chart')
    .first()
    .evaluate(chart => {
      const parent = chart.parentNode!;
      chart.remove();
      parent.append(chart);
    });
  await expect(canvases(house)).toHaveCount(3);
});

test('a closed sheet holds no chart and no radar, and the page itself holds no chart', async ({house}) => {
  await openForecast(house);
  await expect(canvases(house)).toHaveCount(3);
  await house.page.keyboard.press('Escape');
  await expect(forecast(house)).toHaveCount(0);
  await expect(house.root().locator('hp-chart')).toHaveCount(0);
});

test('opening the sheet again within the hour asks the recorder once, and again when its statistics are fifteen minutes old', async ({
  house,
}) => {
  // the sheet asks the recorder for its own charts: its two calls are the ones that name the dew point and the gust
  const mine = async () =>
    (await house.asked(STATISTICS)).filter(m =>
      (m.statistic_ids as string[]).some(id =>
        ['sensor.springfield_dew_point', 'sensor.springfield_wind_gust'].includes(id),
      ),
    );
  await openForecast(house);
  await expect(canvases(house)).toHaveCount(3);
  expect(
    (await mine()).map(m => m.period),
    'the hours of the week and the days of the season',
  ).toEqual(['hour', 'day']);
  await house.page.keyboard.press('Escape');
  await expect(forecast(house)).toHaveCount(0);
  await hero(house).locator('button.tap').click();
  await expect(canvases(house)).toHaveCount(3);
  expect(await mine(), 'a second opening is the cache').toHaveLength(2);
  await house.clock.fastForward(16 * 60_000);
  await house.setState(entityId, warmer());
  await expect.poll(async () => (await mine()).length, 'older than the cache keeps them').toBe(4);
});

test("a change of the weather does not draw the charts again: the hours' points and the seven days are what they were", async ({
  house,
}) => {
  await openForecast(house);
  const hours = Array.from({length: 24}, (_, i) => ({
    datetime: new Date(Date.parse('2026-11-07T18:00:00Z') + i * 36e5).toISOString(),
    condition: 'cloudy',
    temperature: 5 + (i % 5),
    precipitation_probability: 10,
  }));
  await house.page.evaluate(entries => window.house.forecast('hourly', entries), hours);
  await expect(canvases(house)).toHaveCount(4);
  await house.mutations.reset();
  await house.setState(entityId, warmer());
  await expect(hero(house).locator('hp-weather-hero .fig')).toHaveText('9.1°');
  expect(await house.mutations.count('hp-chart'), 'mutations inside the charts').toBe(0);
});

test('a theme change draws the charts again with the new colours, and says nothing', async ({house}) => {
  // the sheet is modal, so the theme turns as the system's does: the setting is Auto, and the system is light
  await house.page.emulateMedia({colorScheme: 'light'});
  await setTheme(house, 'auto');
  await expect(house.root().locator('#app')).toHaveAttribute('data-theme', 'light');
  await house.page.keyboard.press('Escape');
  await openForecast(house);
  await expect(canvases(house)).toHaveCount(3);
  await canvases(house)
    .first()
    .evaluate(canvas => canvas.setAttribute('data-old', ''));
  await house.page.emulateMedia({colorScheme: 'dark'});
  await expect(house.root().locator('#app')).toHaveAttribute('data-theme', 'dark');
  await expect(forecast(house).locator('.apexcharts-canvas[data-old]')).toHaveCount(0);
  await expect(canvases(house)).toHaveCount(3);
  await expect(house.root().locator('#toast')).toBeHidden();
});

test('a failed chunk load says so once for all the charts', async ({house}) => {
  await house.page.route(CHUNK_URL, r => r.abort());
  // the toast event, counted where it starts: the shell stops it at its frame
  await house.page.evaluate(() => {
    const w = window as unknown as {toasts: number};
    w.toasts = 0;
    document.addEventListener('toast', () => w.toasts++, true);
  });
  await goToWeather(house);
  await hero(house).locator('button.tap').click();
  await expect(house.root().locator('#toast')).toContainText('Charts library failed to load');
  expect(await house.page.evaluate(() => (window as unknown as {toasts: number}).toasts)).toBe(1);
  await expect(canvases(house)).toHaveCount(0);
});

test('a tile asks once for its history, and the hero once for its sheet', async ({house}) => {
  await goToWeather(house);
  await house.page.evaluate(() => {
    const w = window as unknown as {requests: string[]};
    w.requests = [];
    document.addEventListener('sheet-request', e => w.requests.push(JSON.stringify((e as CustomEvent).detail)), true);
  });
  await house.root().locator('#hdash-weather > [data-key="weather:figure:wind"] button.tap').click();
  await expect(house.root().locator('hp-weather-history hp-sheet h2')).toHaveText('Wind');
  await house.page.keyboard.press('Escape');
  await hero(house).locator('button.tap').click();
  await expect(forecast(house).locator('hp-sheet h2')).toHaveText('Weather');
  expect(await house.page.evaluate(() => (window as unknown as {requests: string[]}).requests)).toEqual([
    '{"id":"weather.history","detail":{"key":"wind"}}',
    '{"id":"weather.forecast"}',
  ]);
});

test('the Sun sheet draws the day: the arc, the daylight, and the sunrise, the solar noon and the sunset', async ({
  house,
}) => {
  await goToWeather(house);
  await house.root().locator('#hdash-weather > [data-key="weather:sun"] button.tap').click();
  const sun = house.root().locator('hp-weather-sun');
  await expect(sun.locator('hp-sheet h2')).toHaveText('Sun');
  await expect(sun.locator('.sunarc')).toBeVisible();
  await expect(sun.locator('.events .k, .tiles .k')).toHaveText(['Sunrise', 'Solar noon', 'Sunset']);
  await expect(sun.locator('hp-sheet [slot="sub"]').first()).toContainText('of daylight');
});

test.describe('the radar', () => {
  test('says it did not load, in the words of the catalog, when the card is not installed', async ({house}) => {
    await goToWeather(house);
    await expect(radarCard(house).locator('.rnote')).toHaveText(
      "Weather Radar Card didn't load. Check that it is still installed in HACS.",
    );
  });

  test('is mounted once while the page is shown, again only when the theme changes, and taken down with the page', async ({
    house,
  }) => {
    await house.page.route(RADAR_URL, r => r.fulfill({contentType: 'text/javascript', body: FAKE_CARD}));
    await goToWeather(house);
    await expect(radarCard(house).locator('weather-radar-card')).toHaveCount(1);
    await house.setState(entityId, warmer());
    await expect(hero(house).locator('hp-weather-hero .fig')).toHaveText('9.1°');
    const radar = () =>
      house.page.evaluate(
        () => (window as unknown as {radar: {created: number; configs: {map_style: string}[]}}).radar,
      );
    expect((await radar()).created, 'a change of the weather leaves the map running').toBe(1);
    await toggleTheme(house);
    await expect.poll(async () => (await radar()).created).toBe(2);
    expect((await radar()).configs.map(c => c.map_style)).toEqual(['Grey', 'GreyDark']);
    await house.tab('home');
    await expect(house.root().locator('weather-radar-card')).toHaveCount(0);
  });

  test('the card’s title row opens the map larger, which mounts its own and lets it go on close', async ({house}) => {
    await house.page.route(RADAR_URL, r => r.fulfill({contentType: 'text/javascript', body: FAKE_CARD}));
    await goToWeather(house);
    await expect(radarCard(house).locator('weather-radar-card')).toHaveCount(1);
    await radarCard(house).getByRole('button', {name: /Radar/}).click();
    const sheet = house.root().locator('hp-weather-radar');
    await expect(sheet.locator('hp-sheet h2')).toHaveText('Radar');
    await expect(sheet.locator('#wradar weather-radar-card')).toHaveCount(1);
    await house.page.keyboard.press('Escape');
    await expect(sheet).toHaveCount(0);
    await expect(radarCard(house).locator('weather-radar-card'), 'the card on the page stays').toHaveCount(1);
  });
});

test.describe('in French', () => {
  test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON, lang: 'fr'}});

  test('the sheet is in French from its first paint, the radar note too', async ({house}) => {
    await openForecast(house);
    await expect(forecast(house).getByRole('heading', {name: 'Prochaines 24 heures'})).toBeVisible();
    await house.page.keyboard.press('Escape');
    await goToWeather(house);
    await expect(radarCard(house).locator('.rnote')).toHaveText(
      "Weather Radar Card ne s'est pas chargée. Vérifiez qu'elle est toujours installée dans HACS.",
    );
  });
});

// spec 30, A11: under Liquid Glass an alert is glass like the cards, at every level (a translucent fill, the blur and the same rim), and solid with no shadow when transparency is reduced
test.describe('the alerts on glass', () => {
  test.use({
    houseOpts: {
      cfg: {
        ...FULL_CFG,
        entities: {...FULL_CFG.entities, warnings: 'sensor.ec_warnings', statements: 'sensor.ec_statements'},
      },
      time: AFTERNOON,
    },
  });

  test('a critical and an informative alert are glass, and solid under Reduce Transparency', async ({house}) => {
    await house.setState('sensor.ec_warnings', {state: '1', attributes: {alert_1: 'Winter storm warning'}});
    await house.setState('sensor.ec_statements', {state: '1', attributes: {alert_1: 'Special weather statement'}});
    await openForecast(house);
    const alerts = forecast(house).locator('.walert');
    await expect(alerts).toHaveCount(2);
    await expect(alerts.first()).toHaveClass(/\bcrit\b/);
    await expect(alerts.last()).toHaveClass(/\bok\b/);
    const read = () =>
      alerts.evaluateAll(nodes =>
        nodes.map(node => {
          const style = getComputedStyle(node);
          return {fill: style.backgroundColor, blur: style.backdropFilter, shadow: style.boxShadow};
        }),
      );
    const glass = await read();
    for (const {fill, blur, shadow} of glass) {
      expect(fill).toMatch(/^rgba\(.*, 0\.\d+\)$|^color\(srgb [^/]*\/ 0\.\d+\)$/);
      expect(blur).not.toBe('none');
      expect(shadow).not.toBe('none');
    }
    // the same rim at every level
    expect(new Set(glass.map(({shadow}) => shadow)).size).toBe(1);
    const cdp = await house.page.context().newCDPSession(house.page);
    await cdp.send('Emulation.setEmulatedMedia', {features: [{name: 'prefers-reduced-transparency', value: 'reduce'}]});
    expect(await house.page.evaluate(() => matchMedia('(prefers-reduced-transparency: reduce)').matches)).toBe(true);
    for (const {fill, blur, shadow} of await read()) {
      expect(fill).toMatch(/^rgb\(|^color\(srgb [^/]*\)$/);
      expect(blur).toBe('none');
      expect(shadow).toBe('none');
    }
  });

  test('the alerts are the bar’s chip, too: "2 alerts"', async ({house}) => {
    await house.setState('sensor.ec_warnings', {state: '1', attributes: {alert_1: 'Winter storm warning'}});
    await house.setState('sensor.ec_statements', {state: '1', attributes: {alert_1: 'Special weather statement'}});
    await goToWeather(house);
    await expect(house.root().locator('#pane-weather hp-header-bar .chip').filter({hasText: 'alert'})).toHaveText(
      '2 alerts',
    );
  });
});
