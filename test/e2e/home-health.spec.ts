// The home's health in the Status checks (spec 28, Home health 1): the four areas of the bridge and the UniFi equipment, through the pill and its popup.
// The bridge's sensors are set through the harness the way Home Assistant hands the panel a new state; the made-up house has the bridge, its four scopes healthy, and a test of a house without it takes its sensors away.
// Test titles start with the check's number in docs/specs/01-playwright-test.md.
import AxeBuilder from '@axe-core/playwright';
import type {Locator} from '@playwright/test';
import {test, expect, type House} from './fixtures';
import {FULL_CFG} from './houses';
import {pill, stopCharging, openFrontDoor, openPopup} from './live';

test.use({houseOpts: {cfg: FULL_CFG}});

/** the rules' numbers for a scope: Healthy 0, Checking 1, Warning 2, Unknown 3, Problem 4 */
const scope = (house: House, area: 'internet' | 'dns' | 'pihole' | 'unifi', n: number) =>
  house.setState(`sensor.home_health_${area}`, {state: String(n)});

/** the issues sensor: a Prometheus vector, one row for each issue, its value the age in seconds */
const issues = (
  house: House,
  rows: {issue: string; scope: string; phase: string; ageS: number; component?: string}[],
) =>
  house.setState('sensor.home_health_issues', {
    state: String(rows.length),
    attributes: {
      result: rows.map(({ageS, component = '', ...metric}) => ({
        metric: {...metric, component},
        value: [Date.now() / 1000, String(ageS)],
      })),
    },
  });

/** the bridge with all four areas healthy: the pill has nothing to say but the phrases */
const healthyBridge = async (house: House) => {
  for (const area of ['internet', 'dns', 'pihole', 'unifi'] as const) await scope(house, area, 0);
  await issues(house, []);
};

/** a house with no bridge: its four scope sensors and its issues sensor are gone, as they are when the package is not installed */
const withoutBridge = async (house: House) => {
  for (const area of ['internet', 'dns', 'pihole', 'unifi']) await house.removeState(`sensor.home_health_${area}`);
  await house.removeState('sensor.home_health_issues');
};

const crit = (pillLocator: Locator) => expect(pillLocator.locator('.latt')).toHaveAttribute('style', /--crit/);
const warn = (pillLocator: Locator) => expect(pillLocator.locator('.latt')).toHaveAttribute('style', /--warn/);

test('1 a house with no bridge says nothing of the internet, DNS, the network or ad blocking, not even that all is well', async ({
  house,
}) => {
  await stopCharging(house);
  await withoutBridge(house);
  await openFrontDoor(house); // something to open the pill on
  const popup = await openPopup(house);
  await expect(popup).toContainText('Front door'); // the popup is open and lists the door: it has the whole Status block
  for (const phrase of [/Internet/, /DNS/, /Ad blocking/, /can't check/i, /Network OK/, /offline/i])
    await expect(popup).not.toContainText(phrase);
});

test('2 an internet Problem turns the pill red, with what is wrong and for how long', async ({house}) => {
  await stopCharging(house);
  await healthyBridge(house);
  await issues(house, [{issue: 'wan_down', scope: 'Internet', phase: 'Problem', ageS: 240}]);
  await scope(house, 'internet', 4);
  await expect(pill(house)).toContainText(/needs attention/);
  await crit(pill(house));
  const popup = await openPopup(house);
  await expect(popup).toContainText('Internet');
  await expect(popup).toContainText('The internet line is down · Down for 4 min');
  // the other three areas are fine and say so
  await expect(popup).toContainText('DNS OK');
  await expect(popup).not.toContainText('Internet OK');
});

test('3 a Warning is amber', async ({house}) => {
  await stopCharging(house);
  await healthyBridge(house);
  await issues(house, [{issue: 'dns_slow', scope: 'DNS', phase: 'Warning', ageS: 600}]);
  await scope(house, 'dns', 2);
  await expect(pill(house)).toContainText(/needs attention/);
  await warn(pill(house));
  const popup = await openPopup(house);
  await expect(popup).toContainText('Websites are slow to look up · For 10 min');
});

test('4 monitoring that cannot be checked is one amber item, never an outage', async ({house}) => {
  await stopCharging(house);
  await healthyBridge(house);
  await scope(house, 'unifi', 3);
  await expect(pill(house)).toContainText(/needs attention/);
  await warn(pill(house));
  const popup = await openPopup(house);
  await expect(popup).toContainText("Can't check the network right now");
  await expect(popup).not.toContainText('The internet line is down');
});

test('5 an area still being confirmed, or recovering, shows no item: only the recovering one says so', async ({
  house,
}) => {
  await stopCharging(house);
  await healthyBridge(house);
  await scope(house, 'dns', 1);
  await issues(house, [
    {issue: 'dns_slow', scope: 'DNS', phase: 'Checking', ageS: 20},
    {issue: 'pihole_api', scope: 'Pi-hole', phase: 'Recovering', ageS: 30},
  ]);
  await openFrontDoor(house); // a pill to open: the clear phrases are in the same popup
  const popup = await openPopup(house);
  await expect(popup).toContainText('Ad blocking recovering');
  await expect(popup).toContainText('Internet OK');
  await expect(popup).not.toContainText('DNS OK');
  await expect(popup).not.toContainText('Websites are slow to look up');
});

test('6 without the bridge, a UniFi switch that is offline is red', async ({house}) => {
  await stopCharging(house);
  await withoutBridge(house);
  await house.setState('sensor.switch_state', {state: 'disconnected'});
  await expect(pill(house)).toContainText(/needs attention/);
  await crit(pill(house));
  const popup = await openPopup(house);
  await expect(popup).toContainText('Switch offline');
  await expect(popup).toContainText('Whatever hangs off this switch has no network.');
});

test("7 with the bridge's UniFi area, the rules speak for the equipment: the integration adds no duplicate", async ({
  house,
}) => {
  await stopCharging(house);
  await healthyBridge(house);
  await house.setState('sensor.switch_state', {state: 'disconnected'});
  await issues(house, [{issue: 'unifi_devices', scope: 'UniFi', phase: 'Problem', ageS: 120, component: 'Switch'}]);
  await scope(house, 'unifi', 4);
  const popup = await openPopup(house);
  await expect(popup).toContainText('Network equipment is offline · Down for 2 min');
  await expect(popup).not.toContainText('Switch offline');
});

test('8 the items read in French', async ({house}) => {
  await house.setLanguage('fr');
  await stopCharging(house);
  await healthyBridge(house);
  await issues(house, [{issue: 'wan_down', scope: 'Internet', phase: 'Problem', ageS: 240}]);
  await scope(house, 'internet', 4);
  const popup = await openPopup(house);
  await expect(popup).toContainText('La ligne Internet est coupée · Panne depuis 4 min');
  await expect(popup).toContainText('DNS : OK');
});

test('9 the made-up house has the bridge with all four areas healthy: the popup says so, and lists no item of the network', async ({
  house,
}) => {
  await stopCharging(house);
  await openFrontDoor(house); // something to open the pill on
  const popup = await openPopup(house);
  for (const phrase of ['Internet OK', 'DNS OK', 'Network OK', 'Ad blocking OK'])
    await expect(popup).toContainText(phrase);
  await expect(popup).not.toContainText(/offline|can't check/i);
});

// where focus is, through every shadow root: does it sit inside the selector's element
const focusIn = (house: House, selector: string) =>
  house.page.evaluate(sel => {
    let el: Element | null = document.activeElement;
    while (el?.shadowRoot?.activeElement) el = el.shadowRoot.activeElement;
    for (let node: Node | null = el; node; node = node.parentNode ?? (node as ShadowRoot).host ?? null) {
      if (node instanceof Element && node.matches(sel)) return true;
    }
    return false;
  }, selector);

test('10 an item of the network is a button: a tap closes the popup and shows the Network tab, with the focus in its view', async ({
  house,
}) => {
  await stopCharging(house);
  await healthyBridge(house);
  await issues(house, [{issue: 'wan_down', scope: 'Internet', phase: 'Problem', ageS: 240}]);
  await scope(house, 'internet', 4);
  const popup = await openPopup(house);
  const item = popup.getByRole('button', {name: /The internet line is down/});
  await expect(item).toBeVisible();
  const violations = async () =>
    (await new AxeBuilder({page: house.page}).include('home-panel').analyze()).violations
      .filter(v => v.impact === 'serious' || v.impact === 'critical')
      .map(v => v.id);
  expect(await violations(), 'the popup with its button').toEqual([]);
  await item.click();
  await expect(popup).toBeHidden();
  await expect(house.root().locator('#pane-network')).toBeVisible();
  await expect(house.root().locator('#rail .rtab[data-tab="network"]').first()).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await expect.poll(() => focusIn(house, '#pane-network')).toBe(true);
  expect(await violations(), 'the Network tab').toEqual([]);
});

test('11 an item of the integration, without the bridge, opens the Network tab too', async ({house}) => {
  await stopCharging(house);
  await withoutBridge(house);
  await house.setState('sensor.switch_state', {state: 'disconnected'});
  const popup = await openPopup(house);
  await popup.getByRole('button', {name: /Switch offline/}).click();
  await expect(popup).toBeHidden();
  await expect(house.root().locator('#pane-network')).toBeVisible();
});

test('12 the amber item of an area that cannot be checked opens the Network tab too', async ({house}) => {
  await stopCharging(house);
  await healthyBridge(house);
  await scope(house, 'dns', 3);
  const popup = await openPopup(house);
  await popup.getByRole('button', {name: /Can't check DNS right now/}).click();
  await expect(popup).toBeHidden();
  await expect(house.root().locator('#pane-network')).toBeVisible();
});

test('13 an item that is not the network’s stays words: no button, nothing to tap', async ({house}) => {
  await stopCharging(house);
  await healthyBridge(house);
  await openFrontDoor(house);
  const popup = await openPopup(house);
  await expect(popup).toContainText('Front door');
  await expect(popup.locator('button.arow')).toHaveCount(0);
  await expect(popup.locator('.arow')).not.toHaveCount(0);
});
