// The home's health in the Status checks (spec 28, Home health 1): the four areas of the bridge and the UniFi equipment, through the pill and its popup.
// The bridge's sensors are set through the harness the way Home Assistant hands the panel a new state; the made-up house has the bridge, its four scopes healthy, and a test of a house without it takes its sensors away.
// Spec 28, Home health 4 adds the internet to the smart stack: the red "Internet down" card, the amber "On the backup line" card, on the Home card and the idle clock.
// Test titles start with the check's number in docs/specs/01-playwright-test.md.
import AxeBuilder from '@axe-core/playwright';
import type {Locator} from '@playwright/test';
import {test, expect, tabletOnly, type House} from './fixtures';
import {FULL_CFG} from './houses';
import {pill, stopCharging, openFrontDoor, openPopup} from './live';
import {NIGHT, goIdle} from './idle';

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

// The internet in the smart stack (Home health 4): what the bridge says of the Internet scope and the lines, drawn by the stack on the Home card and beside the idle clock.
// Each test is at 11:30 pm, when the car and the speaker take turns, so a red card is the one that pins itself and an amber one is the one that goes first.
const stackKey = (house: House, stack: '#hstk' | '#istk') =>
  house.root().locator(`${stack} .sc`).getAttribute('data-k');

/** the internet is out for four minutes: the scope at Problem since then, with the rules' issue */
const internetDown = async (house: House) => {
  await issues(house, [{issue: 'wan_down', scope: 'Internet', phase: 'Problem', ageS: 240}]);
  await house.setStateSince('sensor.home_health_internet', {state: '4'}, 4 * 60_000);
};

/** the main line is down and the backup up, since twelve minutes: the two line vectors the bridge reads */
const onBackupLine = async (house: House) => {
  const vector = (rows: [string, number][]) => ({
    result: rows.map(([group, value]) => ({
      metric: {wan_networkgroup: group},
      value: [Date.now() / 1000, String(value)],
    })),
  });
  await house.setState('sensor.network_lines_priority', {
    attributes: vector([
      ['WAN', 1],
      ['WAN2', 2],
    ]),
  });
  await house.setStateSince(
    'sensor.network_lines',
    {
      state: '1',
      attributes: vector([
        ['WAN', 0],
        ['WAN2', 1],
      ]),
    },
    12 * 60_000,
  );
};

test.describe('the internet in the stack', () => {
  test.use({houseOpts: {cfg: FULL_CFG, time: NIGHT}});

  test('14 while the internet is down a red card pins itself on the idle clock, with how long, and its tap opens Network', async ({
    house,
  }) => {
    await internetDown(house);
    await goIdle(house);
    const card = house.root().locator('#istk .sc');
    await expect(card).toHaveAttribute('data-k', 'netdown');
    await expect(card).toHaveClass(/red/);
    await expect(card).toContainText('Internet down');
    await expect(card).toContainText('min');
    // red pins itself: the car and the speaker no longer take turns
    await expect(house.root().locator('#istk .sdots i')).toHaveCount(0);
    await card.click();
    await expect(house.root().locator('#idle')).toBeHidden();
    await expect(house.root().locator('#pane-network')).toBeVisible();
  });

  test('15 the card goes the moment the scope leaves Problem, and a Recovering issue does not end it', async ({
    house,
  }) => {
    await internetDown(house);
    await goIdle(house);
    await expect(house.root().locator('#istk .sc')).toHaveAttribute('data-k', 'netdown');
    // the rules say Recovering for the issue while the scope is still at Problem: still down
    await issues(house, [{issue: 'wan_down', scope: 'Internet', phase: 'Recovering', ageS: 250}]);
    await expect(house.root().locator('#istk .sc')).toHaveAttribute('data-k', 'netdown');
    await scope(house, 'internet', 0);
    await issues(house, []);
    await expect.poll(() => stackKey(house, '#istk')).not.toBe('netdown');
  });

  test('16 on the backup line an amber card says so with the time it switched, and it is not "down"', async ({
    house,
  }) => {
    await onBackupLine(house);
    await goIdle(house);
    const card = house.root().locator('#istk .sc');
    await expect(card).toHaveAttribute('data-k', 'netbackup');
    await expect(card).toHaveClass(/amber/);
    await expect(card).toContainText('On the backup line');
    await expect(card).toContainText('since 11:18 pm');
    await expect(card).not.toContainText('down');
  });

  test('17 the card reads in French', async ({house}) => {
    await house.setLanguage('fr');
    await onBackupLine(house);
    await goIdle(house);
    await expect(house.root().locator('#istk .sc[data-k="netbackup"]')).toContainText('Sur la ligne de secours');
  });

  test('18 a healthy house has no internet card at all', async ({house}) => {
    await goIdle(house);
    for (const key of ['netdown', 'netbackup', 'netback'])
      await expect(house.root().locator(`#istk .sc[data-k="${key}"]`)).toHaveCount(0);
  });
});

test.describe('the internet on the Home card', () => {
  test.beforeEach(tabletOnly);
  test.use({houseOpts: {cfg: FULL_CFG, time: NIGHT}});

  test('19 a tablet’s Home card shows the red card, and a tap opens Network', async ({house}) => {
    await internetDown(house);
    await expect.poll(() => stackKey(house, '#hstk')).toBe('netdown');
    await house.root().locator('#hstk .sc').click();
    await expect(house.root().locator('#pane-network')).toBeVisible();
  });

  test('20 the amber card takes its turn with the car and the speaker on the Home card', async ({house}) => {
    await onBackupLine(house);
    // with the Home sentence's four tiles (ADR 0076), the car and the speaker
    await expect(house.root().locator('#hstk .sdots i')).toHaveCount(7);
    for (let i = 0; i < 7 && (await stackKey(house, '#hstk')) !== 'netbackup'; i++) await house.clock.runFor(20_000);
    await expect(house.root().locator('#hstk .sc')).toHaveClass(/amber/);
    await expect(house.root().locator('#hstk .sc')).toContainText('On the backup line');
  });
});

// Home health 5: the evening's "network updates waiting" filler and the amber "speed below plan" card.
// The made-up house has one firmware update waiting and a speed test two hours old at 612 of a 1000 Mb/s plan.

/** the last speed test gave `down` Mb/s, `agoH` hours ago (the plan is 1000 Mb/s) */
const speedTest = async (house: House, down: number, agoH = 2) => {
  // the page's clock is the made-up house's, not the test runner's
  const at = await house.page.evaluate(ago => new Date(Date.now() - ago).toISOString(), agoH * 3_600_000);
  await house.setState('sensor.network_speedtest_download', {state: String(down)});
  await house.setState('sensor.network_speedtest_at', {state: at});
};

test.describe('the speed below the plan', () => {
  test.use({houseOpts: {cfg: FULL_CFG, time: NIGHT}});

  test('21 a speed test under half the plan is an amber card with both numbers, and the made-up house’s own is none', async ({
    house,
  }) => {
    await goIdle(house);
    await expect(house.root().locator('#istk .sc[data-k="netspeed"]')).toHaveCount(0);
    await speedTest(house, 400);
    const card = house.root().locator('#istk .sc[data-k="netspeed"]');
    await expect.poll(() => stackKey(house, '#istk')).toBe('netspeed');
    await expect(card).toHaveClass(/amber/);
    await expect(card).toContainText('Speed below plan');
    await expect(card).toContainText('400');
    await expect(card).toContainText('of 1,000 Mb/s');
    await card.click();
    await expect(house.root().locator('#pane-network')).toBeVisible();
  });

  test('22 a test a day old, or at half the plan, makes no card', async ({house}) => {
    await goIdle(house);
    await speedTest(house, 400, 25);
    await expect(house.root().locator('#istk .sc[data-k="netspeed"]')).toHaveCount(0);
    await speedTest(house, 500, 1);
    await expect(house.root().locator('#istk .sc[data-k="netspeed"]')).toHaveCount(0);
  });

  test('23 the card reads in French', async ({house}) => {
    await house.setLanguage('fr');
    await speedTest(house, 400);
    await goIdle(house);
    await expect(house.root().locator('#istk .sc[data-k="netspeed"]')).toContainText('Vitesse sous le forfait');
  });
});

test.describe('the network updates in the evening', () => {
  // 7:30 pm, with the speaker stopped: the fillers show only when no other card does
  test.use({houseOpts: {cfg: FULL_CFG, time: '2026-11-07T19:30:00-05:00'}});

  test('24 the made-up house’s waiting update is a filler in the evening, and it opens Network', async ({house}) => {
    await house.setState('media_player.living_room_speaker', {state: 'idle'});
    await goIdle(house);
    // the fillers (Energy today, this one and who's home) take turns, a turn every twenty seconds
    for (let i = 0; i < 3 && (await stackKey(house, '#istk')) !== 'netfirmware'; i++) await house.clock.runFor(20_000);
    await expect(house.root().locator('#istk .sc')).toHaveAttribute('data-k', 'netfirmware');
    await expect(house.root().locator('#istk .sc')).toContainText('1 network update waiting');
    await house.root().locator('#istk .sc').click();
    await expect(house.root().locator('#pane-network')).toBeVisible();
  });
});
