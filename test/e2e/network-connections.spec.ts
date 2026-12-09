// The connection map on a tablet (spec 54, ticket 3 of 6, issue #1126): a Whole house button on the Network page's map card opens the `network.connections` sheet, which draws every device of the house and the path it takes to reach Home Assistant;
// the search and the filter chips above it, the path strip below it (and Open, which asks the shell for the device's own sheet), a count node that opens in place, and the pan and zoom. Each test proves a mechanism by what it draws or sends.
// The house is the connection test house (test/houses/connections.mjs, `house: 'connections'`): a UniFi network, a device of every link type and nine of its clients, 32 in all, 2 of them offline. The phone's outline is network-connections-phone.spec.ts's (ticket 5).
import {test, expect, tabletOnly, fontsLoaded, type House} from './fixtures';
import {AFTERNOON} from './houses';

test.use({houseOpts: {house: 'connections', time: AFTERNOON, frozen: true}});
test.beforeEach(() => tabletOnly());

const button = (house: House) => house.root().locator('#pane-network hp-network-map button.whole');
const sheet = (house: House) => house.root().locator('hp-connection-map');
const host = (house: House) => sheet(house).locator('hp-sheet');
const node = (house: House, id: string) => sheet(house).locator(`g.node[data-id="${id}"]`);
const chip = (house: House, id: string) => sheet(house).locator(`button.chip[data-chip="${id}"]`);
const picture = (house: House) => sheet(house).locator('hp-connection-drawing svg[role="img"]');
const strip = (house: House) => sheet(house).locator('section.strip');
const drawn = (house: House) =>
  sheet(house)
    .locator('hp-connection-drawing g.node')
    .evaluateAll(els => els.map(el => el.getAttribute('data-id')));
const open = async (house: House) => {
  await fontsLoaded(house);
  await house.tab('network');
  await button(house).click();
  await expect(sheet(house).locator('hp-connection-drawing g.node').first()).toBeVisible();
  // the drawing is fitted to its box once the box has a size: a fitted view is never the first one, which is at the origin
  await expect.poll(() => transform(house)).not.toBe('translate(0 0) scale(1)');
};
// the pan and zoom is a transform on one group of the drawing
const transform = (house: House) =>
  sheet(house).locator('hp-connection-drawing svg > g').first().getAttribute('transform');

test.describe('the Whole house button', () => {
  test('is on the map card, and opens the connection map over the page', async ({house}) => {
    await house.tab('network');
    await expect(house.root().locator('#pane-network hp-network-map')).toBeVisible();
    await expect(button(house)).toHaveText('Whole house');
    await expect(sheet(house)).toHaveCount(0);
    await button(house).click();
    await expect(host(house).getByRole('dialog', {name: 'Connection map'})).toBeVisible();
    await expect(house.root().locator('#pane-network hp-network-map')).toBeAttached();
  });

  test('is in French on a French panel', async ({house}) => {
    await house.setLanguage('fr');
    await house.tab('network');
    await expect(button(house)).toHaveText('Toute la maison');
    await button(house).click();
    await expect(host(house).getByRole('dialog', {name: 'Carte des connexions'})).toBeVisible();
    await expect(chip(house, 'offline')).toContainText('Hors ligne seulement');
    await expect(sheet(house).locator('section.strip')).toContainText('Touchez un appareil');
  });
});

test.describe('the sheet', () => {
  test('says how many devices there are and how many are offline, and draws the picture as one image with its sentence', async ({
    house,
  }) => {
    await open(house);
    await expect(host(house).locator('> [slot="sub"]')).toHaveText('32 devices · 2 offline');
    await expect(picture(house)).toHaveAttribute(
      'aria-label',
      '32 devices: 6 by cable, 8 on Wi-Fi, 5 over Thread, 5 Zigbee, 3 Bluetooth, 4 through the cloud, 1 on the local network; 2 are offline',
    );
  });

  test('draws Home Assistant, the equipment, and a branch for each radio, with its caption', async ({house}) => {
    await open(house);
    const ids = await drawn(house);
    for (const id of [
      '@home',
      'u_gw',
      'u_sw',
      'u_ap1',
      'u_ap2',
      'u_ap3',
      't_speaker',
      '@group:thread',
      'z_hub',
      '@group:bluetooth',
    ])
      expect(ids).toContain(id);
    expect(await sheet(house).locator('hp-connection-drawing text.cap').allTextContents()).toEqual([
      'Equipment and clients',
      'Thread',
      'Zigbee',
      'Bluetooth',
      'Ethernet',
      'Wi-Fi',
      'Local network',
      'Cloud',
    ]);
    // a node says its name and its link, an offline one says so and has the ring and the cross
    await expect(node(house, 't_bulb')).toContainText('Kitchen bulb');
    await expect(node(house, 't_bulb')).toContainText('Thread');
    await expect(node(house, 't_side')).toHaveClass(/offline/);
    await expect(node(house, 't_side')).toContainText('Offline');
    await expect(node(house, 't_side').locator('.cross')).toHaveCount(1);
  });

  test('draws each line by its type, never by colour alone: solid, dotted, dashed, dash-dot, fine dots, long dashes', async ({
    house,
  }) => {
    await open(house);
    // the second box of each kind opened: the Zigbee, Bluetooth and cloud devices are shown
    await node(house, '@count:z_hub').click();
    await node(house, '@group:cloud').click();
    const dashes = await sheet(house)
      .locator('hp-connection-drawing path.edge')
      .evaluateAll(els =>
        Object.fromEntries(
          els.map(el => [el.getAttribute('class')!.replace(/\s+/g, ' ').trim(), getComputedStyle(el).strokeDasharray]),
        ),
      );
    expect(dashes['edge eth']).toBe('none');
    expect(dashes['edge wifi']).toBe('1px, 5px');
    expect(dashes['edge thread']).toBe('7px, 4px');
    expect(dashes['edge zigbee']).toBe('8px, 3px, 2px, 3px');
    expect(dashes['edge bt']).toBe('1px, 3px');
    expect(dashes['edge cloud']).toBe('11px, 6px');
    expect(dashes['edge unk']).toBe('3px, 4px');
    expect(dashes['edge net']).toBe('none');
    // the legend names the same kinds
    await expect(sheet(house).locator('ul.key li')).toHaveText([
      'Ethernet',
      'Wi-Fi',
      'Thread',
      'Zigbee',
      'Bluetooth',
      'Cloud',
      'Type not known',
      'Path unknown',
    ]);
  });

  test('closes with its Close button and with Escape, and asks for nothing from Home Assistant it cannot have', async ({
    house,
  }) => {
    await open(house);
    await sheet(house).getByRole('button', {name: 'Close'}).click();
    await expect(sheet(house)).toHaveCount(0);
    await button(house).click();
    await expect(sheet(house).locator('hp-connection-drawing')).toBeVisible();
    await house.page.keyboard.press('Escape');
    await expect(sheet(house)).toHaveCount(0);
    // the one read the map makes of its own: the manifests, once
    expect(await house.asked('manifest/list')).toHaveLength(1);
  });
});

test.describe('the filters', () => {
  test('are toggle buttons with the house’s counts: All, a type for each that has a device, and Offline only', async ({
    house,
  }) => {
    await open(house);
    const chips = sheet(house).locator('button.chip');
    expect(await chips.evaluateAll(els => els.map(el => el.textContent.replace(/\s+/g, ' ').trim()))).toEqual([
      'All 32',
      'Ethernet 6',
      'Wi-Fi 8',
      'Thread 5',
      'Zigbee 5',
      'Bluetooth 3',
      'Cloud 4',
      'Local network 1',
      'Offline only 2',
    ]);
    await expect(chip(house, 'all')).toHaveAttribute('aria-pressed', 'true');
    await expect(chip(house, 'thread')).toHaveAttribute('aria-pressed', 'false');
  });

  test('a type keeps its matches and their path, the other chips keep their numbers, and All brings the rest back', async ({
    house,
  }) => {
    await open(house);
    await chip(house, 'thread').click();
    await expect(chip(house, 'thread')).toHaveAttribute('aria-pressed', 'true');
    await expect(chip(house, 'all')).toHaveAttribute('aria-pressed', 'false');
    await expect(chip(house, 'zigbee')).toContainText('5');
    await expect
      .poll(() => drawn(house))
      .toEqual(['@home', 't_speaker', 't_motion', 't_bulb', '@group:thread', 't_front', 't_side']);
    await chip(house, 'zigbee').click();
    await expect.poll(() => drawn(house)).toContain('z_hub');
    await expect.poll(() => drawn(house)).toContain('t_bulb');
    await chip(house, 'all').click();
    await expect(chip(house, 'thread')).toHaveAttribute('aria-pressed', 'false');
    await expect.poll(() => drawn(house)).toContain('@group:cloud');
  });

  test('Offline only keeps the offline devices and the way to each, and both filters must hold', async ({house}) => {
    await open(house);
    await chip(house, 'offline').click();
    await expect(chip(house, 'offline')).toHaveAttribute('aria-pressed', 'true');
    await expect.poll(() => drawn(house)).toEqual(['@home', '@group:thread', 't_side', '@group:cloud', 'c_station']);
    await chip(house, 'cloud').click();
    await expect.poll(() => drawn(house)).toEqual(['@home', '@group:cloud', 'c_station']);
  });
});

test.describe('the search', () => {
  test('keeps the matches lit and the rest dim, and centres the first match', async ({house}) => {
    await open(house);
    const before = await transform(house);
    await sheet(house).getByRole('searchbox', {name: 'Search a device'}).fill('kitchen');
    await expect(node(house, 't_bulb')).toHaveClass(/match/);
    await expect(node(house, 't_motion')).toHaveClass(/faint/);
    await expect(picture(house)).toHaveClass(/dim/);
    await expect.poll(() => transform(house)).not.toBe(before);
    // the match is at the middle of the picture
    const [box, view] = await Promise.all([
      node(house, 't_bulb').boundingBox(),
      sheet(house).locator('.view').boundingBox(),
    ]);
    expect(Math.abs(box!.x + box!.width / 2 - (view!.x + view!.width / 2))).toBeLessThan(4);
    expect(Math.abs(box!.y + box!.height / 2 - (view!.y + view!.height / 2))).toBeLessThan(4);
  });

  test('opens the count node a match is in, says so when nothing matches, and Enter chooses the first match', async ({
    house,
  }) => {
    await open(house);
    await expect.poll(() => drawn(house)).not.toContain('z_blind');
    const field = sheet(house).getByRole('searchbox', {name: 'Search a device'});
    await field.fill('blind');
    await expect.poll(() => drawn(house)).toContain('z_blind');
    await field.press('Enter');
    await expect(strip(house)).toContainText('Den blind');
    await field.fill('no such device');
    await expect(sheet(house).getByRole('status')).toHaveText('No device matches');
    await field.fill('');
    await expect(sheet(house).getByRole('status')).toHaveCount(0);
    await expect(node(house, 't_bulb')).not.toHaveClass(/faint/);
  });
});

test.describe('a tap on a device', () => {
  test('lights its path to Home Assistant and dims the rest, and the strip says the path in words with its link, state and last seen', async ({
    house,
  }) => {
    await open(house);
    await expect(strip(house)).toContainText('Tap a device to see its path to Home Assistant');
    await node(house, 't_bulb').click();
    for (const id of ['t_bulb', 't_speaker', '@home']) await expect(node(house, id)).toHaveClass(/onpath/);
    await expect(node(house, 't_bulb')).toHaveClass(/sel/);
    await expect(node(house, 't_motion')).not.toHaveClass(/onpath/);
    await expect(sheet(house).locator('hp-connection-drawing path.edge.hit')).toHaveCount(2);
    await expect(picture(house)).toHaveClass(/dim/);
    await expect(strip(house).locator('h3')).toContainText('Kitchen bulb');
    await expect(strip(house).locator('.chain .hop')).toHaveText(['Kitchen bulb', 'Den speaker', 'Home Assistant']);
    await expect(strip(house).locator('.chain .link')).toHaveText(['Thread', 'Network']);
    await expect(strip(house).locator('.say')).toHaveText(
      'Kitchen bulb, over Thread, through Den speaker, to Home Assistant',
    );
    await expect(strip(house).locator('dl.facts')).toContainText('Link Thread State Online Last seen 1 min ago');
    // a second tap on the same device lets go of it
    await node(house, 't_bulb').click();
    await expect(node(house, 't_bulb')).not.toHaveClass(/onpath/);
  });

  test('an offline device on a path the house does not know says so', async ({house}) => {
    await open(house);
    await node(house, 't_side').click();
    await expect(strip(house).locator('.chain .link')).toHaveText(['Path unknown', 'Path unknown']);
    await expect(strip(house).locator('dl.facts')).toContainText('State Offline');
  });

  test('has a link to the device’s page in Home Assistant, opened in the top window', async ({house}) => {
    await open(house);
    await node(house, 't_bulb').click();
    const link = strip(house).getByRole('link', {name: 'Open in Home Assistant'});
    await expect(link).toHaveAttribute('href', '/config/devices/device/t_bulb');
    await expect(link).toHaveAttribute('target', '_top');
  });

  test('Open asks the shell for the device’s own sheet, which replaces this one; a device with no sheet has no button', async ({
    house,
  }) => {
    await open(house);
    await node(house, 'u_ap1').click();
    await strip(house).getByRole('button', {name: 'Open the device'}).click();
    await expect(house.root().locator('hp-ap-sheet hp-sheet .sheet')).toBeVisible();
    await expect(sheet(house)).toHaveCount(0);
    await house.page.keyboard.press('Escape');
    await expect(house.root().locator('hp-ap-sheet')).toHaveCount(0);
    await button(house).click();
    await node(house, 'b_plant').click();
    await expect(strip(house).locator('h3')).toContainText('Plant sensor');
    await expect(strip(house).locator('button.open')).toHaveCount(0);
    await node(house, 't_bulb').click();
    await strip(house).getByRole('button', {name: 'Open the light'}).click();
    // the lamp's own history, drawn by Lights over the screen
    await expect(house.root().locator('hp-lights-pane hp-sheet .sheet')).toBeVisible();
    await expect(sheet(house)).toHaveCount(0);
  });

  test('a device a count node hides is reached by opening it, and it closes again', async ({house}) => {
    await open(house);
    await expect(node(house, '@count:z_hub')).toContainText('4 devices');
    await node(house, '@count:z_hub').click();
    await expect.poll(() => drawn(house)).toEqual(expect.arrayContaining(['z_blind', 'z_plug', 'z_lamp', 'z_plug2']));
    await expect.poll(() => drawn(house)).not.toContain('@count:z_hub');
    await node(house, 'z_blind').click();
    await expect(strip(house).locator('.chain .hop')).toHaveText(['Den blind', 'Zigbee hub', 'Home Assistant']);
    await expect(strip(house).getByRole('button', {name: 'Open the cover'})).toBeVisible();
    // the hub says it is open, and its button closes it in place
    await sheet(house).locator(`g.node[data-id="z_hub"] g.fold`).click();
    await expect.poll(() => drawn(house)).toContain('@count:z_hub');
    await expect.poll(() => drawn(house)).not.toContain('z_blind');
  });

  test('the clients of an access point are a count that opens in place, and a client whose path is not known is in a group', async ({
    house,
  }) => {
    await open(house);
    // four clients on the Hallway AP fold into one count node, the two on the Upstairs AP are drawn, the rest hang off a group, path unknown
    await expect(node(house, '@count:u_ap1')).toContainText('4 devices');
    await expect(node(house, '@count:u_ap1')).toContainText('on Wi-Fi');
    await expect.poll(() => drawn(house)).not.toContain('k_camera');
    await expect.poll(() => drawn(house)).toEqual(expect.arrayContaining(['k_laptop', 'n_lamp', '@group:wifi']));
    await expect(node(house, '@group:ethernet')).toContainText('2 devices');
    await node(house, '@count:u_ap1').click();
    await expect
      .poll(() => drawn(house))
      .toEqual(expect.arrayContaining(['k_tablet', 'k_display', 'k_phone', 'k_camera']));
    await expect.poll(() => drawn(house)).not.toContain('@count:u_ap1');
    // a client the count hid is reached: its path is the access point's, over Wi-Fi
    await node(house, 'k_camera').click();
    await expect(strip(house).locator('.chain .hop')).toHaveText([
      'Hall camera',
      'Hallway AP',
      'Main switch',
      'Gateway',
      'Home Assistant',
    ]);
    await expect(strip(house).locator('.chain .link').first()).toHaveText('Wi-Fi');
    // a cable client says that its path is not known: nothing told which switch or port
    await node(house, 'k_desktop').click();
    await expect(strip(house).locator('.chain .hop')).toHaveText(['Office desktop', 'Ethernet', 'Home Assistant']);
    await expect(strip(house).locator('.chain .link')).toHaveText(['Path unknown', 'Path unknown']);
    // the access point closes its clients again
    await sheet(house).locator('g.node[data-id="u_ap1"] g.fold').click();
    await expect.poll(() => drawn(house)).toContain('@count:u_ap1');
  });

  test('the cloud is one group that opens in place', async ({house}) => {
    await open(house);
    await expect(node(house, '@group:cloud')).toContainText('4 services');
    await expect.poll(() => drawn(house)).not.toContain('c_car');
    await node(house, '@group:cloud').click();
    await expect
      .poll(() => drawn(house))
      .toEqual(expect.arrayContaining(['c_car', 'c_station', 'c_meter', 'c_weather']));
  });
});

test.describe('the pan and zoom', () => {
  test('the buttons zoom and fit, a drag pans, and the wheel zooms about the pointer', async ({house}) => {
    await open(house);
    const fitted = await transform(house);
    const zoom = (name: string) => sheet(house).getByRole('button', {name});
    const scale = (text: string | null) => Number(/scale\(([\d.]+)\)/.exec(text ?? '')![1]);
    await zoom('Zoom in').click();
    await expect.poll(async () => scale(await transform(house))).toBeGreaterThan(scale(fitted));
    await zoom('Zoom out').click();
    await zoom('Zoom out').click();
    await expect.poll(async () => scale(await transform(house))).toBeLessThan(scale(fitted));
    await zoom('Fit to the screen').click();
    await expect.poll(() => transform(house)).toBe(fitted);
    // a drag on the empty picture moves it without choosing anything
    const view = (await sheet(house).locator('.view').boundingBox())!;
    const [x, y] = [view.x + 20, view.y + view.height - 30];
    await house.page.mouse.move(x, y);
    await house.page.mouse.down();
    await house.page.mouse.move(x + 60, y - 25, {steps: 5});
    await house.page.mouse.up();
    await expect.poll(() => transform(house)).not.toBe(fitted);
    await expect(strip(house)).toContainText('Tap a device');
    await house.page.mouse.move(view.x + view.width / 2, view.y + view.height / 2);
    const before = scale(await transform(house));
    await house.page.mouse.wheel(0, -200);
    await expect.poll(async () => scale(await transform(house))).toBeGreaterThan(before);
  });
});

// A house the Whole house button is not drawn in (it is on the map card of a house with a gateway) is asked for as the button asks, from its Network page (which the bridge's sensor gives it): the sheet request
const askFor = async (house: House) => {
  await fontsLoaded(house);
  await house.tab('network');
  await house
    .root()
    .locator('#pane-network')
    .evaluate(pane =>
      pane.dispatchEvent(
        new CustomEvent('sheet-request', {bubbles: true, composed: true, detail: {id: 'network.connections'}}),
      ),
    );
  await expect(sheet(house).locator('hp-connection-drawing g.node').first()).toBeVisible();
  await expect.poll(() => transform(house)).not.toBe('translate(0 0) scale(1)');
};

test.describe('while the devices are being read', () => {
  type Panel = {hass: {devices?: object}};
  test('says so and draws no picture, and the picture fills the same sheet when the registries arrive', async ({
    house,
  }) => {
    await open(house);
    // the panel is handed a hass whose device registry has not arrived (as before Home Assistant has sent it): the open sheet says it is reading and draws nothing
    await house.root().evaluate(panel => {
      const el = panel as unknown as Panel & {held?: object};
      el.held = el.hass;
      el.hass = {...el.hass, devices: undefined};
    });
    await expect(sheet(house).getByRole('status')).toHaveText('Reading the devices…');
    await expect(sheet(house).locator('hp-connection-drawing')).toHaveCount(0);
    await expect(host(house).locator('> [slot="sub"]')).toHaveCount(0);
    await host(house).evaluate(el => void ((el as unknown as {mark?: boolean}).mark = true));
    await house.root().evaluate(panel => {
      const el = panel as unknown as Panel & {held: object};
      el.hass = {...el.held};
    });
    await expect(sheet(house).locator('hp-connection-drawing g.node').first()).toBeVisible();
    await expect(host(house).locator('> [slot="sub"]')).toHaveText('32 devices · 2 offline');
    await expect(sheet(house).getByRole('status')).toHaveCount(0);
    // one sheet throughout: a second one would come in again and lose the opener the focus goes back to
    expect(await host(house).evaluate(el => (el as unknown as {mark?: boolean}).mark)).toBe(true);
  });
});

test.describe('in French', () => {
  test.use({houseOpts: {house: 'connections', time: AFTERNOON, frozen: true, lang: 'fr'}});

  test('the header, the sentence, the captions, the chips and the legend are in Québec French', async ({house}) => {
    await open(house);
    await expect(host(house).getByRole('dialog', {name: 'Carte des connexions'})).toBeVisible();
    await expect(host(house).locator('> [slot="sub"]')).toHaveText('32 appareils · 2 hors ligne');
    await expect(picture(house)).toHaveAttribute(
      'aria-label',
      '32 appareils : 6 par câble, 8 en Wi-Fi, 5 sur Thread, 5 Zigbee, 3 Bluetooth, 4 par le nuage, 1 sur le réseau local ; 2 sont hors ligne',
    );
    expect(await sheet(house).locator('hp-connection-drawing text.cap').allTextContents()).toEqual([
      'Équipement et clients',
      'Thread',
      'Zigbee',
      'Bluetooth',
      'Filaire',
      'Wi-Fi',
      'Réseau local',
      'Nuage',
    ]);
    const chips = sheet(house).locator('button.chip');
    expect(await chips.evaluateAll(els => els.map(el => el.textContent.replace(/\s+/g, ' ').trim()))).toEqual([
      'Tous 32',
      'Filaire 6',
      'Wi-Fi 8',
      'Thread 5',
      'Zigbee 5',
      'Bluetooth 3',
      'Nuage 4',
      'Réseau local 1',
      'Hors ligne seulement 2',
    ]);
    await expect(sheet(house).locator('ul.key li')).toHaveText([
      'Filaire',
      'Wi-Fi',
      'Thread',
      'Zigbee',
      'Bluetooth',
      'Nuage',
      'Type inconnu',
      'Chemin inconnu',
    ]);
    await expect(node(house, 't_side')).toContainText('Hors ligne');
    // a box too narrow for the words ends them in an ellipsis ("Routeur de pér…"), and its title says them whole
    await expect(node(house, 't_speaker').locator('title')).toHaveText('Den speaker, Routeur de périphérie');
    await expect(node(house, '@count:u_ap1')).toContainText('4 appareils');
    await expect(node(house, '@count:u_ap1')).toContainText('en Wi-Fi');
    await expect(node(house, '@group:cloud')).toContainText('4 services');
    await expect(sheet(house).getByRole('button', {name: 'Agrandir'})).toBeVisible();
    await expect(sheet(house).getByRole('button', {name: 'Ajuster à l’écran'})).toBeVisible();
  });

  test('the strip says the path in words, with the link, the state and when it was last seen, and the buttons', async ({
    house,
  }) => {
    await open(house);
    await expect(strip(house)).toContainText('Touchez un appareil pour voir son chemin jusqu’à Home Assistant');
    await node(house, 't_bulb').click();
    await expect(strip(house).locator('.say')).toHaveText(
      'Kitchen bulb, sur Thread, en passant par Den speaker, jusqu’à Home Assistant',
    );
    await expect(strip(house).locator('.chain .link')).toHaveText(['Thread', 'Réseau']);
    await expect(strip(house).locator('dl.facts')).toContainText('Lien Thread État En ligne Vu il y a 1 min');
    await expect(strip(house).getByRole('button', {name: 'Voir la lumière'})).toBeVisible();
    await expect(strip(house).getByRole('link', {name: 'Ouvrir dans Home Assistant'})).toBeVisible();
    await node(house, 't_side').click();
    await expect(strip(house).locator('.chain .link')).toHaveText(['Chemin inconnu', 'Chemin inconnu']);
    await expect(strip(house).locator('dl.facts')).toContainText('État Hors ligne');
  });

  test('the search says so in French when nothing matches', async ({house}) => {
    await open(house);
    const field = sheet(house).getByRole('searchbox', {name: 'Rechercher un appareil'});
    await field.fill('no such device');
    await expect(sheet(house).getByRole('status')).toHaveText('Aucun appareil ne correspond');
  });
});

test.describe('network.map.hide', () => {
  test.use({
    houseOpts: {
      house: 'connections',
      time: AFTERNOON,
      frozen: true,
      // a display name, a device id and the gateway, which is never left out
      cfg: {network: {map: {hide: ['Kitchen bulb', 'k_laptop', 'Gateway']}}},
    },
  });

  test('leaves the devices the household names off the map and out of the counts, and never the equipment', async ({
    house,
  }) => {
    await open(house);
    await expect(host(house).locator('> [slot="sub"]')).toHaveText('30 devices · 2 offline');
    const ids = await drawn(house);
    expect(ids).not.toContain('t_bulb');
    expect(ids).not.toContain('k_laptop');
    expect(ids).toContain('u_gw');
    await expect(chip(house, 'thread')).toContainText('4');
  });
});

test.describe('a house with no UniFi', () => {
  test.use({houseOpts: {house: 'connections-plain', time: AFTERNOON, frozen: true}});

  test('draws no equipment layer: the branches hang off Home Assistant, and a line says the equipment is unknown', async ({
    house,
  }) => {
    await askFor(house);
    const ids = await drawn(house);
    expect(ids).toEqual(expect.arrayContaining(['@home', 't_speaker', '@group:thread', 'z_hub', '@group:network']));
    expect(ids.some(id => id.startsWith('u_'))).toBe(false);
    expect(await sheet(house).locator('hp-connection-drawing text.cap').allTextContents()).toEqual([
      'Thread',
      'Zigbee',
      'Bluetooth',
      'Local network',
      'Cloud',
    ]);
    await expect(sheet(house).locator('p.unknown-note')).toHaveText('Network equipment unknown');
    await expect(host(house).locator('> [slot="sub"]')).toHaveText('20 devices · 2 offline');
    await node(house, 't_bulb').click();
    await expect(strip(house).locator('.chain .hop')).toHaveText(['Kitchen bulb', 'Den speaker', 'Home Assistant']);
  });

  test.describe('in French', () => {
    test.use({houseOpts: {house: 'connections-plain', time: AFTERNOON, frozen: true, lang: 'fr'}});
    test('says it in French', async ({house}) => {
      await askFor(house);
      await expect(sheet(house).locator('p.unknown-note')).toHaveText('Équipement réseau inconnu');
    });
  });
});

test.describe('a house with one link type', () => {
  test.use({houseOpts: {house: 'connections-one', time: AFTERNOON, frozen: true}});

  test('is one branch: no empty layer is drawn, and the one type has its chip and its caption', async ({house}) => {
    await askFor(house);
    expect(await drawn(house)).toEqual(['@home', 'z_hub', '@count:z_hub']);
    expect(await sheet(house).locator('hp-connection-drawing text.cap').allTextContents()).toEqual(['Zigbee']);
    expect(
      await sheet(house)
        .locator('button.chip')
        .evaluateAll(els => els.map(el => el.textContent.replace(/\s+/g, ' ').trim())),
    ).toEqual(['All 5', 'Zigbee 5', 'Offline only 0']);
    // the legend names the lines this house has none of too, as it always does; the picture is the one branch
    await expect(picture(house)).toHaveAttribute('aria-label', '5 devices: 5 Zigbee');
    await node(house, '@count:z_hub').click();
    await expect.poll(() => drawn(house)).toEqual(expect.arrayContaining(['z_blind', 'z_plug', 'z_lamp', 'z_plug2']));
  });
});

test.describe('a house where every device is offline', () => {
  test.use({houseOpts: {house: 'connections-offline', time: AFTERNOON, frozen: true}});

  test('keeps every device in its place with the offline ring and the word, and says how many in the header and the chip', async ({
    house,
  }) => {
    await open(house);
    await expect(host(house).locator('> [slot="sub"]')).toHaveText('32 devices · 31 offline');
    await expect(chip(house, 'offline')).toContainText('31');
    for (const id of ['u_gw', 'u_ap1', 't_speaker', 't_bulb']) {
      await expect(node(house, id)).toHaveClass(/offline/);
      await expect(node(house, id)).toContainText('Offline');
      await expect(node(house, id).locator('.cross')).toHaveCount(1);
    }
    await expect(picture(house)).toHaveAttribute('aria-label', /; 31 are offline$/);
    await chip(house, 'offline').click();
    await expect(chip(house, 'offline')).toHaveAttribute('aria-pressed', 'true');
    expect(await drawn(house)).toEqual(expect.arrayContaining(['@home', 'u_gw', 't_speaker']));
  });
});
