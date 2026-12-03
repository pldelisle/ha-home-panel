// The panel in a real Home Assistant (ADR 0056, spec 42's nightly job): signed in with the seeded token, it opens at /home-panel, draws
// Home, switches a light that Home Assistant then reports switched, round-trips the frontend's system data and says the version that was built.
// It asserts little on purpose: everything else is tested through the fake `hass` of test/e2e/ and the pure functions (ADR 0005). It records
// no baseline. The house is test/real-ha/house/configuration.yaml, made up; scripts/real-ha.mjs seeds it and writes .real-ha/state.json.
// Must not: name a real person, address or device, or write anything to Home Assistant but the light and the one system-data key below.
import {readFileSync} from 'node:fs';
import {test as base, expect, type Locator, type Page} from '@playwright/test';

interface Seeded {
  url: string;
  token: string;
  version: string;
}

const pkg = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8')) as {version: string};
const seeded = (): Seeded => {
  try {
    return JSON.parse(readFileSync(new URL('../../.real-ha/state.json', import.meta.url), 'utf8')) as Seeded;
  } catch {
    throw new Error('.real-ha/state.json is missing: run npm run real-ha -- start first (see the README, "Develop").');
  }
};

// the light the test switches, and its room (test/real-ha/house/configuration.yaml)
const LIGHT = 'light.kitchen_light';
const ROOM = 'Kitchen';
// a key no panel reads, so the round trip changes nothing the panel draws
const NIGHTLY_KEY = 'home_panel_nightly';

// read once, when the file loads: without a seeded Home Assistant there is nothing to run against
const ha = seeded();

const test = base.extend<{panel: Locator}>({
  panel: async ({page}, use) => {
    const errors: string[] = [];
    // an error thrown in the panel's own files; Home Assistant's frontend may report its own, which are not the panel's
    page.on('pageerror', e => {
      if (/home_panel_files|home-panel/.test(`${e.stack ?? ''}`)) errors.push(e.message);
    });
    // the frontend reads its tokens from here; a long-lived token never needs refreshing, so the stored one is given a far expiry
    await page.addInitScript(
      ([url, token]) => {
        localStorage.setItem(
          'hassTokens',
          JSON.stringify({
            hassUrl: url,
            clientId: `${url}/`,
            access_token: token,
            refresh_token: '',
            token_type: 'Bearer',
            expires_in: 1800,
            expires: Date.now() + 365 * 24 * 3600e3,
          }),
        );
      },
      [ha.url, ha.token] as const,
    );
    await page.goto(`${ha.url}/home-panel`);
    // the panel's element, under Home Assistant's own shadow roots (Playwright's CSS reaches through open ones)
    const panel = page.locator('home-panel');
    await expect(panel.locator('#pane-home')).toBeVisible({timeout: 60_000});
    await use(panel);
    expect(errors, 'no error was thrown in the panel').toEqual([]);
  },
});

/** What Home Assistant's REST API says of an entity now. */
async function stateOf(page: Page, entityId: string): Promise<string> {
  const response = await page.request.get(`${ha.url}/api/states/${entityId}`, {
    headers: {authorization: `Bearer ${ha.token}`},
  });
  expect(response.ok(), `GET /api/states/${entityId}`).toBe(true);
  return ((await response.json()) as {state: string}).state;
}

test('Home draws its weather card and at least one tile', async ({panel}) => {
  await expect(panel.locator('#pane-home #hwx')).toBeVisible();
  await expect(panel.locator('#pane-home #hwx')).toContainText('4');
  await expect(panel.locator('#hhome hp-glance-tile').first()).toBeVisible();
});

test("tapping a room's bulb on the Lights tab switches its light in Home Assistant", async ({page, panel}) => {
  // a fresh house starts it off; a second local run against the same Home Assistant finds it on, and switches it back
  const before = await stateOf(page, LIGHT);
  expect(['on', 'off'], 'Home Assistant knows the light').toContain(before);
  await panel.locator('[data-tab="lights"]').first().click();
  await expect(panel.locator('#pane-lights')).toBeVisible();
  const tile = panel.locator('#pane-lights .lcell:visible').filter({hasText: ROOM}).first();
  await tile.locator('button.lbulb').click();
  await expect
    .poll(() => stateOf(page, LIGHT), {message: 'Home Assistant reports the light switched'})
    .toBe(before === 'on' ? 'off' : 'on');
});

test("a write of the frontend's system data reads back the same", async ({page, panel}) => {
  await expect(panel).toBeAttached();
  const value = {written: new Date().toISOString(), by: 'the nightly run'};
  // the frontend's own connection, the one the panel's API client is handed in `hass`
  const read = await page.evaluate(
    async ([key, value]) => {
      const hass = (
        document.querySelector('home-assistant') as unknown as {
          hass: {callWS: <T>(message: object) => Promise<T>};
        }
      ).hass;
      await hass.callWS({type: 'frontend/set_system_data', key, value});
      return hass.callWS<{value: unknown}>({type: 'frontend/get_system_data', key});
    },
    [NIGHTLY_KEY, value] as const,
  );
  expect(read.value).toEqual(value);
});

test("Settings says the panel's version, the one that was built", async ({panel}) => {
  await panel.locator('#gear').click();
  await expect(panel.locator('#setpop')).toBeVisible();
  await expect(panel.locator('hp-settings-popup .ccv')).toHaveText(
    new RegExp(`^Home panel v${pkg.version.replaceAll('.', '\\.')}\\b`),
  );
});
