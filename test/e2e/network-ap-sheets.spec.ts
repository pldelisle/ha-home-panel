// The access point's sheet and a Wi-Fi network's history (spec 27, Network 16), over the Network dashboard on a tablet and a phone: a tap on an access point's tile opens its sheet (its state and devices, its airtime as a ring and its retries and model as lines),
// a tap on a Wi-Fi network's tile opens the history of its device count (the range tabs, a chart and the fewest, the average and the most). Both are over the screen on every shape (`overSheets`) and exist only while open. Each test proves a mechanism by what it
// draws, saves or sends. The house is the full test house: three access points (Hall AP with 4 devices, 22% airtime and 9 retries per 100 packets) and three Wi-Fi networks (Family has 4 devices).
// Spec: docs/specs/27-network.md, "Details open in sheets over the screen on every shape" and the sheets' ticket (#295).
import type {Locator} from '@playwright/test';
import {test, expect, type House} from './fixtures';
import {AFTERNOON, FULL_CFG} from './houses';

test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON, frozen: true}});

const STATISTICS = 'recorder/statistics_during_period';
const FAMILY_ID = 'sensor.wlan_family_clients';
const HALL = 'network:ap:u_ap1';
const FAMILY = `network:wifi:${FAMILY_ID}`;

const tap = (house: House, key: string) =>
  house.root().locator(`#pane-network hp-network-item[data-key="${key}"] hp-stat-tile button`);
const apSheet = (house: House) => house.root().locator('hp-ap-sheet');
const apHost = (house: House) => apSheet(house).locator('hp-sheet');
const history = (house: House) => house.root().locator('hp-network-tile-history');
const historyHost = (house: House) => history(house).locator('hp-sheet');
const tab = (house: House, name: string) => history(house).locator('[role="tab"]', {hasText: name});
// the sheet's own sub-line: the kit's header draws the slotted text again in its shadow, as a second `[slot="sub"]`
const subOf = (host: Locator) => host.locator('> [slot="sub"]');
const fact = (house: House, id: string) => apSheet(house).locator(`[data-fact="${id}"]`);
// a line's label and what it says
const said = (house: House, id: string) => fact(house, id).locator('dt, dd');

// the history's own requests: the ones that name the network's count
const mine = async (house: House) =>
  (await house.asked(STATISTICS)).filter(m => (m.statistic_ids as string[]).includes(FAMILY_ID));

test.describe('the access point’s sheet', () => {
  test.beforeEach(({house}) => house.tab('network'));

  test('a tap on the tile opens it over the page: the access point’s name, its state with its devices, its airtime as a ring and its lines', async ({
    house,
  }) => {
    await expect(apSheet(house)).toHaveCount(0);
    await tap(house, HALL).click();
    await expect(apHost(house).locator('.sheet')).toBeVisible();
    await expect(apHost(house).locator('h2')).toHaveText('Hall AP');
    await expect(subOf(apHost(house))).toHaveText('Online · 4 devices');
    const ring = apSheet(house).locator('[data-ring="airtime"]');
    await expect(ring.locator('.fig')).toHaveText('22%');
    await expect(ring.locator('.lab')).toHaveText('Airtime');
    await expect
      .poll(() => ring.locator('hp-ring').evaluate((el: HTMLElement & {value: number}) => el.value))
      .toBeCloseTo(0.22);
    await expect(said(house, 'devices')).toHaveText(['Devices', '4']);
    await expect(said(house, 'retries')).toHaveText(['Retries', '9 per 100 packets']);
    await expect(said(house, 'model')).toHaveText(['Model', 'U7LR']);
    // the test house gives its access points no CPU, memory, uptime or firmware: the sheet has no ring and no line for what it lacks
    await expect(apSheet(house).locator('[data-ring]')).toHaveCount(1);
    await expect(apSheet(house).locator('[data-fact]')).toHaveCount(3);
    await expect(apSheet(house).locator('.note')).toHaveCount(0);
  });

  test('each access point’s sheet is its own: the airtime and the retries are the ones the bridge has for it', async ({
    house,
  }) => {
    await tap(house, 'network:ap:u_ap2').click();
    await expect(apHost(house).locator('h2')).toHaveText('Upstairs AP');
    await expect(apSheet(house).locator('[data-ring="airtime"] .fig')).toHaveText('35%');
    await expect(said(house, 'retries')).toHaveText(['Retries', '17 per 100 packets']);
    await expect(said(house, 'devices')).toHaveText(['Devices', '3']);
  });

  test('follows the house while it is open: a new airtime moves the ring, an offline state leaves the readings out and says so', async ({
    house,
  }) => {
    await tap(house, HALL).click();
    await expect(apSheet(house).locator('[data-ring="airtime"] .fig')).toHaveText('22%');
    await house.setState('sensor.network_ap_airtime', {
      state: '71',
      attributes: {
        result: [
          {metric: {name: 'Hall AP', mac: 'aa:bb:cc:00:00:03'}, value: [1_700_000_000, '71']},
          {metric: {name: 'Upstairs AP', mac: 'aa:bb:cc:00:00:04'}, value: [1_700_000_000, '35']},
        ],
      },
    });
    await expect(apSheet(house).locator('[data-ring="airtime"] .fig')).toHaveText('71%');
    await house.setState('sensor.hall_ap_state', {state: 'disconnected'});
    await expect(subOf(apHost(house))).toHaveText('Offline');
    await expect(apSheet(house).locator('.note')).toHaveText(
      'This access point is not online, so its readings are left out.',
    );
    await expect(apSheet(house).locator('[data-ring]')).toHaveCount(0);
    await expect(fact(house, 'devices')).toHaveCount(0);
    await expect(fact(house, 'retries')).toHaveCount(0);
    await expect(fact(house, 'model')).toHaveCount(1);
    await house.setState('sensor.hall_ap_state', {state: 'connected'});
    await expect(apSheet(house).locator('[data-ring="airtime"] .fig')).toHaveText('71%');
  });

  test('is a read: opening it, and closing it, send no command and no toast, and cost the recorder nothing', async ({
    house,
  }) => {
    await house.page.evaluate(() => {
      const w = window as unknown as {heard: string[]};
      w.heard = [];
      for (const type of ['sheet-request', 'sheet-dismiss', 'toast'])
        document.addEventListener(
          type,
          e => w.heard.push(`${type} ${JSON.stringify((e as CustomEvent).detail)}`),
          true,
        );
    });
    await tap(house, HALL).click();
    await expect(apHost(house).locator('.sheet')).toBeVisible();
    await apHost(house).locator('.close').click();
    await expect(apSheet(house)).toHaveCount(0);
    expect(await house.page.evaluate(() => (window as unknown as {heard: string[]}).heard)).toEqual([
      'sheet-request {"id":"network.ap","detail":{"key":"u_ap1"}}',
      'sheet-dismiss {"id":"network.ap"}',
    ]);
    // the sheet reads what the page has: no history is asked for it (the access point's airtime and retries are sensors of the bridge's, which keep no statistics)
    expect(
      (await house.asked(STATISTICS)).filter(m =>
        (m.statistic_ids as string[]).some(id => /_ap_|wlan|network/.test(id)),
      ),
    ).toEqual([]);
    expect(house.calls).toEqual([]);
  });

  test('Escape closes it and gives the focus back to the tile that opened it', async ({house}) => {
    await tap(house, HALL).focus();
    await house.page.keyboard.press('Enter');
    await expect(apHost(house).locator('.sheet')).toBeVisible();
    await house.page.keyboard.press('Escape');
    await expect(apSheet(house)).toHaveCount(0);
    await expect(tap(house, HALL)).toBeFocused();
  });

  test('an access point Home Assistant stops listing closes its sheet', async ({house}) => {
    await tap(house, 'network:ap:u_ap3').click();
    await expect(apHost(house).locator('h2')).toHaveText('Garden AP');
    // the integration's entities of the device are turned off in Home Assistant: the registry no longer lists it
    for (const [id, key] of [
      ['sensor.garden_ap_state', 'device_state'],
      ['sensor.garden_ap_clients', 'device_clients'],
      ['sensor.garden_ap_uplink_mac', 'device_uplink_mac'],
    ])
      await house.register(id, {platform: 'unifi', device_id: 'u_ap3', translation_key: key, disabled_by: 'user'});
    await expect(apSheet(house)).toHaveCount(0);
  });
});

test.describe('the access point’s sheet in French', () => {
  test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON, frozen: true, lang: 'fr'}});

  test('says its words and figures in Québec French', async ({house}) => {
    await house.tab('network');
    await tap(house, HALL).click();
    await expect(subOf(apHost(house))).toHaveText('En ligne · 4 appareils');
    await expect(apSheet(house).locator('[data-ring="airtime"] .lab')).toHaveText('Occupation');
    await expect(said(house, 'retries').nth(1)).toHaveText('9 par 100 paquets');
  });
});

test.describe('a Wi-Fi network’s history', () => {
  test.beforeEach(({house}) => house.tab('network'));

  test('a tap on the tile opens it: the network’s name and how many devices are on it now, the four tabs with the day chosen, the chart and the three figures', async ({
    house,
  }) => {
    await expect(history(house)).toHaveCount(0);
    await tap(house, FAMILY).click();
    await expect(historyHost(house).locator('.sheet')).toBeVisible();
    await expect(historyHost(house).locator('h2')).toHaveText('Family');
    await expect(subOf(historyHost(house))).toHaveText('4 devices now');
    await expect(history(house).locator('[role="tab"]')).toHaveText(['Day', 'Week', 'Month', 'Year']);
    await expect(history(house).locator('[role="tab"][aria-selected="true"]')).toHaveText('Day');
    await expect(history(house).locator('.inner h3').first()).toHaveText('Devices on Family, last 24 hours');
    await expect(history(house).locator('hp-chart .apexcharts-canvas')).toBeVisible();
    await expect(history(house).locator('.tile .k')).toHaveText(['Fewest devices', 'Average', 'Most devices']);
    await expect(history(house).locator('.tile .v')).toHaveCount(3);
  });

  test('is one request to the recorder for the network’s count: Week asks again, going back to the Day is the cache, and so is the next opening', async ({
    house,
  }) => {
    await tap(house, FAMILY).click();
    await expect(history(house).locator('hp-chart .apexcharts-canvas')).toBeVisible();
    expect((await mine(house)).map(m => [m.period, m.statistic_ids])).toEqual([['5minute', [FAMILY_ID]]]);
    // the keyboard chooses a tab as a click does
    await tab(house, 'Week').focus();
    await house.page.keyboard.press('Enter');
    await expect(history(house).locator('[role="tab"][aria-selected="true"]')).toHaveText('Week');
    await expect(history(house).locator('.inner h3').first()).toHaveText('Devices on Family, last 7 days');
    await expect.poll(async () => (await mine(house)).length).toBe(2);
    await tab(house, 'Day').click();
    await expect(history(house).locator('.inner h3').first()).toHaveText('Devices on Family, last 24 hours');
    await expect(history(house).locator('hp-chart .apexcharts-canvas')).toBeVisible();
    expect((await mine(house)).length, 'the day again').toBe(2);
    // closed and opened again, the sheet starts at the day and the cache answers
    await historyHost(house).locator('.close').click();
    await expect(history(house)).toHaveCount(0);
    await tap(house, FAMILY).click();
    await expect(history(house).locator('hp-chart .apexcharts-canvas')).toBeVisible();
    expect((await mine(house)).length, 'the next opening').toBe(2);
    expect(
      house.chunkRequests.filter(u => !/\/chunks\/objects-/.test(u)),
      'the chart library',
    ).toHaveLength(1);
  });

  test('a year is the daily statistics', async ({house}) => {
    await tap(house, FAMILY).click();
    await tab(house, 'Year').click();
    await expect(history(house).locator('.inner h3').first()).toHaveText('Devices on Family, last 12 months');
    await expect.poll(async () => (await mine(house)).map(m => m.period)).toEqual(['5minute', 'day']);
    await expect(history(house).locator('hp-chart .apexcharts-canvas')).toBeVisible();
  });

  test('the count now follows the house while it is open', async ({house}) => {
    await tap(house, FAMILY).click();
    await expect(subOf(historyHost(house))).toHaveText('4 devices now');
    await house.setState(FAMILY_ID, {state: '1'});
    await expect(subOf(historyHost(house))).toHaveText('1 device now');
  });

  test('opening it, choosing a range and closing it are one request and one dismissal and no toast, and closing frees the chart', async ({
    house,
  }) => {
    await house.page.evaluate(() => {
      const w = window as unknown as {heard: string[]};
      w.heard = [];
      for (const type of ['sheet-request', 'sheet-dismiss', 'toast'])
        document.addEventListener(
          type,
          e => w.heard.push(`${type} ${JSON.stringify((e as CustomEvent).detail)}`),
          true,
        );
    });
    await tap(house, FAMILY).click();
    await expect(history(house).locator('hp-chart .apexcharts-canvas')).toBeVisible();
    await tab(house, 'Month').click();
    await expect(history(house).locator('.inner h3').first()).toHaveText('Devices on Family, last 30 days');
    await historyHost(house).locator('.close').click();
    await expect(history(house)).toHaveCount(0);
    await expect(house.root().locator('hp-chart')).toHaveCount(0);
    expect(await house.page.evaluate(() => (window as unknown as {heard: string[]}).heard)).toEqual([
      `sheet-request {"id":"network.tile","detail":{"key":"${FAMILY_ID}"}}`,
      'sheet-dismiss {"id":"network.tile"}',
    ]);
    expect(house.calls).toEqual([]);
  });

  test('a range whose read failed says so, and is asked again when it is chosen again', async ({house}) => {
    await house.page.evaluate(() => window.house.failStatistics('5minute'));
    await tap(house, FAMILY).click();
    await expect(history(house).locator('.inner').first()).toContainText('History is not available right now.');
    await expect(history(house).locator('hp-chart')).toHaveCount(0);
    await house.page.evaluate(() => window.house.failStatistics(null));
    await tab(house, 'Week').click();
    await expect(history(house).locator('hp-chart .apexcharts-canvas')).toBeVisible();
    await tab(house, 'Day').click();
    await expect(history(house).locator('hp-chart .apexcharts-canvas')).toBeVisible();
    expect((await mine(house)).filter(m => m.period === '5minute').length, 'asked again').toBe(2);
    // the failure was logged, once, and the fixture would fail on it
    expect(house.errors).toEqual([expect.stringContaining('home-panel network history')]);
    house.errors.length = 0;
  });

  test('a range the recorder has no row for says there is no history yet, and draws no chart', async ({house}) => {
    await house.page.evaluate(() => window.house.emptyStatistics(true));
    await tap(house, FAMILY).click();
    await expect(history(house).locator('.loading')).toHaveText(
      'No history yet. It fills in as Home Assistant records the next hour.',
    );
    await expect(history(house).locator('hp-chart')).toHaveCount(0);
    await expect(history(house).locator('.tile')).toHaveCount(0);
  });

  test('Escape closes it and gives the focus back to the tile that opened it', async ({house}) => {
    await tap(house, FAMILY).focus();
    await house.page.keyboard.press('Enter');
    await expect(historyHost(house).locator('.sheet')).toBeVisible();
    await house.page.keyboard.press('Escape');
    await expect(history(house)).toHaveCount(0);
    await expect(tap(house, FAMILY)).toBeFocused();
  });

  test('a network Home Assistant stops listing closes its sheet', async ({house}) => {
    await tap(house, FAMILY).click();
    await expect(historyHost(house).locator('h2')).toHaveText('Family');
    await house.register(FAMILY_ID, {
      platform: 'unifi',
      device_id: 'u_wlan_family',
      translation_key: 'wlan_clients',
      disabled_by: 'user',
    });
    await expect(history(house)).toHaveCount(0);
  });
});

test.describe('a Wi-Fi network’s history in French', () => {
  test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON, frozen: true, lang: 'fr'}});

  test('says its words in Québec French', async ({house}) => {
    await house.tab('network');
    await tap(house, FAMILY).click();
    await expect(subOf(historyHost(house))).toHaveText('4 appareils en ce moment');
    await expect(history(house).locator('[role="tab"]')).toHaveText(['Jour', 'Semaine', 'Mois', 'Année']);
    await expect(history(house).locator('.inner h3').first()).toHaveText('Appareils sur Family, dernières 24 heures');
    await expect(history(house).locator('.tile .k')).toHaveText(['Moins d’appareils', 'Moyenne', 'Plus d’appareils']);
  });
});
