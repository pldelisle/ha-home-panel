// The Thread signal on the Network page (spec 56): the health tile, the Thread card, the Thread sheet in its three arrangements with Issues and the search, the device sheet with both directions and the 24-hour chart, Name for an admin, and the connection map's
// parents. The house is the Thread test house (test/houses/thread.mjs, `house: 'thread'`): the connection-map house with the sensors of the Thread RSSI integration for ten devices; the clock is frozen so that "read 1 min ago" and the chart's axis are the same on every run.
// Each test proves a mechanism by what it draws or sends. Spec: docs/specs/56-thread-signal.md.
import {test, expect, fontsLoaded, tabletOnly, type House} from './fixtures';
import {AFTERNOON} from './houses';

test.use({houseOpts: {house: 'thread', time: AFTERNOON, frozen: true}});

const STATISTICS = 'recorder/statistics_during_period';
const UNNAMED_HUB = '0a1b2c3d4e5f3a1f';

const tile = (house: House) => house.root().locator('#pane-network hp-network-item[data-key="network:health:thread"]');
const card = (house: House) => house.root().locator('#pane-network hp-thread-card');
const sheet = (house: House) => house.root().locator('hp-thread-sheet');
const host = (house: House) => sheet(house).locator('hp-sheet');
const device = (house: House) => house.root().locator('hp-thread-device');
const rows = (scope: ReturnType<typeof card>) => scope.locator('button.th-row');
const names = (scope: ReturnType<typeof card>) => scope.locator('button.th-row .th-who b');
const group = (house: House, title: string) =>
  sheet(house).locator('section.th-group', {has: house.page.getByRole('heading', {name: title})});

const openSheet = async (house: House) => {
  await fontsLoaded(house);
  await house.tab('network');
  await card(house).getByRole('button', {name: 'See all 9 devices'}).click();
  await expect(host(house)).toHaveAttribute('open', '');
};

test.describe('the health tile', () => {
  test('says Fair and the worst problem, with the meter in words, and opens the Thread sheet', async ({house}) => {
    await house.tab('network');
    await expect(tile(house)).toContainText('Fair');
    await expect(tile(house)).toContainText('Thread · 1 weak link');
    await expect(tile(house)).toHaveAttribute('aria-label', 'Thread: Fair. Thread · 1 weak link');
    await tile(house).locator('hp-stat-tile button').click();
    await expect(host(house).locator('h2')).toHaveText('Thread');
    await expect(host(house).locator('> [slot="sub"]')).toHaveText('9 devices, grouped by the router they hear');
  });

  test('is in French on a French panel', async ({house}) => {
    await house.setLanguage('fr');
    await house.tab('network');
    await expect(tile(house)).toContainText('Moyen');
    await expect(tile(house)).toContainText('Thread · 1 lien faible');
  });
});

test.describe('the Thread card', () => {
  test('counts the devices and border routers, the four figures, and lists what needs attention, the ones not answering first', async ({
    house,
  }) => {
    await house.tab('network');
    await expect(card(house).locator('.th-sub')).toHaveText(
      /^9 devices · 3 border routers · read \d+ min ago$|^9 devices · 3 border routers · read just now$/,
    );
    await expect(card(house).locator('.th-figure')).toHaveText([
      '3 Good links',
      '3 Fair links',
      '1 Weak link',
      '1 Not answering',
    ]);
    await expect(card(house).getByRole('button', {name: '5 issues'})).toBeVisible();
    await expect(names(card(house))).toHaveText(['Side door', 'Garage door sensor', 'Hall repeater', 'Hall motion']);
  });

  test('a row says the signal in words, never by colour alone', async ({house}) => {
    await house.tab('network');
    await expect(rows(card(house)).nth(1)).toHaveAccessibleName(
      'Weak signal, -89 dBm heard by Garage door sensor, -86 dBm heard by Bureau lamp',
    );
    await expect(rows(card(house)).nth(0)).toHaveAccessibleName(/^Side door, Not answering, Last heard 3 h ago$/);
    await expect(rows(card(house)).nth(1).locator('.th-par')).toHaveText('Parent');
  });

  test('Issues opens the sheet with Issues on, and See all with it off', async ({house}) => {
    await fontsLoaded(house);
    await house.tab('network');
    await card(house).getByRole('button', {name: '5 issues'}).click();
    await expect(sheet(house).locator('button.th-issues')).toHaveAttribute('aria-pressed', 'true');
    await house.page.keyboard.press('Escape');
    await expect(sheet(house)).toHaveCount(0);
    await card(house).getByRole('button', {name: 'See all 9 devices'}).click();
    await expect(sheet(house).locator('button.th-issues')).toHaveAttribute('aria-pressed', 'false');
  });

  test('On the map opens the connection map with the Thread filter on', async ({house}) => {
    test.skip(house.page.viewportSize()!.width < 700, 'the phone draws the outline, which its own spec covers');
    await house.tab('network');
    await card(house).getByRole('button', {name: 'On the map'}).click();
    const map = house.root().locator('hp-connection-map');
    await expect(map.locator('button.chip[data-chip="thread"]')).toHaveAttribute('aria-pressed', 'true');
  });
});

test.describe('the Thread sheet', () => {
  test('by router: the border routers first, each router with its devices, the bars and both readings', async ({
    house,
  }) => {
    await openSheet(house);
    await expect(sheet(house).locator('section.th-group h3')).toHaveText([
      'Border router ·3a1f',
      'Border router ·90b2',
      'Den speaker',
      'Bureau lamp',
      'Hall repeater',
      'Other devices',
    ]);
    const bureau = group(house, 'Bureau lamp');
    await expect(bureau.locator('button.th-row .th-who b')).toHaveText([
      'Den speaker',
      'Garage door sensor',
      'Hall repeater',
    ]);
    await expect(bureau.locator('button.th-row[data-key="n_garage_door_sensor"]')).toHaveAttribute(
      'data-rating',
      'weak',
    );
    await expect(bureau.locator('button.th-row[data-key="n_garage_door_sensor"] .th-dbm')).toHaveText('-89/-86');
  });

  test('weakest first is one list; rooms group by room; the arrangement is a control, not a page', async ({house}) => {
    await openSheet(house);
    await host(house).getByRole('radio', {name: 'Weakest first'}).click();
    await expect(sheet(house).locator('section.th-group')).toHaveCount(1);
    await expect(sheet(house).locator('button.th-row .th-who b').first()).toHaveText('Side door');
    await host(house).getByRole('radio', {name: 'Rooms'}).click();
    await expect(sheet(house).locator('section.th-group h3')).toContainText(['Garage', 'Kitchen']);
  });

  test('Issues keeps the five devices that need attention', async ({house}) => {
    await openSheet(house);
    await host(house).getByRole('radio', {name: 'Weakest first'}).click();
    await sheet(house).locator('button.th-issues').click();
    await expect(sheet(house).locator('button.th-issues')).toHaveAttribute('aria-pressed', 'true');
    await expect(sheet(house).locator('button.th-row')).toHaveCount(5);
  });

  test('the search keeps the names it finds (a tablet’s field: a phone has none)', async ({house}) => {
    tabletOnly();
    await openSheet(house);
    await host(house).getByRole('radio', {name: 'Weakest first'}).click();
    await sheet(house).getByRole('searchbox').fill('GARAGE');
    await expect(sheet(house).locator('button.th-row .th-who b')).toHaveText(['Garage door sensor']);
    await sheet(house).getByRole('searchbox').fill('zzz');
    await expect(sheet(house).locator('.th-empty')).toHaveText('No device matches');
  });

  test('in Québec French', async ({house}) => {
    await house.setLanguage('fr');
    await fontsLoaded(house);
    await house.tab('network');
    await card(house).getByRole('button', {name: 'Voir les 9 appareils'}).click();
    await expect(host(house).getByRole('radio', {name: 'Plus faibles d’abord'})).toBeVisible();
    await expect(sheet(house).locator('section.th-group h3')).toContainText(['Routeur de périphérie ·3a1f']);
  });
});

test.describe('Name', () => {
  test('an admin names an unnamed border router: the key is read, then the config is written with the name, and the group takes it', async ({
    house,
  }) => {
    await openSheet(house);
    const hub = group(house, 'Border router ·3a1f');
    await hub.locator('button.th-name').click();
    await hub.getByLabel('Name of this border router').fill(' Hall hub ');
    await hub.getByRole('button', {name: 'Save'}).click();
    await expect(sheet(house).locator('section.th-group h3')).toContainText(['Hall hub']);
    const writes = house.ws.filter(m => m.type === 'frontend/set_system_data' && m.key === 'home_panel_config');
    expect(writes.at(-1)?.value).toEqual({
      version: 1,
      config: {network: {thread: {names: {[UNNAMED_HUB]: 'Hall hub'}}}},
    });
    await expect(group(house, 'Hall hub').locator('button.th-name')).toHaveCount(0);
  });

  test('Escape closes the field and not the sheet, and Cancel leaves the config alone', async ({house}) => {
    await openSheet(house);
    const hub = group(house, 'Border router ·3a1f');
    await hub.locator('button.th-name').click();
    await hub.getByLabel('Name of this border router').press('Escape');
    await expect(hub.getByLabel('Name of this border router')).toHaveCount(0);
    await expect(host(house)).toHaveAttribute('open', '');
    expect(house.ws.filter(m => m.key === 'home_panel_config')).toEqual([]);
  });
});

test.describe('a person who is not an admin', () => {
  test.use({houseOpts: {house: 'thread', time: AFTERNOON, frozen: true, admin: false}});

  test('sees no Name button', async ({house}) => {
    await openSheet(house);
    await expect(sheet(house).locator('button.th-name')).toHaveCount(0);
  });

  test('gets no link to the device in Home Assistant', async ({house}) => {
    await openSheet(house);
    await group(house, 'Bureau lamp').locator('button.th-row[data-key="n_garage_door_sensor"]').click();
    await expect(device(house).locator('hp-sheet h2')).toHaveText('Garage door sensor');
    await expect(device(house).getByRole('link', {name: 'In Home Assistant'})).toHaveCount(0);
  });
});

test.describe('a border router the config names', () => {
  test.use({
    houseOpts: {
      house: 'thread',
      time: AFTERNOON,
      frozen: true,
      cfg: {network: {thread: {names: {[UNNAMED_HUB]: 'Hall hub'}}}},
    },
  });

  test('has its name everywhere, and no Name button of its own', async ({house}) => {
    await house.tab('network');
    await expect(card(house).locator('.th-sub')).toContainText('3 border routers');
    await card(house).getByRole('button', {name: 'See all 9 devices'}).click();
    await expect(sheet(house).locator('section.th-group h3').first()).toHaveText('Border router ·90b2');
    await expect(sheet(house).locator('section.th-group h3')).toContainText(['Hall hub']);
    await expect(group(house, 'Hall hub').locator('button.th-name')).toHaveCount(0);
  });
});

test.describe('the device sheet', () => {
  const openGarage = async (house: House) => {
    await openSheet(house);
    await group(house, 'Bureau lamp').locator('button.th-row[data-key="n_garage_door_sensor"]').click();
    await expect(device(house).locator('hp-sheet')).toHaveAttribute('open', '');
  };

  test('says both directions, each rated by what that side heard, the facts, and the chart of the last 24 hours', async ({
    house,
  }) => {
    await openGarage(house);
    await expect(device(house).locator('hp-sheet h2')).toHaveText('Garage door sensor');
    await expect(device(house).locator('.th-card')).toHaveCount(2);
    await expect(device(house).locator('.th-card[data-dir="heard"]')).toHaveAccessibleName(
      'Garage door sensor hears Bureau lamp: -89 dBm, Weak',
    );
    await expect(device(house).locator('.th-card[data-dir="heardBy"]')).toHaveAccessibleName(
      'Bureau lamp hears Garage door sensor: -86 dBm, Weak',
    );
    await expect(device(house).locator('hp-chart .apexcharts-canvas')).toBeVisible();
    await expect(device(house).locator('.legend span')).toHaveText([
      'Received by Garage door sensor',
      'Received by Bureau lamp',
    ]);
    const reads = (await house.asked(STATISTICS)).filter(m =>
      (m.statistic_ids as string[]).includes('sensor.garage_door_sensor_thread_heard'),
    );
    expect(reads.map(m => [m.period, [...(m.statistic_ids as string[])].sort()])).toEqual([
      ['5minute', ['sensor.garage_door_sensor_thread_heard', 'sensor.garage_door_sensor_thread_heard_by']],
    ]);
  });

  test('Back returns to the sheet it came from, in the arrangement it was', async ({house}) => {
    await openSheet(house);
    await host(house).getByRole('radio', {name: 'Weakest first'}).click();
    await sheet(house).locator('button.th-row[data-key="n_garage_door_sensor"]').click();
    await device(house).getByRole('button', {name: 'Back'}).click();
    await expect(host(house).getByRole('radio', {name: 'Weakest first'})).toBeChecked();
    await expect(device(house)).toHaveCount(0);
  });

  test('a device that does not answer says so and since when, and draws no cards', async ({house}) => {
    await house.tab('network');
    await rows(card(house)).first().click();
    await expect(device(house).locator('.th-silent')).toHaveText('Not answering. Last heard 3 h ago');
    await expect(device(house).locator('.th-card')).toHaveCount(0);
  });

  test('a router with several peers picks the link, and the chart follows it', async ({house}) => {
    await house.tab('network');
    await rows(card(house)).nth(2).click();
    await expect(device(house).locator('hp-sheet h2')).toHaveText('Hall repeater');
    const pick = device(house).getByLabel('Link to');
    await expect(pick.locator('option')).toHaveText(['Border router ·90b2', 'Bureau lamp', 'Den speaker']);
    await pick.selectOption({label: 'Bureau lamp'});
    await expect(device(house).locator('.th-card[data-dir="heard"]')).toHaveAccessibleName(
      /^Hall repeater hears Bureau lamp: -82 dBm/,
    );
    await expect(device(house).locator('hp-chart .apexcharts-canvas')).toBeVisible();
    const asked = (await house.asked(STATISTICS)).flatMap(m => m.statistic_ids as string[]);
    expect(asked).toContain('sensor.hall_repeater_thread_heard_bureau_lamp');
  });

  test('an admin gets the link to the device in Home Assistant', async ({house}) => {
    await openGarage(house);
    await expect(device(house).getByRole('link', {name: 'In Home Assistant'})).toHaveAttribute(
      'href',
      /\/config\/devices\/device\/t_garage$/,
    );
  });
});

test.describe('the connection map', () => {
  test('a Thread device hangs off its parent, a weak link is drawn in its own class, and the strip says the path and the signal', async ({
    house,
  }) => {
    test.skip(house.page.viewportSize()!.width < 700, 'the phone draws the outline, which its own spec covers');
    await fontsLoaded(house);
    await house.tab('network');
    await house.root().locator('#pane-network hp-network-map button.whole').click();
    const map = house.root().locator('hp-connection-map');
    await expect(map.locator('hp-connection-drawing g.node').first()).toBeVisible();
    await map.locator('button.chip[data-chip="thread"]').click();
    // the Den speaker has more devices than a hub shows: they fold into a count node, which opens in place
    await map.locator('g.node[data-id="@count:t_speaker"]').click();
    await expect(map.locator('hp-connection-drawing path.edge.weak')).toHaveCount(1);
    await map.locator('g.node[data-id="t_garage"]').click();
    await expect(map.locator('section.strip')).toContainText('Weak signal');
    await expect(map.locator('hp-connection-drawing svg[role="img"] title').first()).toBeAttached();
    await expect(map.locator('g.node[data-id="t_garage"] title')).toHaveText(/Garage door sensor, Weak signal/);
  });
});
