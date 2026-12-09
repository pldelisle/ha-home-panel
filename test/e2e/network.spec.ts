// The Network dashboard (spec 27, Network 3 and 9; spec 44 for the page): a Network button in the dock after Cameras and under More on a phone, shown only in a house that has the UniFi Network integration or the health bridge. Its page is a bar ("Network", with how many
// devices are on the network under it) over the page grid of `<hp-network-item>`s: four health tiles first (Internet, DNS, Network and Ad blocking, each with its state's word and the line of its top issue), then a tile for each Wi-Fi network with its device count and a tile for each access point with its state and its devices, then the Devices card (`<hp-devices-card>`: how many devices are
// connected and the two the full house's config watches, one wired with a link speed). The test house has a gateway, a switch, two access
// points and a meshed one, three Wi-Fi networks (Family, Guests and Things) and twelve clients, nine of them home. The bare house has no UniFi: no button, no row.
// Network 6 makes the cards of the gateway and the switch a button that opens the sheet of their ports as on the device's front panel (the test house's switch has eight and two SFP; the gateway has none, which an admin is told).
// Network 11 adds the Internet card right after the health tiles (whether the internet works, the line in use, the response time, the speed now, the last speed test against the plan and the drops this month), and the bar's line says "Online · 9 devices · 12 ms".
// Network 12 adds the DNS card after it (the share of lookups the ad blocker stopped in the last 24 hours and how fast DNS answers, a line each, which goes when its sensor does).
// Network 4 adds a card for the gateway and one for the switch (its state, how long it has been up, its CPU and memory as rings and its temperature), and a chip "1 update" in the bar while a firmware update waits.
// The page ends with the map (Network 5): the gateway at the top, the switch under it, the two access points under the switch and the meshed one, on a dashed line, under the first.
import AxeBuilder from '@axe-core/playwright';
import {test, expect, phoneOnly, tabletOnly, fontsLoaded, isPhone, type House} from './fixtures';
import {FULL_CFG, KEEP_ENGLISH_NAMES} from './houses';

test.use({houseOpts: {cfg: FULL_CFG}});

const page = (house: House) => house.root().locator('#pane-network hp-dashboard-pane');
const bar = (house: House) => page(house).locator('hp-header-bar');
const GRID = '#hdash-network';
const itemKeys = (house: House) =>
  house
    .root()
    .locator(`${GRID} > [data-key]`)
    .evaluateAll(els => els.map(el => el.getAttribute('data-key')));
const mapOf = (house: House) => page(house).locator('hp-network-map');
const picture = (house: House) => mapOf(house).locator('svg[role="img"]');
const boxOf = (house: House, name: string) => mapOf(house).locator('g.node', {hasText: name});
const itemOf = (house: House, key: string) => page(house).locator(`hp-network-item[data-key="${key}"]`);
const tileOf = (house: House, key: string) => itemOf(house, key).locator('hp-stat-tile');
const cardOf = (house: House, key: string) => page(house).locator(`hp-equipment-card[data-key="${key}"]`);
// the bar's chips are Network's own and the shell's (the weather): the firmware chip is the one that speaks of updates
const chips = (house: House) =>
  bar(house)
    .locator('.chip')
    .filter({hasText: /update|mises? à jour/});
const chipText = (house: House) => chips(house).locator('[part="chip-text"]');
const HEALTH = ['network:health:internet', 'network:health:dns', 'network:health:unifi', 'network:health:pihole'];
const ORDER = [
  ...HEALTH,
  'network:internet',
  'network:dns',
  'network:wifi:sensor.wlan_family_clients',
  'network:wifi:sensor.wlan_guests_clients',
  'network:wifi:sensor.wlan_things_clients',
  'network:ap:u_ap3',
  'network:ap:u_ap1',
  'network:ap:u_ap2',
  'network:device:u_gw',
  'network:device:u_sw',
  'network:devices',
  'network:map',
];
const ap = (id: string) => `network:ap:${id}`;
const GARDEN = ap('u_ap3');
const HALL = ap('u_ap1');
const FAMILY = 'network:wifi:sensor.wlan_family_clients';
const GATEWAY = 'network:device:u_gw';
const SWITCH = 'network:device:u_sw';
const DEVICES = 'network:devices';
const card = (house: House) => page(house).locator(`hp-devices-card[data-key="${DEVICES}"]`);
const rowOf = (house: House, id: string) => card(house).locator(`li[data-id="${id}"]`);
const INTERNET = 'network:health:internet';
const DNS = 'network:health:dns';

// the rules' own rows, as the package's issues sensor keeps them (spec 27, "The bridge package and its contract"): the age is in seconds
const row = (issue: string, scope: string, phase: string, age = '240', component = 'Gateway') => ({
  metric: {issue, scope, component, phase},
  value: [1_700_000_000, age],
});
const setIssues = (house: House, ...rows: object[]) =>
  house.setState('sensor.home_health_issues', {state: String(rows.length), attributes: {result: rows}});
const SCOPES = ['internet', 'dns', 'pihole', 'unifi'];

// the dock's and the More page's entries
const dockButton = (house: House) => house.root().locator('#rail [data-tab="network"]');
const moreTile = (house: House) => house.root().locator('#morelist hp-stat-tile[key="network"]');

test.describe('a house with the UniFi Network integration', () => {
  test.beforeEach(({house}) => house.tab('network'));

  test('the bar says Network as the page’s one heading, with whether the internet works, how many devices are home and how fast it answers under it', async ({
    house,
  }) => {
    await expect(bar(house).getByRole('heading', {level: 1, name: 'Network'})).toBeVisible();
    await expect(house.root().getByRole('heading', {level: 1})).toHaveCount(1);
    await expect(bar(house).locator('.sub')).toHaveText('Online · 9 devices · 12 ms');
  });

  test('the four health tiles come first, each in one word and none with a line while the house is healthy', async ({
    house,
  }) => {
    const names = await Promise.all(HEALTH.map(key => tileOf(house, key).locator('.tx b').textContent()));
    expect(names).toEqual(['Internet', 'DNS', 'Network', 'Ad blocking']);
    for (const key of HEALTH) {
      await expect(tileOf(house, key).locator('.tv')).toHaveText('Good');
      await expect(tileOf(house, key).locator('.tx small')).toHaveText('');
      await expect(tileOf(house, key).locator('.stile')).toHaveAttribute('style', /--rc:\s*var\(--ok\)/);
    }
    await expect(itemOf(house, INTERNET)).toHaveAttribute('aria-label', 'Internet: Good');
  });

  test('an Internet Problem turns its tile red with the issue’s line, and the other areas stay as they were', async ({
    house,
  }) => {
    await house.setState('sensor.home_health_internet', {state: '4'});
    await setIssues(house, row('internet_both', 'Internet', 'Problem'));
    await expect(tileOf(house, INTERNET).locator('.tv')).toHaveText('Problem');
    await expect(tileOf(house, INTERNET).locator('.tx small')).toHaveText("The internet can't be reached · 4 min");
    await expect(tileOf(house, INTERNET).locator('.stile')).toHaveAttribute('style', /--rc:\s*var\(--crit\)/);
    await expect(itemOf(house, INTERNET)).toHaveAttribute(
      'aria-label',
      "Internet: Problem. The internet can't be reached · 4 min",
    );
    await expect(tileOf(house, DNS).locator('.tv')).toHaveText('Good');
    await house.setState('sensor.home_health_internet', {state: '0'});
    await setIssues(house);
    await expect(tileOf(house, INTERNET).locator('.tv')).toHaveText('Good');
    await expect(tileOf(house, INTERNET).locator('.tx small')).toHaveText('');
  });

  test('a Warning is amber, and an issue the panel does not know reads “{component} needs a look”', async ({house}) => {
    await house.setState('sensor.home_health_dns', {state: '2'});
    await setIssues(house, row('brand_new_rule', 'DNS', 'Warning', '180', 'Attic resolver'));
    await expect(tileOf(house, DNS).locator('.tv')).toHaveText('Warning');
    await expect(tileOf(house, DNS).locator('.tx small')).toHaveText('Attic resolver needs a look · 3 min');
    await expect(tileOf(house, DNS).locator('.stile')).toHaveAttribute('style', /--rc:\s*var\(--warn\)/);
  });

  test('every area unknown says “Can’t check” on each tile, in the bar and, on a phone, under More', async ({
    house,
  }) => {
    for (const scope of SCOPES) await house.setState(`sensor.home_health_${scope}`, {state: 'unknown'});
    for (const key of HEALTH) await expect(tileOf(house, key).locator('.tv')).toHaveText("Can't check");
    await expect(bar(house).locator('.sub')).toHaveText("Can't check the network right now");
    if (isPhone(house)) {
      await house.root().locator('#moretab').click();
      await expect(moreTile(house).locator('small')).toHaveText("Can't check the network right now");
    }
    // one area that answers is proof the rules are running: the Internet scope that reads nothing is then left out, and the web checks and the latency say the rest
    await house.setState('sensor.home_health_dns', {state: '0'});
    await expect(bar(house).locator('.sub')).toHaveText('Online · 9 devices · 12 ms');
  });

  test('an issue of the home server, which the panel never shows, changes nothing on the page', async ({house}) => {
    await house.setState('sensor.home_health_internet', {state: '4'});
    await setIssues(
      house,
      row('nas_raid', 'Synology', 'Problem', '600', 'Pool'),
      row('wan_down', 'Internet', 'Problem'),
    );
    // the Internet tile has seen the new rows, and says only its own issue
    await expect(tileOf(house, INTERNET).locator('.tx small')).toHaveText('The internet line is down · 4 min');
    expect(await itemKeys(house)).toEqual(ORDER);
    for (const key of HEALTH.slice(1)) await expect(tileOf(house, key).locator('.tx small')).toHaveText('');
    await expect(page(house)).not.toContainText(/raid|pool|nas/i);
  });

  test('the four health tiles, then a tile for each Wi-Fi network, then one for each access point, then a card for the gateway and the switch, then the map, in the default order', async ({
    house,
  }) => {
    expect(await itemKeys(house)).toEqual(ORDER);
  });

  test('a Wi-Fi network’s tile says its name, that it is a network and how many devices are on it', async ({house}) => {
    const tile = tileOf(house, FAMILY);
    await expect(tile.locator('.tx b')).toHaveText('Family');
    await expect(tile.locator('.tx small')).toHaveText('Wi-Fi network');
    await expect(tile.locator('.tv')).toHaveText('4 devices');
    await expect(tileOf(house, 'network:wifi:sensor.wlan_guests_clients').locator('.tv')).toHaveText('1 device');
  });

  test('an access point’s tile says its name, that it is online and how many devices are on it', async ({house}) => {
    const tile = tileOf(house, HALL);
    await expect(tile.locator('.tx b')).toHaveText('Hall AP');
    await expect(tile.locator('.tx small')).toHaveText('Online · 22% airtime');
    await expect(tile.locator('.tv')).toHaveText('4 devices');
    await expect(tileOf(house, GARDEN).locator('.tx b')).toHaveText('Garden AP');
  });

  test('an access point set offline reads offline, with no count, and comes back online', async ({house}) => {
    await house.setState('sensor.hall_ap_state', {state: 'disconnected'});
    await expect(tileOf(house, HALL).locator('.tx small')).toHaveText('Offline');
    await expect(tileOf(house, HALL).locator('.tv')).toHaveCount(0);
    await expect(tileOf(house, HALL).locator('.stile')).toHaveClass(/bad/);
    // the others are as they were
    await expect(tileOf(house, ap('u_ap2')).locator('.tx small')).toHaveText('Online · 35% airtime');
    await house.setState('sensor.hall_ap_state', {state: 'connected'});
    await expect(tileOf(house, HALL).locator('.tx small')).toHaveText('Online · 22% airtime');
    await expect(tileOf(house, HALL).locator('.tv')).toHaveText('4 devices');
  });

  test('a network’s count and the bar’s line follow the house', async ({house}) => {
    await house.setState('sensor.wlan_family_clients', {state: '7'});
    await expect(tileOf(house, FAMILY).locator('.tv')).toHaveText('7 devices');
    await house.setState('device_tracker.tablet', {state: 'not_home'});
    await expect(bar(house).locator('.sub')).toHaveText('Online · 8 devices · 12 ms');
  });

  test('the gateway’s card says its name and state, how long it has been up, its CPU and memory as rings and its temperature', async ({
    house,
  }) => {
    const card = cardOf(house, GATEWAY);
    await expect(card.locator('.name')).toHaveText('Gateway');
    await expect(card.locator('.state')).toHaveText('Online');
    await expect(card.locator('.line').first()).toHaveText('Up 12 days');
    await expect(card.locator('.line').nth(1)).toHaveText('52.0°');
    await expect(card.locator('hp-ring')).toHaveCount(2);
    await expect(card.locator('.gauge').first().locator('.fig')).toHaveText('9%');
    await expect(card.locator('.gauge').first().locator('.lab')).toHaveText('CPU');
    await expect(card.locator('.gauge').nth(1).locator('.fig')).toHaveText('43%');
    await expect(card.locator('.gauge').nth(1).locator('.lab')).toHaveText('Memory');
    // the rings are drawn in the subject's colour, whatever the value: the arc is 9 and 43 percent of the way round
    const arcs = await card
      .locator('hp-ring')
      .evaluateAll(rings =>
        rings.map(ring => ring.shadowRoot?.querySelector('circle[fill="none"]')?.getAttribute('stroke')),
      );
    expect(arcs).toEqual(['var(--m-teal)', 'var(--m-teal)']);
  });

  test('the switch’s card has no ring and no temperature: the test house’s switch reports neither', async ({house}) => {
    const card = cardOf(house, SWITCH);
    await expect(card.locator('.name')).toHaveText('Switch');
    await expect(card.locator('.state')).toHaveText('Online');
    await expect(card.locator('.line')).toHaveText(['Up 30 days']);
    await expect(card.locator('hp-ring')).toHaveCount(0);
  });

  test('a device that goes offline reads offline in the warning colour, and a new CPU reading moves its ring', async ({
    house,
  }) => {
    const card = cardOf(house, GATEWAY);
    await house.setState('sensor.gateway_state', {state: 'disconnected'});
    await expect(card.locator('.state')).toHaveText('Offline');
    await expect(card.locator('.eq')).toHaveClass(/bad/);
    // the others are as they were
    await expect(cardOf(house, SWITCH).locator('.state')).toHaveText('Online');
    await house.setState('sensor.gateway_state', {state: 'connected'});
    await expect(card.locator('.state')).toHaveText('Online');
    await house.setState('sensor.gateway_cpu', {state: '88'});
    await expect(card.locator('.gauge').first().locator('.fig')).toHaveText('88%');
  });

  test('the uptime follows the device’s start: a device that came up three days ago reads three days', async ({
    house,
  }) => {
    await house.setState('sensor.switch_uptime', {state: new Date(Date.now() - 3.5 * 86400e3).toISOString()});
    await expect(cardOf(house, SWITCH).locator('.line').first()).toHaveText('Up 3 days');
  });

  test('the bar says how many firmware updates wait, and the chip goes when they are done', async ({house}) => {
    // the test house has one, on the gateway
    await expect(chips(house)).toHaveCount(1);
    await expect(chipText(house)).toHaveText('1 update');
    await expect(chips(house).locator('.vh')).toHaveText('1 firmware update waiting');
    await house.setState('update.switch_firmware', {state: 'on'});
    await expect(chipText(house)).toHaveText('2 updates');
    await house.setState('update.gateway_firmware', {state: 'off'});
    await expect(chipText(house)).toHaveText('1 update');
    await house.setState('update.switch_firmware', {state: 'off'});
    await expect(chips(house)).toHaveCount(0);
  });

  test('the Devices card says how many devices are connected and lists the two the config watches', async ({house}) => {
    await expect(card(house).getByRole('group', {name: 'Devices'})).toBeVisible();
    await expect(card(house).locator('.count')).toHaveText('9 connected');
    await expect(card(house).locator('.rows li')).toHaveCount(2);
    // a wired device says its link speed; one with no link speed sensor says none
    await expect(rowOf(house, 'device_tracker.desktop').locator('.who')).toHaveText('Desktop');
    await expect(rowOf(house, 'device_tracker.desktop').locator('.speed')).toHaveText('1 Gb/s');
    await expect(rowOf(house, 'device_tracker.desktop').locator('.status')).toHaveText('Online');
    await expect(rowOf(house, 'device_tracker.printer').locator('.who')).toHaveText('Printer');
    await expect(rowOf(house, 'device_tracker.printer').locator('.speed')).toHaveCount(0);
    await expect(rowOf(house, 'device_tracker.printer').locator('.status')).toHaveText('Online');
  });

  test('a watched tracker set to not_home reads offline, and the count follows the trackers', async ({house}) => {
    await house.setState('device_tracker.printer', {state: 'not_home'});
    await expect(rowOf(house, 'device_tracker.printer').locator('.status')).toHaveText('Offline');
    await expect(rowOf(house, 'device_tracker.printer').locator('.status')).toHaveClass(/bad/);
    await expect(card(house).locator('.count')).toHaveText('8 connected');
    // the other watched device is as it was, and so is the bar
    await expect(rowOf(house, 'device_tracker.desktop').locator('.status')).toHaveText('Online');
    await expect(bar(house).locator('.sub')).toHaveText('Online · 8 devices · 12 ms');
    // a wired device that goes away has no link speed
    await house.setState('device_tracker.desktop', {state: 'not_home'});
    await expect(rowOf(house, 'device_tracker.desktop').locator('.status')).toHaveText('Offline');
    await expect(rowOf(house, 'device_tracker.desktop').locator('.speed')).toHaveCount(0);
    await expect(card(house).locator('.count')).toHaveText('7 connected');
    await house.setState('device_tracker.printer', {state: 'home'});
    await expect(rowOf(house, 'device_tracker.printer').locator('.status')).toHaveText('Online');
    await expect(card(house).locator('.count')).toHaveText('8 connected');
  });

  test('the Devices card opens nothing, so it is no button and no Tab stop', async ({house}) => {
    await expect(card(house).locator('li').first()).toBeVisible();
    await expect(card(house).getByRole('button')).toHaveCount(0);
  });

  test('edit mode removes a tile, and Reset this page brings it back', async ({house}) => {
    await house.root().locator('#gear').click();
    await house.root().locator('[data-edit]').click();
    await expect(page(house)).toHaveAttribute('editing');
    const box = house.root().locator(`hp-item-controls .box[data-key="${HALL}"]`);
    await box.locator('.menu-btn').click();
    await box.getByRole('menu').getByRole('menuitem', {name: 'Remove'}).click();
    await expect(itemOf(house, HALL)).toHaveCount(0);
    expect(await itemKeys(house)).toEqual(ORDER.filter(key => key !== HALL));
    await house.root().getByRole('button', {name: 'Reset this page'}).click();
    await house.root().getByRole('button', {name: 'Reset', exact: true}).click();
    await expect.poll(() => itemKeys(house)).toEqual(ORDER);
  });

  test('the library lists the Wi-Fi networks under Sensors and the access points and the equipment under Devices', async ({
    house,
  }) => {
    await house.root().locator('#gear').click();
    await house.root().locator('[data-edit]').click();
    // take a network and an access point off, so that the library offers them
    for (const key of [FAMILY, HALL, GATEWAY]) {
      const box = house.root().locator(`hp-item-controls .box[data-key="${key}"]`);
      const remove = box.getByRole('menu').getByRole('menuitem', {name: 'Remove'});
      // the page reflows after each removal, so a press on the menu button can land while its box is still moving: press again until the menu shows
      await expect(async () => {
        if (!(await remove.isVisible())) await box.locator('.menu-btn').click();
        await expect(remove).toBeVisible({timeout: 1000});
      }).toPass();
      await remove.click();
      await expect(itemOf(house, key)).toHaveCount(0);
    }
    await house.root().getByRole('button', {name: 'Add'}).click();
    const library = house.root().locator('hp-library-sheet');
    await library.getByRole('button', {name: /^Sensors/}).click();
    await expect(library.locator(`button.arow[data-key="${FAMILY}"]`)).toContainText('Wi-Fi: Family');
    // the devices are not folded: the access point is a row under the Devices heading
    await expect(library.locator(`button.arow[data-key="${HALL}"]`)).toContainText('Hall AP');
    await expect(library.locator(`button.arow[data-key="${GATEWAY}"]`)).toContainText('Gateway');
  });

  test('the map is the last item of the page, a full row after the tiles and the cards', async ({house}) => {
    expect((await itemKeys(house)).at(-1)).toBe('network:map');
    await expect(mapOf(house)).toHaveAttribute('data-size', 'row');
    await expect(mapOf(house).locator('h2')).toHaveText('Network map');
  });

  test('the map is one picture, and a screen reader hears one sentence that says how it connects', async ({house}) => {
    await expect(picture(house)).toHaveAttribute(
      'aria-label',
      'Network map: Gateway connects Switch. Switch connects Hall AP, Upstairs AP. Hall AP has Garden AP meshed to it, with no cable.',
    );
    await expect(mapOf(house).locator('g.node')).toHaveCount(5);
    await expect(mapOf(house).locator('g.node.offline')).toHaveCount(0);
  });

  test('the map draws the gateway above the switch, the switch above the access points, and the meshed one under the first, on a dashed line', async ({
    house,
  }) => {
    await expect(picture(house)).toBeVisible();
    const top = async (name: string) => (await boxOf(house, name).locator('rect.box').boundingBox())!.y;
    const left = async (name: string) => (await boxOf(house, name).locator('rect.box').boundingBox())!.x;
    expect(await top('Gateway')).toBeLessThan(await top('Switch'));
    expect(await top('Switch')).toBeLessThan(await top('Hall AP'));
    expect(await top('Hall AP')).toBe(await top('Upstairs AP'));
    expect(await top('Hall AP')).toBeLessThan(await top('Garden AP'));
    expect(await left('Hall AP')).toBeLessThan(await left('Upstairs AP'));
    // three cables and one line that is not: the mesh
    await expect(mapOf(house).locator('path.edge')).toHaveCount(4);
    await expect(mapOf(house).locator('path.edge.dashed')).toHaveCount(1);
  });

  test('an access point set offline is marked on the map and named in its sentence, and the others are not', async ({
    house,
  }) => {
    await house.setState('sensor.hall_ap_state', {state: 'disconnected'});
    await expect(boxOf(house, 'Hall AP')).toHaveClass(/offline/);
    await expect(boxOf(house, 'Hall AP').locator('.cross')).toHaveCount(1);
    await expect(mapOf(house).locator('g.node.offline')).toHaveCount(1);
    await expect(picture(house)).toHaveAttribute('aria-label', /Hall AP is offline\.$/);
    await house.setState('sensor.hall_ap_state', {state: 'connected'});
    await expect(mapOf(house).locator('g.node.offline')).toHaveCount(0);
    await expect(picture(house)).not.toHaveAttribute('aria-label', /offline/);
  });

  test('an access point meshed to another is on a cable once its uplink says so', async ({house}) => {
    // the meshed one moves to the switch (the switch’s MAC): the dashed line is gone
    await house.setState('sensor.garden_ap_uplink_mac', {state: 'aa:bb:cc:00:00:02'});
    await expect(mapOf(house).locator('path.edge.dashed')).toHaveCount(0);
    await expect(picture(house)).not.toHaveAttribute('aria-label', /meshed/);
  });

  test('the drawing opens nothing: it is no button and no Tab stop while it fits, and the card has the one Whole house button', async ({
    house,
  }) => {
    await expect(picture(house)).toBeVisible();
    await expect(mapOf(house).getByRole('button')).toHaveCount(1);
    await expect(mapOf(house).locator('.scroll').getByRole('button')).toHaveCount(0);
    await expect(mapOf(house).locator('.scroll')).not.toHaveAttribute('tabindex');
  });

  test('a map wider than its card scrolls sideways and is then a Tab stop', async ({house}) => {
    await expect(picture(house)).toBeVisible();
    await mapOf(house).evaluate(el => ((el as HTMLElement).style.width = '160px'));
    await expect(mapOf(house).locator('.scroll')).toHaveAttribute('tabindex', '0');
    const [scroll, client] = await mapOf(house)
      .locator('.scroll')
      .evaluate(el => [el.scrollWidth, el.clientWidth]);
    expect(scroll).toBeGreaterThan(client);
  });

  test('a Wi-Fi tile and an access point’s tile are buttons that open their sheets (Network 16), and a health tile opens nothing', async ({
    house,
  }) => {
    await expect(tileOf(house, HALL).locator('.stile')).toBeVisible();
    await expect(itemOf(house, HALL).getByRole('button')).toHaveCount(1);
    await expect(itemOf(house, FAMILY).getByRole('button')).toHaveCount(1);
    await expect(itemOf(house, INTERNET).getByRole('button')).toHaveCount(0);
  });

  test('the library lists the health tiles under Sensors', async ({house}) => {
    await house.root().locator('#gear').click();
    await house.root().locator('[data-edit]').click();
    const box = house.root().locator(`hp-item-controls .box[data-key="${DNS}"]`);
    await box.locator('.menu-btn').click();
    await box.getByRole('menu').getByRole('menuitem', {name: 'Remove'}).click();
    await house.root().getByRole('button', {name: 'Add'}).click();
    const library = house.root().locator('hp-library-sheet');
    await library.getByRole('button', {name: /^Sensors/}).click();
    await expect(library.locator(`button.arow[data-key="${DNS}"]`)).toContainText('Health: DNS');
  });

  test('has no serious or critical accessibility finding', async ({house}) => {
    await expect(tileOf(house, HALL).locator('.stile')).toBeVisible();
    await expect(cardOf(house, GATEWAY).locator('.eq')).toBeVisible();
    const {violations} = await new AxeBuilder({page: house.page}).include('home-panel').analyze();
    expect(violations.filter(v => v.impact === 'serious' || v.impact === 'critical').map(v => v.id)).toEqual([]);
  });
});

// the switch sheet (spec 27, Network 6): the sheet over the screen, whose ports are drawn from the switch's `port_link_speed` sensors
const sheetOf = (house: House) => house.root().locator('hp-switch-sheet');
const portsOf = (house: House) => sheetOf(house).locator('hp-port-panel button');
const portNamed = (house: House, name: string) => sheetOf(house).getByRole('button', {name});
const tapOf = (house: House, key: string) => cardOf(house, key).locator('button.tap');
// the colour a port is drawn in: its custom property, which the model gave it
const colorOf = (house: House, name: string) =>
  portNamed(house, name).evaluate(el => (el as HTMLElement).style.getPropertyValue('--pc'));

test.describe('the switch sheet', () => {
  test.beforeEach(({house}) => house.tab('network'));

  test('tapping the switch opens its sheet over the page: its name and state, its eight ports and two SFP ports as buttons a screen reader names', async ({
    house,
  }) => {
    await tapOf(house, SWITCH).click();
    await expect(sheetOf(house).locator('hp-sheet')).toHaveAttribute('open', '');
    await expect(sheetOf(house).locator('hp-sheet h2')).toHaveText('Switch');
    await expect(sheetOf(house).locator('hp-sheet > [slot="sub"]')).toHaveText('Online · 10 ports');
    await expect(portsOf(house)).toHaveCount(10);
    expect(await portsOf(house).evaluateAll(els => els.map(el => el.getAttribute('aria-label')))).toEqual([
      'Port 1, 1 Gb/s',
      'Port 2, 1 Gb/s',
      'Port 3, 2.5 Gb/s',
      'Port 4, 100 Mb/s',
      'Port 5, No link',
      'Port 6, 1 Gb/s',
      'Port 7, No link',
      'Port 8, 1 Gb/s',
      'SFP 1, 10 Gb/s',
      'SFP 2, No link',
    ]);
    await expect(sheetOf(house).getByRole('group', {name: 'Ports of Switch'})).toBeVisible();
  });

  test('the ports are placed as on the front panel: odd on the top row, even below, the SFP group to the right', async ({
    house,
  }) => {
    await tapOf(house, SWITCH).click();
    const box = async (name: string) => (await portNamed(house, name).boundingBox())!;
    const [one, two, three, sfp1, sfp2] = [
      await box('Port 1, 1 Gb/s'),
      await box('Port 2, 1 Gb/s'),
      await box('Port 3, 2.5 Gb/s'),
      await box('SFP 1, 10 Gb/s'),
      await box('SFP 2, No link'),
    ];
    expect(two.y, 'port 2 is under port 1').toBeGreaterThan(one.y + one.height - 1);
    expect(two.x).toBeCloseTo(one.x, 0);
    expect(three.y, 'port 3 is on the top row').toBeCloseTo(one.y, 0);
    expect(three.x, 'port 3 is right of port 1').toBeGreaterThan(one.x + one.width - 1);
    expect(sfp1.x, 'the SFP group is right of the last port').toBeGreaterThan(three.x + 3 * three.width);
    expect(sfp1.y).toBeCloseTo(one.y, 0);
    expect(sfp2.y).toBeCloseTo(two.y, 0);
  });

  test('a port is coloured by its link speed, and the legend names the four colours', async ({house}) => {
    await tapOf(house, SWITCH).click();
    expect(await colorOf(house, 'Port 1, 1 Gb/s')).toBe('var(--ok)');
    expect(await colorOf(house, 'Port 3, 2.5 Gb/s')).toBe('var(--m-blue)');
    expect(await colorOf(house, 'Port 4, 100 Mb/s')).toBe('var(--warn)');
    expect(await colorOf(house, 'Port 5, No link')).toBe('var(--fg3)');
    await expect(portNamed(house, 'Port 5, No link')).toHaveClass(/down/);
    await expect(portNamed(house, 'Port 1, 1 Gb/s')).not.toHaveClass(/down/);
    await expect(sheetOf(house).getByRole('list', {name: 'Link speed'}).getByRole('listitem')).toHaveText([
      'No link',
      '10 or 100 Mb/s',
      '1 Gb/s',
      '2.5 Gb/s or more',
    ]);
  });

  test('a port set to 100 through the house changes its colour and its name, and the others are as they were', async ({
    house,
  }) => {
    await tapOf(house, SWITCH).click();
    await house.setState('sensor.switch_port_1_link_speed', {state: '100'});
    await expect(portNamed(house, 'Port 1, 100 Mb/s')).toBeVisible();
    expect(await colorOf(house, 'Port 1, 100 Mb/s')).toBe('var(--warn)');
    expect(await colorOf(house, 'Port 2, 1 Gb/s')).toBe('var(--ok)');
    await house.setState('sensor.switch_port_1_link_speed', {state: '0'});
    await expect(portNamed(house, 'Port 1, No link')).toHaveClass(/down/);
  });

  test('pressing a port reads it out under the panel and presses it', async ({house}) => {
    await tapOf(house, SWITCH).click();
    await portNamed(house, 'Port 4, 100 Mb/s').click();
    await expect(sheetOf(house).locator('.picked')).toHaveText('Port 4, 100 Mb/s');
    await expect(portNamed(house, 'Port 4, 100 Mb/s')).toHaveAttribute('aria-pressed', 'true');
    await expect(portNamed(house, 'Port 2, 1 Gb/s')).toHaveAttribute('aria-pressed', 'false');
  });

  test('Escape closes the sheet and the focus goes back to the card', async ({house}) => {
    await tapOf(house, SWITCH).focus();
    await house.page.keyboard.press('Enter');
    await expect(portsOf(house)).toHaveCount(10);
    await house.page.keyboard.press('Escape');
    await expect(sheetOf(house).locator('hp-sheet')).toHaveCount(0);
    await expect(tapOf(house, SWITCH)).toBeFocused();
  });

  test('the Close button closes it too', async ({house}) => {
    await tapOf(house, SWITCH).click();
    await sheetOf(house).getByRole('button', {name: 'Close'}).click();
    await expect(sheetOf(house).locator('hp-sheet')).toHaveCount(0);
  });

  test('the gateway has no port sensor in the test house: an admin is told what to turn on, and the sheet draws no panel', async ({
    house,
  }) => {
    await tapOf(house, GATEWAY).click();
    await expect(sheetOf(house).locator('hp-sheet h2')).toHaveText('Gateway');
    await expect(sheetOf(house).locator('.note')).toHaveText(
      'Turn on the port sensors in Home Assistant to see the ports',
    );
    await expect(portsOf(house)).toHaveCount(0);
  });

  test('the switch has ports, so it has no hint', async ({house}) => {
    await tapOf(house, SWITCH).click();
    await expect(portsOf(house)).toHaveCount(10);
    await expect(sheetOf(house).locator('.note')).toHaveCount(0);
  });

  test('the sheet reads nothing before it is opened: a closed sheet holds no port', async ({house}) => {
    await expect(sheetOf(house).locator('hp-sheet')).toHaveCount(0);
    await expect(portsOf(house)).toHaveCount(0);
  });

  test('has no serious or critical accessibility finding', async ({house}) => {
    await tapOf(house, SWITCH).click();
    await expect(portsOf(house).first()).toBeVisible();
    const {violations} = await new AxeBuilder({page: house.page}).include('home-panel').analyze();
    expect(violations.filter(v => v.impact === 'serious' || v.impact === 'critical').map(v => v.id)).toEqual([]);
  });
});

test.describe('the switch sheet for a household member who is not an admin', () => {
  test.use({houseOpts: {cfg: FULL_CFG, admin: false}});
  test.beforeEach(({house}) => house.tab('network'));

  test('the switch opens its ports, and the gateway, which has none to show and no hint to give, is a card and not a button', async ({
    house,
  }) => {
    await expect(tapOf(house, GATEWAY)).toHaveCount(0);
    await expect(cardOf(house, GATEWAY).locator('.eq')).toBeVisible();
    await tapOf(house, SWITCH).click();
    await expect(portsOf(house)).toHaveCount(10);
    await expect(sheetOf(house).locator('.note')).toHaveCount(0);
  });
});

test.describe('a watched device the house does not have', () => {
  test.use({houseOpts: {cfg: {...FULL_CFG, network: {watch: ['device_tracker.desktop', 'device_tracker.gone']}}}});

  test('is a problem on the config card, and has no row on the Devices card', async ({house}) => {
    await house.tab('home');
    const card = house.root().locator('.cfgerr');
    await expect(card.locator('li')).toHaveCount(1);
    await expect(card.locator('li')).toHaveText(
      'network.watch[1]: device_tracker.gone is not in this house, so the Network tab lists no row for it.',
    );
    await house.tab('network');
    await expect(rowOf(house, 'device_tracker.desktop')).toBeVisible();
    await expect(page(house).locator('hp-devices-card .rows li')).toHaveCount(1);
  });
});

test.describe('the full house, whose config watches two devices that exist', () => {
  test('has no config card', async ({house}) => {
    await house.tab('home');
    await expect(house.root().locator('#pane-home #hwx')).toBeVisible();
    await expect(house.root().locator('.cfgerr')).toHaveCount(0);
  });
});

test.describe('the entry', () => {
  test('is the dock’s button after Cameras and before Automations, on a tablet', async ({house}) => {
    tabletOnly();
    await expect(dockButton(house)).toBeVisible();
    const keys = await house
      .root()
      .locator('#rail .rtab:visible')
      .evaluateAll(els => els.map(e => (e as HTMLElement).dataset.tab ?? e.id));
    const at = keys.indexOf('network');
    expect([keys[at - 1], keys[at + 1]]).toEqual(['cams', 'auto']);
    await dockButton(house).click();
    await expect(house.root().locator('#pane-network')).toBeVisible();
  });

  test('is a row of the More page on a phone, with the bar’s line, and not a button of the phone’s bar', async ({
    house,
  }) => {
    phoneOnly();
    await expect(house.root().locator('#rail [data-tab="network"]:visible')).toHaveCount(0);
    await house.root().locator('#moretab').click();
    await expect(moreTile(house)).toHaveCount(1);
    await expect(moreTile(house).locator('b')).toHaveText('Network');
    await expect(moreTile(house).locator('small')).toHaveText('Online · 12 ms');
    const keys = await house
      .root()
      .locator('#morelist hp-stat-tile')
      .evaluateAll(els => els.map(e => e.getAttribute('key')));
    expect(keys.slice(keys.indexOf('cams'))).toEqual(['cams', 'network', 'auto']);
    await moreTile(house).locator('button').click();
    await expect(house.root().locator('#pane-network')).toBeVisible();
    await expect(bar(house).getByRole('heading', {level: 1, name: 'Network'})).toBeVisible();
  });
});

// the Internet card (Network 11): the headline, the line in use, the response time, the speed now, the last speed test against the plan and the drops, from the full house's bridge sensors; down, backup and unknown are set through `window.house`
const INTERNET_CARD = 'network:internet';
const internet = (house: House) => page(house).locator(`hp-internet-card[data-key="${INTERNET_CARD}"]`);
const rowValue = (house: House, id: string) => internet(house).locator(`.row[data-id="${id}"] dd`);
const WEB = ['sensor.network_web_v4', 'sensor.network_web_v6'];
const lineRows = (...rows: [string, number][]) => ({
  result: rows.map(([group, value]) => ({metric: {wan_networkgroup: group}, value: [1_700_000_000, String(value)]})),
});

test.describe('the Internet card', () => {
  test.beforeEach(({house}) => house.tab('network'));

  test('is the first item after the health tiles, large, and says online with its lines', async ({house}) => {
    expect(await itemKeys(house)).toEqual(ORDER);
    await expect(internet(house)).toHaveAttribute('data-size', 'l');
    await expect(internet(house).getByRole('group', {name: 'Internet: Online'})).toBeVisible();
    await expect(internet(house).locator('.status')).toHaveText('Online');
    await expect(internet(house).locator('.status')).toHaveClass(/ok/);
    await expect(internet(house).locator('.figure')).toHaveText('12 ms');
    await expect(internet(house).locator('.cap')).toHaveText('Response time');
    await expect(rowValue(house, 'line')).toHaveText('Main line');
    await expect(rowValue(house, 'download')).toHaveText('38 Mb/s');
    await expect(rowValue(house, 'upload')).toHaveText('4 Mb/s');
    await expect(rowValue(house, 'speedTest')).toHaveText('612 of 1,000 Mb/s · 2 h ago');
    await expect(rowValue(house, 'drops')).toHaveText('3 this month');
  });

  test('is one button, named for what it opens, and the card holds no other Tab stop (the Internet detail is in network-sheets.spec.ts)', async ({
    house,
  }) => {
    await expect(internet(house).getByRole('button')).toHaveCount(1);
    await expect(internet(house).getByRole('button', {name: 'Internet history'})).toBeVisible();
    await expect(internet(house).locator('[tabindex]')).toHaveCount(0);
  });

  test('down: both web checks false says how long, in the card, the bar and under More', async ({house}) => {
    for (const id of WEB) await house.setStateSince(id, {state: '0'}, 4 * 60e3);
    await expect(internet(house).locator('.status')).toHaveText('Down for 4 min');
    await expect(internet(house).locator('.status')).toHaveClass(/bad/);
    await expect(bar(house).locator('.sub')).toHaveText('Internet down for 4 min');
    if (isPhone(house)) {
      await house.root().locator('#moretab').click();
      await expect(moreTile(house).locator('small')).toHaveText('Internet down for 4 min');
      // More is a page of its own on a phone: back to the Network page, whose card listens only while it is shown
      await moreTile(house).locator('button').click();
    }
    // it comes back
    for (const id of WEB) await house.setState(id, {state: '1'});
    await expect(internet(house).locator('.status')).toHaveText('Online');
    await expect(bar(house).locator('.sub')).toHaveText('Online · 9 devices · 12 ms');
  });

  test('backup: the primary line down with the backup up says so, and names the line in use', async ({house}) => {
    await house.setState('sensor.network_lines', {
      state: '1',
      attributes: {result: lineRows(['WAN', 0], ['WAN2', 1]).result},
    });
    await expect(internet(house).locator('.status')).toHaveText('On the backup line');
    await expect(internet(house).locator('.status')).toHaveClass(/warn/);
    await expect(rowValue(house, 'line')).toHaveText('Backup line');
    await expect(bar(house).locator('.sub')).toHaveText('On the backup line');
    if (isPhone(house)) {
      await house.root().locator('#moretab').click();
      await expect(moreTile(house).locator('small')).toHaveText('On the backup line');
    }
  });

  test('unknown: an Internet scope the rules cannot decide says so, and keeps the latency it has', async ({house}) => {
    await house.setState('sensor.home_health_internet', {state: '3'});
    await expect(internet(house).locator('.status')).toHaveText("Can't check right now");
    await expect(bar(house).locator('.sub')).toHaveText("Can't check the internet right now");
    await expect(internet(house).locator('.figure')).toHaveText('12 ms');
    if (isPhone(house)) {
      await house.root().locator('#moretab').click();
      await expect(moreTile(house).locator('small')).toHaveText("Can't check the internet right now");
    }
  });

  test('a line of the card goes when its sensor does, and the figures follow the house', async ({house}) => {
    await house.setState('sensor.network_download', {state: '940000000'});
    await expect(rowValue(house, 'download')).toHaveText('940 Mb/s');
    await house.setState('sensor.network_drops_month', {state: 'unavailable'});
    await expect(internet(house).locator('.row[data-id="drops"]')).toHaveCount(0);
    await house.setState('sensor.network_rtt_cloudflare', {state: '30'});
    await expect(internet(house).locator('.figure')).toHaveText('14 ms');
  });
});

test.describe('the 24-hour strip in each health tile', () => {
  const HISTORY = 'history/history_during_period';
  const stripOf = (house: House, key: string) => itemOf(house, key).locator('hp-health-strip');
  // the strip's own reads: the ones that name the four scope sensors
  const mine = async (house: House) =>
    (await house.asked(HISTORY)).filter(m => (m.entity_ids as string[]).includes('sensor.home_health_internet'));

  test('each of the four tiles has one, as a picture with a sentence: Internet was down for twelve minutes at 3:10, the others were good', async ({
    house,
  }) => {
    await house.tab('network');
    for (const key of HEALTH) await expect(stripOf(house, key).locator('[role="img"]')).toBeVisible();
    await expect(stripOf(house, INTERNET).locator('[role="img"]')).toHaveAttribute(
      'aria-label',
      'Internet: down 12 min at 3:10 am',
    );
    await expect(stripOf(house, DNS).locator('[role="img"]')).toHaveAttribute(
      'aria-label',
      'DNS: good for the last 24 hours',
    );
    // the day is three stretches for the Internet (good, down, good) and one for the others, the Problem in the colour of the tile's Problem
    await expect(stripOf(house, INTERNET).locator('span')).toHaveCount(3);
    await expect(stripOf(house, DNS).locator('span')).toHaveCount(1);
    await expect(stripOf(house, INTERNET).locator('span[data-state="problem"]')).toHaveCSS('background-color', /rgb/);
    const widths = await stripOf(house, INTERNET)
      .locator('span')
      .evaluateAll(els => els.map(el => el.getBoundingClientRect().width));
    // twelve minutes of a day is under one percent of the strip, but is seen
    expect(widths[1]).toBeGreaterThanOrEqual(1);
    // against the whole strip, not the stretch before it, which is short when the test runs soon after 3:10
    expect(widths[1]).toBeLessThan(widths.reduce((a, b) => a + b, 0) / 20);
  });

  test('is in the tile, under its words, and the tile keeps its place in the grid', async ({house}) => {
    await house.tab('network');
    const strip = stripOf(house, INTERNET);
    await expect(strip).toBeVisible();
    const [tile, words, bar] = await Promise.all([
      tileOf(house, INTERNET).locator('.stile').boundingBox(),
      tileOf(house, INTERNET).locator('.tx').boundingBox(),
      strip.boundingBox(),
    ]);
    expect(bar!.y).toBeGreaterThanOrEqual(words!.y + words!.height - 1);
    expect(bar!.y + bar!.height).toBeLessThanOrEqual(tile!.y + tile!.height);
    expect(bar!.x).toBeGreaterThanOrEqual(tile!.x);
    expect(bar!.x + bar!.width).toBeLessThanOrEqual(tile!.x + tile!.width);
    expect(await itemKeys(house)).toEqual(ORDER);
  });

  test('is not a Tab stop and the tile is still no button', async ({house}) => {
    await house.tab('network');
    await expect(stripOf(house, INTERNET)).toBeVisible();
    await expect(itemOf(house, INTERNET).getByRole('button')).toHaveCount(0);
  });

  test('asks the recorder once when the page opens, for the four sensors together, and not again on returning to the tab', async ({
    house,
  }) => {
    await house.tab('network');
    await expect(stripOf(house, INTERNET)).toBeVisible();
    const first = await mine(house);
    expect(first).toHaveLength(1);
    expect([...(first[0]?.entity_ids as string[])].sort()).toEqual([
      'sensor.home_health_dns',
      'sensor.home_health_internet',
      'sensor.home_health_pihole',
      'sensor.home_health_unifi',
    ]);
    expect(first[0]).toMatchObject({minimal_response: true, no_attributes: true});
    await house.tab('home');
    await house.tab('network');
    await expect(stripOf(house, INTERNET)).toBeVisible();
    expect(await mine(house)).toHaveLength(1);
  });

  test('asks once more after a scope’s state changes, and the strip follows', async ({house}) => {
    await house.tab('network');
    await expect(stripOf(house, INTERNET)).toBeVisible();
    expect(await mine(house)).toHaveLength(1);
    await house.setState('sensor.home_health_dns', {state: '2'});
    await expect.poll(async () => (await mine(house)).length).toBe(2);
    // an attribute or an issue that changes nothing of a scope's state asks nothing more
    await setIssues(house, row('dns_slow', 'DNS', 'Warning', '60', 'Resolver'));
    await expect(tileOf(house, DNS).locator('.tx small')).toHaveText('Websites are slow to look up · 1 min');
    expect(await mine(house)).toHaveLength(2);
  });

  test('is not drawn while the recorder is down, the tile keeps its words, and a failed read is not hurried by a change of state', async ({
    house,
  }) => {
    await house.page.evaluate(() => window.house.failHistory(true));
    await house.tab('network');
    await expect(tileOf(house, INTERNET).locator('.tv')).toHaveText('Good');
    await expect(stripOf(house, INTERNET)).toHaveCount(0);
    // the loader says why in the console, which is what the failure is for
    expect(house.errors.join('\n')).toContain('home-panel network history');
    house.errors.length = 0;
    await house.page.evaluate(() => window.house.failHistory(false));
    // the loader asks again no sooner than a minute after a failure: a change of state is not a reason to hurry it, so the strip is still absent
    await house.setState('sensor.home_health_dns', {state: '2'});
    await expect(tileOf(house, DNS).locator('.tv')).toHaveText('Warning');
    await expect(stripOf(house, DNS)).toHaveCount(0);
  });

  test('is not asked for in a house that has the integration but not the bridge', async ({house}) => {
    await house.removeState('sensor.home_health_internet');
    await house.removeState('sensor.home_health_dns');
    await house.removeState('sensor.home_health_pihole');
    await house.removeState('sensor.home_health_unifi');
    await house.removeState('sensor.home_health_issues');
    await house.tab('network');
    await expect(page(house).locator('hp-health-strip')).toHaveCount(0);
    expect(await mine(house)).toHaveLength(0);
  });
});

// the DNS card (Network 12): the share of lookups blocked in the last 24 hours and how fast DNS answers, from the full house's two bridge sensors
const DNS_CARD = 'network:dns';
const dns = (house: House) => page(house).locator(`hp-dns-card[data-key="${DNS_CARD}"]`);
const dnsValue = (house: House, id: string) => dns(house).locator(`.row[data-id="${id}"] dd`);
const DNS_BLOCKED = 'sensor.network_dns_blocked';
const DNS_RESPONSE = 'sensor.network_dns_response';

test.describe('the DNS card', () => {
  test.beforeEach(({house}) => house.tab('network'));

  test('comes right after the Internet card, wide, with its two lines', async ({house}) => {
    const keys = await itemKeys(house);
    expect(keys[keys.indexOf(INTERNET_CARD) + 1]).toBe(DNS_CARD);
    await expect(dns(house)).toHaveAttribute('data-size', 'w');
    await expect(dns(house).getByRole('group', {name: 'DNS'})).toBeVisible();
    await expect(dnsValue(house, 'blocked')).toHaveText('18%');
    await expect(dns(house).locator('.row[data-id="blocked"] dt')).toHaveText('Lookups blocked, last 24 hours');
    await expect(dnsValue(house, 'response')).toHaveText('9 ms');
    await expect(dns(house).locator('.row[data-id="response"] dt')).toHaveText('Response time');
  });

  test('opens nothing, so it is no button and no Tab stop', async ({house}) => {
    await expect(dns(house).getByRole('button')).toHaveCount(0);
    await expect(dns(house).locator('[tabindex]')).toHaveCount(0);
  });

  test('follows its sensors', async ({house}) => {
    await house.setState(DNS_BLOCKED, {state: '31.4'});
    await expect(dnsValue(house, 'blocked')).toHaveText('31%');
    await house.setState(DNS_RESPONSE, {state: '23'});
    await expect(dnsValue(house, 'response')).toHaveText('23 ms');
  });

  test('a missing sensor hides its line and keeps the other', async ({house}) => {
    await house.removeState(DNS_RESPONSE);
    await expect(dns(house).locator('.row')).toHaveCount(1);
    await expect(dnsValue(house, 'blocked')).toHaveText('18%');
    await expect(dns(house).locator('.row[data-id="response"]')).toHaveCount(0);
    await house.setState(DNS_RESPONSE, {state: '9'});
    await expect(dnsValue(house, 'response')).toHaveText('9 ms');
    await house.removeState(DNS_BLOCKED);
    await expect(dns(house).locator('.row')).toHaveCount(1);
    await expect(dnsValue(house, 'response')).toHaveText('9 ms');
  });

  test('a sensor that reads nothing hides its line, and with both the card says it cannot check', async ({house}) => {
    await house.setState(DNS_BLOCKED, {state: 'unavailable'});
    await expect(dns(house).locator('.row[data-id="blocked"]')).toHaveCount(0);
    await house.setState(DNS_RESPONSE, {state: 'unknown'});
    await expect(dns(house).locator('.row')).toHaveCount(0);
    await expect(dns(house).locator('.empty')).toHaveText("Can't check right now");
  });

  test('with neither sensor the card is absent, and the rest of the page stays', async ({house}) => {
    await house.removeState(DNS_BLOCKED);
    await house.removeState(DNS_RESPONSE);
    await expect(dns(house)).toHaveCount(0);
    expect(await itemKeys(house)).toEqual(ORDER.filter(key => key !== DNS_CARD));
    await expect(internet(house)).toBeVisible();
  });
});

// Wi-Fi health from the bridge (Network 13): an airtime ring on each access point's tile, the Devices card's weak-signal and VPN counts, and the line that names a DHCP pool at 80 percent or more.
// The full house's bridge says 22, 35 and 12 percent of airtime (Hall, Upstairs and Garden), 4 devices with a weak signal, no one on the VPN and two pools with room.
const AIRTIME = 'sensor.network_ap_airtime';
const POOLS = 'sensor.network_dhcp';
const pool = (network: string, pct: number) => ({metric: {network}, value: [1_700_000_000, String(pct)]});
const airtimeOf = (house: House, key: string) => tileOf(house, key).locator('hp-ring');
const fact = (house: House, id: string) => card(house).locator(`.fact[data-id="${id}"]`);
const poolLines = (house: House) => card(house).locator('.pools li');

test.describe('the access points’ airtime and the Devices card’s counts', () => {
  test.beforeEach(({house}) => house.tab('network'));

  test('an access point’s icon sits in a ring as full as its airtime, and its line says the figure', async ({
    house,
  }) => {
    for (const [key, pct] of [
      [HALL, 22],
      [ap('u_ap2'), 35],
      [GARDEN, 12],
    ] as const) {
      await expect(airtimeOf(house, key)).toHaveCount(1);
      await expect
        .poll(() => airtimeOf(house, key).evaluate((el: HTMLElement & {value: number}) => el.value))
        .toBeCloseTo(pct / 100);
      await expect(tileOf(house, key).locator('.tx small')).toHaveText(new RegExp(`${pct}% airtime$`));
    }
    // a Wi-Fi network has no ring, and the ring is a picture inside the tile's one button, not a button of its own
    await expect(airtimeOf(house, FAMILY)).toHaveCount(0);
    await expect(itemOf(house, HALL).getByRole('button')).toHaveCount(1);
  });

  test('the ring follows the sensor, and goes with the access point’s row', async ({house}) => {
    const rows = (hall: number | null) => [
      ...(hall === null
        ? []
        : [{metric: {name: 'Hall AP', mac: 'aa:bb:cc:00:00:03'}, value: [1_700_000_000, String(hall)]}]),
      {metric: {name: 'Upstairs AP', mac: 'aa:bb:cc:00:00:04'}, value: [1_700_000_000, '35']},
    ];
    await house.setState(AIRTIME, {state: '71', attributes: {result: rows(71)}});
    await expect(tileOf(house, HALL).locator('.tx small')).toHaveText('Online · 71% airtime');
    await expect
      .poll(() => airtimeOf(house, HALL).evaluate((el: HTMLElement & {value: number}) => el.value))
      .toBeCloseTo(0.71);
    // no row for it: the bridge does not see this access point, so no ring and no figure
    await house.setState(AIRTIME, {state: '35', attributes: {result: rows(null)}});
    await expect(tileOf(house, HALL).locator('.tx small')).toHaveText('Online');
    await expect(airtimeOf(house, HALL)).toHaveCount(0);
    await expect(airtimeOf(house, ap('u_ap2'))).toHaveCount(1);
  });

  test('an access point that goes offline loses its ring and comes back with it', async ({house}) => {
    await house.setState('sensor.hall_ap_state', {state: 'disconnected'});
    await expect(airtimeOf(house, HALL)).toHaveCount(0);
    await house.setState('sensor.hall_ap_state', {state: 'connected'});
    await expect(airtimeOf(house, HALL)).toHaveCount(1);
  });

  test('without the airtime sensor the tiles are as they were, with no ring', async ({house}) => {
    await house.removeState(AIRTIME);
    await expect(tileOf(house, HALL).locator('.tx small')).toHaveText('Online');
    await expect(page(house).locator('hp-network-item hp-ring')).toHaveCount(0);
  });

  test('the Devices card counts the devices with a weak signal and the people on the VPN, and follows them', async ({
    house,
  }) => {
    await expect(fact(house, 'weak')).toHaveText('4 with a weak signal');
    await expect(fact(house, 'vpn')).toHaveText('No one on the VPN');
    await house.setState('sensor.network_vpn_users', {state: '1'});
    await expect(fact(house, 'vpn')).toHaveText('1 on the VPN');
    await house.setState('sensor.network_weak_signal', {state: '0'});
    await expect(fact(house, 'weak')).toHaveText('None with a weak signal');
    // the counts are no row of the watched devices
    await expect(card(house).locator('.rows li')).toHaveCount(2);
  });

  test('a count goes with its sensor', async ({house}) => {
    await house.removeState('sensor.network_weak_signal');
    await expect(fact(house, 'weak')).toHaveCount(0);
    await expect(fact(house, 'vpn')).toHaveText('No one on the VPN');
  });

  test('says no DHCP pool is filling up while every pool has room', async ({house}) => {
    await expect(poolLines(house)).toHaveCount(0);
  });

  test('names the network whose DHCP pool is at 85 percent, and drops the line when it has room again', async ({
    house,
  }) => {
    await house.setState(POOLS, {state: '85', attributes: {result: [pool('Home', 46), pool('Guests', 85)]}});
    await expect(poolLines(house)).toHaveCount(1);
    await expect(poolLines(house).first()).toHaveText('Guests is running out of addresses (85% used)');
    await expect(poolLines(house).first()).toHaveClass(/warn/);
    // 80 percent is in: a pool for each, the fullest first
    await house.setState(POOLS, {state: '97', attributes: {result: [pool('Home', 80), pool('Guests', 97)]}});
    await expect(poolLines(house)).toHaveText([
      'Guests is running out of addresses (97% used)',
      'Home is running out of addresses (80% used)',
    ]);
    await house.setState(POOLS, {state: '79', attributes: {result: [pool('Home', 79), pool('Guests', 12)]}});
    await expect(poolLines(house)).toHaveCount(0);
  });

  test('the new lines open nothing, so the Devices card is still no button', async ({house}) => {
    await house.setState(POOLS, {state: '90', attributes: {result: [pool('Guests', 90)]}});
    await expect(poolLines(house)).toHaveCount(1);
    await expect(card(house).getByRole('button')).toHaveCount(0);
  });
});

test.describe('in French, the airtime and the counts', () => {
  test.use({houseOpts: {cfg: {...FULL_CFG, names: KEEP_ENGLISH_NAMES}, lang: 'fr'}});

  test('are the profile’s, with the narrow no-break space before the percent', async ({house}) => {
    await house.tab('network');
    await expect(tileOf(house, HALL).locator('.tx small')).toHaveText('En ligne · 22 % d’occupation');
    await expect(fact(house, 'weak')).toHaveText('4 appareils avec un signal faible');
    await expect(fact(house, 'vpn')).toHaveText('Personne sur le VPN');
    await house.setState(POOLS, {state: '85', attributes: {result: [pool('Invités', 85)]}});
    await expect(poolLines(house)).toHaveText('Invités est presque à court d’adresses (85 % utilisées)');
  });
});

test.describe('in French', () => {
  test.use({houseOpts: {cfg: {...FULL_CFG, names: KEEP_ENGLISH_NAMES}, lang: 'fr'}});

  test('the DNS card’s lines and units are the profile’s, with no-break spaces', async ({house}) => {
    await house.tab('network');
    await expect(dns(house).getByRole('group', {name: 'DNS'})).toBeVisible();
    await expect(dns(house).locator('.row[data-id="blocked"] dt')).toHaveText(
      'Recherches bloquées, dernières 24\u00a0heures',
    );
    await expect(dnsValue(house, 'blocked')).toHaveText('18\u202f%');
    await expect(dns(house).locator('.row[data-id="response"] dt')).toHaveText('Temps de réponse');
    await expect(dnsValue(house, 'response')).toHaveText('9\u00a0ms');
  });

  test('the Devices card says Appareils, connectés and the states in French', async ({house}) => {
    await house.tab('network');
    await expect(card(house).getByRole('group', {name: 'Appareils'})).toBeVisible();
    await expect(card(house).locator('.count')).toHaveText('9 connectés');
    await expect(rowOf(house, 'device_tracker.desktop').locator('.status')).toHaveText('En ligne');
    await house.setState('device_tracker.printer', {state: 'not_home'});
    await expect(rowOf(house, 'device_tracker.printer').locator('.status')).toHaveText('Hors ligne');
  });

  test('the Internet card, its lines and its down and backup states are the profile’s', async ({house}) => {
    await house.tab('network');
    const card = internet(house);
    await expect(card.getByRole('group', {name: 'Internet : En ligne'})).toBeVisible();
    await expect(card.locator('.cap')).toHaveText('Temps de réponse');
    await expect(rowValue(house, 'line')).toHaveText('Ligne principale');
    await expect(rowValue(house, 'speedTest')).toHaveText('612 sur 1 000 Mb/s · il y a 2 h');
    await expect(rowValue(house, 'drops')).toHaveText('3 ce mois-ci');
    for (const id of WEB) await house.setStateSince(id, {state: '0'}, 4 * 60e3);
    await expect(card.locator('.status')).toHaveText('En panne depuis 4 min');
    await expect(bar(house).locator('.sub')).toHaveText('Internet en panne depuis 4 min');
  });

  test('the bar, the tiles and the states are the profile’s', async ({house}) => {
    await house.tab('network');
    await expect(bar(house).getByRole('heading', {level: 1, name: 'Réseau'})).toBeVisible();
    await expect(bar(house).locator('.sub')).toHaveText('En ligne · 9 appareils · 12 ms');
    await expect(tileOf(house, FAMILY).locator('.tx small')).toHaveText('Réseau Wi-Fi');
    await expect(tileOf(house, FAMILY).locator('.tv')).toHaveText('4 appareils');
    await expect(tileOf(house, 'network:wifi:sensor.wlan_guests_clients').locator('.tv')).toHaveText('1 appareil');
    await expect(tileOf(house, HALL).locator('.tx small')).toHaveText('En ligne · 22\u202f% d’occupation');
    await house.setState('sensor.hall_ap_state', {state: 'disconnected'});
    await expect(tileOf(house, HALL).locator('.tx small')).toHaveText('Hors ligne');
  });

  test('the cards and the chip are the profile’s', async ({house}) => {
    await house.tab('network');
    const card = cardOf(house, GATEWAY);
    await expect(card.locator('.state')).toHaveText('En ligne');
    await expect(card.locator('.line').first()).toHaveText('Actif depuis 12 jours');
    await expect(card.locator('.line').nth(1)).toHaveText('52,0°');
    await expect(card.locator('.gauge').first().locator('.fig')).toHaveText('9\u202f%');
    await expect(card.locator('.gauge').first().locator('.lab')).toHaveText('Processeur');
    await expect(card.locator('.gauge').nth(1).locator('.lab')).toHaveText('Mémoire');
    await expect(chipText(house)).toHaveText('1 mise à jour');
    await house.setState('update.switch_firmware', {state: 'on'});
    await expect(chipText(house)).toHaveText('2 mises à jour');
  });

  test('the map’s title and its sentence are the profile’s', async ({house}) => {
    await house.tab('network');
    await expect(mapOf(house).locator('h2')).toHaveText('Carte du réseau');
    await expect(picture(house)).toHaveAttribute(
      'aria-label',
      'Carte du réseau\u00a0: Gateway relie Switch. Switch relie Hall AP et Upstairs AP. Hall AP a Garden AP en maillage, sans câble.',
    );
    await house.setState('sensor.hall_ap_state', {state: 'disconnected'});
    await expect(picture(house)).toHaveAttribute('aria-label', /Hall AP est hors ligne\.$/);
  });

  test('the sheet of the switch is the profile’s: the names, the speeds and the legend, and the hint of the gateway', async ({
    house,
  }) => {
    await house.tab('network');
    await tapOf(house, SWITCH).click();
    await expect(sheetOf(house).locator('hp-sheet > [slot="sub"]')).toHaveText('En ligne · 10 ports');
    await expect(portNamed(house, 'Port 3, 2,5\u00a0Gb/s')).toBeVisible();
    await expect(portNamed(house, 'Port 4, 100\u00a0Mb/s')).toBeVisible();
    await expect(portNamed(house, 'Port 5, Aucun lien')).toBeVisible();
    await expect(sheetOf(house).getByRole('group', {name: 'Ports\u00a0: Switch'})).toBeVisible();
    await expect(sheetOf(house).getByRole('list', {name: 'Vitesse du lien'}).getByRole('listitem').last()).toHaveText(
      '2,5\u00a0Gb/s ou plus',
    );
    await house.page.keyboard.press('Escape');
    await tapOf(house, GATEWAY).click();
    await expect(sheetOf(house).locator('.note')).toHaveText(
      'Activez les capteurs de port dans Home Assistant pour voir les ports',
    );
  });

  test('the health tiles say their area, state and line in French', async ({house}) => {
    await house.tab('network');
    await expect(tileOf(house, 'network:health:unifi').locator('.tx b')).toHaveText('Réseau');
    await expect(tileOf(house, 'network:health:pihole').locator('.tx b')).toHaveText('Blocage des pubs');
    await expect(tileOf(house, INTERNET).locator('.tv')).toHaveText('Bon');
    await house.setState('sensor.home_health_internet', {state: '4'});
    await setIssues(house, row('internet_both', 'Internet', 'Problem'));
    await expect(tileOf(house, INTERNET).locator('.tv')).toHaveText('Problème');
    await expect(tileOf(house, INTERNET).locator('.tx small')).toHaveText('Internet est inaccessible · 4 min');
    await expect(itemOf(house, INTERNET)).toHaveAttribute(
      'aria-label',
      'Internet\u00a0: Problème. Internet est inaccessible · 4 min',
    );
    for (const scope of SCOPES) await house.setState(`sensor.home_health_${scope}`, {state: 'unknown'});
    await expect(bar(house).locator('.sub')).toHaveText('Impossible de vérifier le réseau pour le moment');
  });

  test('the strip’s sentence is the profile’s', async ({house}) => {
    await house.tab('network');
    await expect(itemOf(house, INTERNET).locator('hp-health-strip [role="img"]')).toHaveAttribute(
      'aria-label',
      'Internet\u00a0: en panne 12 min à 3 h 10',
    );
    await expect(itemOf(house, DNS).locator('hp-health-strip [role="img"]')).toHaveAttribute(
      'aria-label',
      'DNS\u00a0: bon depuis 24 heures',
    );
  });

  test('has an entry named Réseau in the dock or under More', async ({house}) => {
    if (isPhone(house)) {
      await house.root().locator('#moretab').click();
      await expect(moreTile(house).locator('b')).toHaveText('Réseau');
    } else await expect(dockButton(house)).toHaveAccessibleName('Réseau');
  });
});

test.describe('the bare house, which has no UniFi', () => {
  test.use({houseOpts: {house: 'bare'}});

  test('has no dock button, no More row and no pane', async ({house}) => {
    // the registry draws a button for every subject and hides the ones the house does not have
    await expect(house.root().locator('[data-tab="network"]')).toBeHidden();
    await expect(house.root().locator('#pane-network')).toBeHidden();
    if (isPhone(house)) {
      await house.root().locator('#moretab').click();
      await expect(moreTile(house)).toHaveCount(0);
    }
  });
});

// the dock holds every button of the full house at the largest text size on a tablet, nothing clipped (#282): measured, not assumed
test.describe('the dock at the largest text size', () => {
  test.beforeEach(({house}) => fontsLoaded(house));

  test('fits all thirteen buttons of the full house in the pill, none clipped or scrolled', async ({house}) => {
    tabletOnly();
    await house.page.evaluate(
      () => (localStorage.setItem('home-panel-scope', 'device'), localStorage.setItem('home-panel-text', 'larger')),
    );
    await house.page.reload();
    const strip = house.root().locator('#rail .rtabs');
    const buttons = house.root().locator('#rail .rtab:visible');
    // the largest step of the text size (1.3) grows the buttons from 50 px to 65 px; the dock's own cap, 75 px at 1.5, is reached only by the Auto size on a device whose font is that large
    await expect.poll(async () => (await buttons.first().boundingBox())!.width).toBeGreaterThan(55);
    const [scroll, client] = await strip.evaluate(e => [e.scrollWidth, e.clientWidth]);
    expect(await buttons.count()).toBe(13);
    expect(scroll, 'the strip scrolls').toBe(client);
    const pill = (await house.root().locator('#rail').boundingBox())!;
    const boxes = await buttons.evaluateAll(els =>
      els.map(e => {
        const r = e.getBoundingClientRect();
        return {left: r.left, right: r.right, width: r.width};
      }),
    );
    for (const box of boxes) {
      expect(box.left, 'a button is clipped on the left').toBeGreaterThanOrEqual(pill.x);
      expect(box.right, 'a button is clipped on the right').toBeLessThanOrEqual(pill.x + pill.width);
    }
    const last = boxes.at(-1)!;
    // the room left in the pill, which the measure reports
    test.info().annotations.push({
      type: 'dock',
      description: `${boxes.length} buttons of ${boxes[0].width}px; the pill is ${pill.width}px wide and the last button ends ${pill.x + pill.width - last.right}px from its right edge`,
    });
  });
});
