// The Weather sheets (spec 44, Dashboards 10; spec 15): `<hp-weather-sheet>` (one detail sheet for every card, by day: the Conditions sheet keeps the hero's seven days and season, the alerts and the forecast's charts under its day view) and `<hp-weather-radar>`, each a sheet
// over the screen that `<hp-weather-pane>` draws only while it is open; `mountRadar` for the radar (the page's Radar card and its sheet). What a person reads, and what the sheets cost: each test proves a mechanism by what it saves or loads. The day views are in
// weather-detail.spec.ts, a figure's history in weather-history.spec.ts and the page in weather.spec.ts. Spec: docs/specs/15-weather.md, "The elements" and "Performance, by construction".
import {test, expect, chromiumOnly, type House} from './fixtures';
import {AFTERNOON, FULL_CFG} from './houses';
import {setTheme} from './settings-controls';

test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON}});

const forecast = (house: House) => house.root().locator('hp-weather-sheet hp-weather-forecast');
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
  if (test.info().project.name.startsWith('phone')) {
    await house.root().locator('#moretab').click();
    await house.root().locator('#morelist hp-stat-tile[key="weather"] button').click();
  } else await house.tab('weather');
  await expect(hero(house)).toBeVisible();
}
const openForecast = async (house: House) => {
  await goToWeather(house);
  await hero(house).locator('button.tap').click();
  await expect(house.root().locator('hp-weather-sheet hp-sheet .sheet')).toBeVisible();
};

test('the hero opens the Conditions sheet: the days first, the charts, then the last seven days and the forecast', async ({
  house,
}) => {
  await openForecast(house);
  const sheet = house.root().locator('hp-weather-sheet');
  await expect(sheet.locator('hp-sheet h2')).toHaveText('Conditions');
  await expect(sheet.getByRole('tablist', {name: 'Days'})).toBeVisible();
  await expect(sheet.locator('.chart-card h3')).toHaveText(['Temperature', 'Chance of precipitation', 'Wind (km/h)']);
  await expect(forecast(house).locator('.inner h3').first()).toHaveText('Last 7 days');
  // what the old detail drew of the sun, the radar and the tiles is the cards' now, not the sheet's
  await expect(forecast(house).locator('.sunarc, .radar, button[data-wx]')).toHaveCount(0);
});

test('a closed sheet holds nothing, and the page itself holds no chart', async ({house}) => {
  await openForecast(house);
  await house.page.keyboard.press('Escape');
  await expect(house.root().locator('hp-weather-sheet')).toHaveCount(0);
  await expect(house.root().locator('hp-chart')).toHaveCount(0);
});

test('opening the sheet again within the hour asks the recorder once, and again when its statistics are fifteen minutes old', async ({
  house,
}) => {
  // the sheet asks the recorder for the hours of its day: the call that names the dew point and the gust
  const mine = async () =>
    (await house.asked(STATISTICS)).filter(m =>
      (m.statistic_ids as string[]).some(id =>
        ['sensor.springfield_dew_point', 'sensor.springfield_wind_gust'].includes(id),
      ),
    );
  await openForecast(house);
  await expect.poll(async () => (await mine()).length).toBeGreaterThan(0);
  const first = (await mine()).length;
  await house.page.keyboard.press('Escape');
  await hero(house).locator('button.tap').click();
  await expect(house.root().locator('hp-weather-sheet hp-sheet .sheet')).toBeVisible();
  expect((await mine()).length, 'a second opening is the cache').toBe(first);
  await house.clock.fastForward(16 * 60_000);
  await house.setState(entityId, warmer());
  await expect.poll(async () => (await mine()).length, 'older than the cache asks again').toBeGreaterThan(first);
});

test('a card asks once for its sheet, with its kind, and the day when it names one', async ({house}) => {
  await goToWeather(house);
  await house.page.evaluate(() => {
    const w = window as unknown as {requests: string[]};
    w.requests = [];
    document.addEventListener('sheet-request', e => w.requests.push(JSON.stringify((e as CustomEvent).detail)), true);
  });
  await house.root().locator('#hdash-weather > [data-key="weather:figure:wind"] button.tap').click();
  await expect(house.root().locator('hp-weather-sheet hp-sheet h2')).toHaveText('Wind');
  await house.page.keyboard.press('Escape');
  await hero(house).locator('button.tap').click();
  await expect(house.root().locator('hp-weather-sheet hp-sheet h2')).toHaveText('Conditions');
  const requests = await house.page.evaluate(() => (window as unknown as {requests: string[]}).requests);
  expect(requests.map(r => JSON.parse(r) as unknown)).toEqual([
    {id: 'weather.sheet', detail: {kind: 'wind'}},
    {id: 'weather.sheet', detail: {kind: 'conditions'}},
  ]);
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
    await expect(house.root().locator('hp-weather-sheet hp-sheet h2')).toHaveText('Conditions');
    await expect(house.root().locator('hp-weather-sheet').getByRole('tablist', {name: 'Jours'})).toBeVisible();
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
    chromiumOnly('Playwright has no reduced transparency in any engine, so the test asks Chromium through CDP');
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
