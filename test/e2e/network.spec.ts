// The Network dashboard (spec 27, Network 3; spec 44 for the page): a Network button in the dock after Cameras and under More on a phone, shown only in a house that has the UniFi Network integration. Its page is a bar ("Network", with how many
// devices are on the network under it) over the page grid of `<hp-network-item>`s: a tile for each Wi-Fi network with its device count and a tile for each access point with its state and its devices. The test house has a gateway, a switch, two access
// points and a meshed one, three Wi-Fi networks (Family, Guests and Things) and twelve clients, nine of them home. The bare house has no UniFi: no button, no row.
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
const ORDER = [
  'network:wifi:sensor.wlan_family_clients',
  'network:wifi:sensor.wlan_guests_clients',
  'network:wifi:sensor.wlan_things_clients',
  'network:ap:u_ap3',
  'network:ap:u_ap1',
  'network:ap:u_ap2',
  'network:device:u_gw',
  'network:device:u_sw',
  'network:map',
];
const ap = (id: string) => `network:ap:${id}`;
const GARDEN = ap('u_ap3');
const HALL = ap('u_ap1');
const FAMILY = 'network:wifi:sensor.wlan_family_clients';
const GATEWAY = 'network:device:u_gw';
const SWITCH = 'network:device:u_sw';

// the dock's and the More sheet's entries
const dockButton = (house: House) => house.root().locator('#rail [data-tab="network"]');
const moreTile = (house: House) => house.root().locator('#morelist hp-stat-tile[key="network"]');

test.describe('a house with the UniFi Network integration', () => {
  test.beforeEach(({house}) => house.tab('network'));

  test('the bar says Network as the page’s one heading, with how many devices are home under it', async ({house}) => {
    await expect(bar(house).getByRole('heading', {level: 1, name: 'Network'})).toBeVisible();
    await expect(house.root().getByRole('heading', {level: 1})).toHaveCount(1);
    await expect(bar(house).locator('.sub')).toHaveText('9 devices');
  });

  test('a tile for each Wi-Fi network, then one for each access point, then a card for the gateway and the switch, then the map, in the default order', async ({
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
    await expect(tile.locator('.tx small')).toHaveText('Online');
    await expect(tile.locator('.tv')).toHaveText('4 devices');
    await expect(tileOf(house, GARDEN).locator('.tx b')).toHaveText('Garden AP');
  });

  test('an access point set offline reads offline, with no count, and comes back online', async ({house}) => {
    await house.setState('sensor.hall_ap_state', {state: 'disconnected'});
    await expect(tileOf(house, HALL).locator('.tx small')).toHaveText('Offline');
    await expect(tileOf(house, HALL).locator('.tv')).toHaveCount(0);
    await expect(tileOf(house, HALL).locator('.stile')).toHaveClass(/bad/);
    // the others are as they were
    await expect(tileOf(house, ap('u_ap2')).locator('.tx small')).toHaveText('Online');
    await house.setState('sensor.hall_ap_state', {state: 'connected'});
    await expect(tileOf(house, HALL).locator('.tx small')).toHaveText('Online');
    await expect(tileOf(house, HALL).locator('.tv')).toHaveText('4 devices');
  });

  test('a network’s count and the bar’s line follow the house', async ({house}) => {
    await house.setState('sensor.wlan_family_clients', {state: '7'});
    await expect(tileOf(house, FAMILY).locator('.tv')).toHaveText('7 devices');
    await house.setState('device_tracker.tablet', {state: 'not_home'});
    await expect(bar(house).locator('.sub')).toHaveText('8 devices');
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
      await box.locator('.menu-btn').click();
      await box.getByRole('menu').getByRole('menuitem', {name: 'Remove'}).click();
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

  test('the map opens nothing: it is no button and no Tab stop while it fits', async ({house}) => {
    await expect(picture(house)).toBeVisible();
    await expect(mapOf(house).getByRole('button')).toHaveCount(0);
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

  test('a tile and a card open nothing yet, so they are no button and no Tab stop', async ({house}) => {
    await expect(tileOf(house, HALL).locator('.stile')).toBeVisible();
    await expect(itemOf(house, HALL).getByRole('button')).toHaveCount(0);
    await expect(cardOf(house, GATEWAY).locator('.eq')).toBeVisible();
    await expect(cardOf(house, GATEWAY).getByRole('button')).toHaveCount(0);
    await expect(cardOf(house, SWITCH).getByRole('button')).toHaveCount(0);
  });

  test('has no serious or critical accessibility finding', async ({house}) => {
    await expect(tileOf(house, HALL).locator('.stile')).toBeVisible();
    await expect(cardOf(house, GATEWAY).locator('.eq')).toBeVisible();
    const {violations} = await new AxeBuilder({page: house.page}).include('home-panel').analyze();
    expect(violations.filter(v => v.impact === 'serious' || v.impact === 'critical').map(v => v.id)).toEqual([]);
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

  test('is a row of the More sheet on a phone, with the bar’s line, and not a button of the phone’s bar', async ({
    house,
  }) => {
    phoneOnly();
    await expect(house.root().locator('#rail [data-tab="network"]:visible')).toHaveCount(0);
    await house.root().locator('#moretab').click();
    await expect(moreTile(house)).toHaveCount(1);
    await expect(moreTile(house).locator('b')).toHaveText('Network');
    await expect(moreTile(house).locator('small')).toHaveText('9 devices');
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

test.describe('in French', () => {
  test.use({houseOpts: {cfg: {...FULL_CFG, names: KEEP_ENGLISH_NAMES}, lang: 'fr'}});

  test('the bar, the tiles and the states are the profile’s', async ({house}) => {
    await house.tab('network');
    await expect(bar(house).getByRole('heading', {level: 1, name: 'Réseau'})).toBeVisible();
    await expect(bar(house).locator('.sub')).toHaveText('9 appareils');
    await expect(tileOf(house, FAMILY).locator('.tx small')).toHaveText('Réseau Wi-Fi');
    await expect(tileOf(house, FAMILY).locator('.tv')).toHaveText('4 appareils');
    await expect(tileOf(house, 'network:wifi:sensor.wlan_guests_clients').locator('.tv')).toHaveText('1 appareil');
    await expect(tileOf(house, HALL).locator('.tx small')).toHaveText('En ligne');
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
