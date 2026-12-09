// The connection map on a phone (spec 54, ticket 5 of 6, issue #1128): the same `network.connections` sheet is an outline of the tree, not a drawing: Home Assistant first, a collapsible group for each branch, a row for each device,
// and under the row tapped a card with the device's path to Home Assistant as a vertical chain, with Open and "In Home Assistant". The house is the connection test house (test/houses/connections.mjs, `house: 'connections'`): 32 devices (nine of them clients of the UniFi equipment, ticket 4), 2 offline.
// The tablet's drawing is network-connections.spec.ts's.
import {test, expect, phoneOnly, fontsLoaded, type House} from './fixtures';
import {AFTERNOON} from './houses';

test.use({houseOpts: {house: 'connections', time: AFTERNOON, frozen: true}});
test.beforeEach(() => phoneOnly());

const button = (house: House) => house.root().locator('#pane-network hp-network-map button.whole');
const sheet = (house: House) => house.root().locator('hp-connection-map');
const chip = (house: House, id: string) => sheet(house).locator(`button.chip[data-chip="${id}"]`);
const head = (house: House, key: string) => sheet(house).locator(`button.ol-head[data-group="${key}"]`);
const row = (house: House, id: string) => sheet(house).locator(`button.ol-row[data-id="${id}"]`);
const card = (house: House) => sheet(house).locator('section.ol-card');
const open = async (house: House) => {
  await fontsLoaded(house);
  await house.tab('network');
  await button(house).click();
  await expect(sheet(house).locator('ul.ol')).toBeVisible();
};
/** The names of the rows shown, in order. */
const shown = (house: House) =>
  sheet(house)
    .locator('button.ol-row .ol-name')
    .evaluateAll(els =>
      els.map(el => {
        const copy = el.cloneNode(true) as HTMLElement;
        copy.querySelector('small')?.remove();
        return copy.textContent.trim();
      }),
    );

test.describe('the outline', () => {
  test('is a list, not a drawing: Home Assistant first, then a collapsed group for each branch with its count', async ({
    house,
  }) => {
    await open(house);
    await expect(house.root().locator('#pane-network hp-network-map')).toBeAttached();
    await expect(sheet(house).locator('hp-connection-drawing')).toHaveCount(0);
    await expect(sheet(house).getByRole('dialog', {name: 'Connection map'})).toBeVisible();
    await expect(sheet(house).locator('> hp-sheet > [slot="sub"]')).toHaveText('32 devices · 2 offline');
    // a real list for a screen reader: a list of Home Assistant and the groups, each group a button that says whether it is open
    const list = sheet(house).getByRole('list', {name: 'Devices by connection'});
    await expect(list.locator('> li').first()).toContainText('Home Assistant');
    await expect(list.locator('> li').first()).toContainText('Every path ends here');
    expect(
      await sheet(house)
        .locator('button.ol-head')
        .evaluateAll(els => els.map(el => el.textContent.replace(/\s+/g, ' ').trim())),
    ).toEqual([
      'Thread 3',
      'Gateway and equipment 11',
      'Thread, path unknown 2',
      'Zigbee 5',
      'Bluetooth 3',
      'Ethernet, path unknown 2',
      'Wi-Fi, path unknown 1',
      'Local network 1',
      'Cloud 4',
    ]);
    await expect(head(house, 'thread')).toHaveAttribute('aria-expanded', 'false');
    await expect(sheet(house).locator('button.ol-row')).toHaveCount(0);
  });

  test('a group opens and closes, and its rows say the name, the link and the state', async ({house}) => {
    await open(house);
    await head(house, 'thread').click();
    await expect(head(house, 'thread')).toHaveAttribute('aria-expanded', 'true');
    expect(await shown(house)).toEqual(['Den speaker', 'Hall motion', 'Kitchen bulb']);
    await expect(row(house, 't_speaker')).toContainText('Border router · 2 devices');
    await expect(row(house, 't_bulb')).toContainText('Thread');
    await expect(row(house, 't_bulb')).toContainText('Online');
    // a device's own devices are a list under its row
    await expect(sheet(house).locator('li:has(> button[data-id="t_speaker"]) > ul.ol-kids button.ol-row')).toHaveCount(
      2,
    );
    await head(house, 'threadUnknown').click();
    await expect(row(house, 't_side')).toContainText('Offline');
    await head(house, 'thread').click();
    await expect(head(house, 'thread')).toHaveAttribute('aria-expanded', 'false');
    await expect(row(house, 't_bulb')).toHaveCount(0);
    await expect(row(house, 't_side')).toBeVisible();
  });

  test('draws each group’s line by its type, never by colour alone', async ({house}) => {
    await open(house);
    for (const key of ['thread', 'equipment', 'threadUnknown', 'zigbee', 'bluetooth', 'ethernet', 'wifi', 'cloud'])
      await head(house, key).click();
    const lines = await sheet(house)
      .locator('li.ol-group > ul.ol-kids')
      .evaluateAll(els => els.map(el => getComputedStyle(el).borderLeftStyle));
    // Thread, Ethernet, path unknown, Zigbee, Bluetooth, path unknown (by cable), path unknown (on Wi-Fi), the cloud
    expect(lines).toEqual(['dashed', 'solid', 'dashed', 'dashed', 'dotted', 'dashed', 'dashed', 'dashed']);
    // a path unknown is drawn the same whatever the link: the Thread devices with no border router and the clients whose access point or port is not known
    const unknown = await sheet(house)
      .locator('li.ol-group > ul.ol-kids.ol-unk')
      .evaluateAll(els => els.map(el => getComputedStyle(el).borderLeftWidth));
    expect(unknown).toHaveLength(3);
  });
});

test.describe('a tap on a device', () => {
  test('opens a card under it with its path to Home Assistant as a vertical chain, the word of each line, Open and In Home Assistant', async ({
    house,
  }) => {
    await open(house);
    await head(house, 'thread').click();
    await expect(card(house)).toHaveCount(0);
    await row(house, 't_bulb').click();
    await expect(row(house, 't_bulb')).toHaveAttribute('aria-expanded', 'true');
    await expect(row(house, 't_bulb')).toContainText('Thread · Online · seen 1 min ago');
    await expect(card(house)).toHaveCount(1);
    await expect(card(house).getByRole('heading', {name: 'Path to Home Assistant'})).toBeVisible();
    await expect(card(house).locator('.ol-chain .ol-hop')).toHaveText([
      'Kitchen bulb',
      'Den speaker',
      'Home Assistant',
    ]);
    await expect(card(house).locator('.ol-chain .ol-via')).toHaveText(['Thread', 'Network']);
    // the chain runs down the screen, and each line is its type's: dashed for Thread, solid and thin for the local network
    const ys = await card(house)
      .locator('.ol-chain .ol-hop')
      .evaluateAll(els => els.map(el => Math.round(el.getBoundingClientRect().top)));
    expect(ys[0]).toBeLessThan(ys[1]);
    expect(ys[1]).toBeLessThan(ys[2]);
    const styles = await card(house)
      .locator('.ol-chain .ol-via')
      .evaluateAll(els => els.map(el => [getComputedStyle(el).borderLeftStyle, getComputedStyle(el).borderLeftWidth]));
    expect(styles).toEqual([
      ['dashed', '3px'],
      ['solid', '2px'],
    ]);
    const link = card(house).getByRole('link', {name: 'In Home Assistant'});
    await expect(link).toHaveAttribute('href', '/config/devices/device/t_bulb');
    await expect(link).toHaveAttribute('target', '_top');
    await expect(card(house).getByRole('button', {name: 'Open the light'})).toBeVisible();
    // the card sits directly under its row
    const [r, c] = await Promise.all([row(house, 't_bulb').boundingBox(), card(house).boundingBox()]);
    expect(c!.y).toBeGreaterThanOrEqual(r!.y + r!.height - 1);
    expect(c!.y - (r!.y + r!.height)).toBeLessThan(12);
    // a second tap lets go of it; a tap on another device moves it
    await row(house, 't_bulb').click();
    await expect(card(house)).toHaveCount(0);
    await row(house, 't_bulb').click();
    await row(house, 't_motion').click();
    await expect(card(house)).toHaveCount(1);
    await expect(row(house, 't_bulb')).toHaveAttribute('aria-expanded', 'false');
  });

  test('a device on a path the house does not know says so, and one with no sheet has no Open button', async ({
    house,
  }) => {
    await open(house);
    await head(house, 'threadUnknown').click();
    await row(house, 't_side').click();
    await expect(card(house).locator('.ol-chain .ol-via')).toHaveText(['Path unknown', 'Path unknown']);
    await expect(row(house, 't_side')).toContainText('Offline');
    await expect(card(house).getByRole('link', {name: 'In Home Assistant'})).toBeVisible();
    // a temperature sensor has no sheet elsewhere: its card has no Open button, only the link to Home Assistant
    await head(house, 'bluetooth').click();
    await row(house, 'b_plant').click();
    await expect(card(house).locator('.ol-chain .ol-hop')).toHaveText(['Plant sensor', 'Bluetooth', 'Home Assistant']);
    await expect(card(house).getByRole('button')).toHaveCount(0);
    await expect(card(house).getByRole('link', {name: 'In Home Assistant'})).toBeVisible();
  });

  test('Open asks the shell for the device’s own sheet, which replaces this one', async ({house}) => {
    await open(house);
    await head(house, 'equipment').click();
    await row(house, 'u_ap1').click();
    await card(house).getByRole('button', {name: 'Open the device'}).click();
    await expect(house.root().locator('hp-ap-sheet hp-sheet .sheet')).toBeVisible();
    await expect(sheet(house)).toHaveCount(0);
  });

  test('the clients of the equipment are rows under their access point; one whose path is not known is in its link’s group', async ({
    house,
  }) => {
    await open(house);
    await head(house, 'equipment').click();
    // the drawing folds the Hallway AP's four clients into a count; the outline folds nothing
    expect(await shown(house)).toEqual([
      'Gateway',
      'Main switch',
      'Hallway AP',
      'Garage AP',
      'Den tablet',
      'Guest phone',
      'Hall camera',
      'Pantry display',
      'Upstairs AP',
      'Desk lamp',
      'Study laptop',
    ]);
    await expect(row(house, 'u_ap1')).toContainText('Ethernet · 5 devices');
    await row(house, 'k_camera').click();
    await expect(card(house).locator('.ol-chain .ol-hop')).toHaveText([
      'Hall camera',
      'Hallway AP',
      'Main switch',
      'Gateway',
      'Home Assistant',
    ]);
    await expect(card(house).locator('.ol-chain .ol-via').first()).toHaveText('Wi-Fi');
    // a cable client: nothing told which switch or port
    await head(house, 'ethernet').click();
    await row(house, 'k_desktop').click();
    await expect(card(house).locator('.ol-chain .ol-hop')).toHaveText(['Office desktop', 'Ethernet', 'Home Assistant']);
    await expect(card(house).locator('.ol-chain .ol-via')).toHaveText(['Path unknown', 'Path unknown']);
  });

  test('a Zigbee device, which the drawing folds into a count, is a row of its group', async ({house}) => {
    await open(house);
    await head(house, 'zigbee').click();
    expect(await shown(house)).toEqual(['Zigbee hub', 'Den blind', 'Hall plug', 'Living lamp', 'Office plug']);
    await row(house, 'z_blind').click();
    await expect(card(house).locator('.ol-chain .ol-hop')).toHaveText(['Den blind', 'Zigbee hub', 'Home Assistant']);
    await expect(card(house).getByRole('button', {name: 'Open the cover'})).toBeVisible();
  });
});

test.describe('the search and the filters', () => {
  test('Offline is beside the search, and the types are a scrolling row with the house’s counts', async ({house}) => {
    await open(house);
    const [search, offline, chips] = await Promise.all([
      sheet(house).locator('.tools label.search').boundingBox(),
      sheet(house).locator('.tools button.chip.off').boundingBox(),
      sheet(house).locator('.filters .scroll').boundingBox(),
    ]);
    expect(Math.abs(search!.y - offline!.y)).toBeLessThan(8);
    expect(offline!.x).toBeGreaterThan(search!.x + search!.width - 1);
    expect(chips!.y).toBeGreaterThan(search!.y + search!.height - 1);
    await expect(chip(house, 'offline')).toHaveText(/Offline\s*2/);
    // more chips than the row holds: it scrolls sideways, and the last of them is not in sight at first
    expect(
      await sheet(house)
        .locator('.filters .scroll')
        .evaluate(el => el.scrollWidth > el.clientWidth),
    ).toBe(true);
    expect(
      await sheet(house)
        .locator('.filters .scroll button.chip')
        .evaluateAll(els => els.map(el => el.textContent.replace(/\s+/g, ' ').trim())),
    ).toEqual(['All 32', 'Ethernet 6', 'Wi-Fi 8', 'Thread 5', 'Zigbee 5', 'Bluetooth 3', 'Cloud 4', 'Local network 1']);
    await expect(chip(house, 'all')).toHaveAttribute('aria-pressed', 'true');
  });

  test('a type keeps its matches in their groups, opened, and All brings the rest back', async ({house}) => {
    await open(house);
    await chip(house, 'thread').click();
    await expect(chip(house, 'thread')).toHaveAttribute('aria-pressed', 'true');
    await expect(chip(house, 'zigbee')).toContainText('5');
    expect(await shown(house)).toEqual(['Den speaker', 'Hall motion', 'Kitchen bulb', 'Front door', 'Side door']);
    await expect(head(house, 'zigbee')).toHaveCount(0);
    // the household can still close a group a filter opened
    await head(house, 'thread').click();
    expect(await shown(house)).toEqual(['Front door', 'Side door']);
    await chip(house, 'all').click();
    await expect(head(house, 'zigbee')).toHaveAttribute('aria-expanded', 'false');
  });

  test('Offline keeps the offline devices and the way to each', async ({house}) => {
    await open(house);
    await chip(house, 'offline').click();
    expect(await shown(house)).toEqual(['Side door', 'Garden station']);
    await expect(row(house, 'c_station')).toContainText('Offline');
    await chip(house, 'cloud').click();
    expect(await shown(house)).toEqual(['Garden station']);
  });

  test('the search keeps the matches, opens their groups, and says so when nothing matches', async ({house}) => {
    await open(house);
    const field = sheet(house).getByRole('searchbox', {name: 'Search a device'});
    await field.fill('kitchen');
    expect(await shown(house)).toEqual(['Den speaker', 'Kitchen bulb']);
    await field.press('Enter');
    await expect(card(house).locator('.ol-chain .ol-hop')).toHaveText([
      'Kitchen bulb',
      'Den speaker',
      'Home Assistant',
    ]);
    await field.fill('blind');
    expect(await shown(house)).toEqual(['Zigbee hub', 'Den blind']);
    await field.fill('no such device');
    await expect(sheet(house).getByRole('status')).toHaveText('No device matches');
    await field.fill('');
    await expect(sheet(house).getByRole('status')).toHaveCount(0);
    await expect(sheet(house).locator('button.ol-row')).toHaveCount(0);
  });
});

test('says it in French on a French panel', async ({house}) => {
  await house.setLanguage('fr');
  await house.tab('network');
  await button(house).click();
  await expect(sheet(house).getByRole('dialog', {name: 'Carte des connexions'})).toBeVisible();
  await expect(chip(house, 'offline')).toContainText('Hors ligne');
  await expect(sheet(house).locator('button.ol-head').nth(1)).toContainText('Passerelle et équipement');
  await head(house, 'thread').click();
  await row(house, 't_bulb').click();
  await expect(card(house).getByRole('heading', {name: 'Chemin jusqu’à Home Assistant'})).toBeVisible();
  await expect(card(house).getByRole('link', {name: 'Dans Home Assistant'})).toBeVisible();
});
