// The panel in a real Home Assistant (ADR 0056, spec 42's nightly job): signed in with the seeded token, it opens at /home-panel, draws
// Home, welcomes a fresh house, switches a light that Home Assistant then reports switched, round-trips the frontend's system data and says the
// version that was built. It asserts little on purpose: everything else is tested through the fake `hass` of test/e2e/ and the pure functions
// (ADR 0005). It records no baseline. The house is test/real-ha/house/configuration.yaml, made up; scripts/real-ha.mjs seeds it and writes .real-ha/state.json.
// The first-run sheets (spec 42: Welcome, What's new, Tour) cover the page, so every test but the welcome's opens a house already welcomed, toured
// and on this version, as the e2e harness answers (test/e2e/harness.html); the welcome's test opens it as the first admin of a fresh install does.
// Must not: name a real person, address or device, or write anything to Home Assistant but the light, the one system-data key below, and the
// first-run marks of the panel's own keys (`welcomed` in the house's system data; `tour` and `seen_version` in the owner's user data).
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
// the panel's own key, in the house's system data and in the person's user data (src/core/system-data.ts)
const PANEL_KEY = 'home_panel';

// read once, when the file loads: without a seeded Home Assistant there is nothing to run against
const ha = seeded();

const test = base.extend<{panel: Locator; welcomed: boolean}>({
  // false: the house opens as a fresh install's first admin finds it, with no `welcomed`, and the welcome sheet is the test's to meet
  welcomed: [true, {option: true}],
  panel: async ({page, welcomed}, use) => {
    await firstRun(welcomed);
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

type Call = <T>(command: object) => Promise<T>;

/** Commands on an authenticated WebSocket of their own, as the seeded owner (the token's user, the one the page signs in as). */
async function withSocket<T>(work: (call: Call) => Promise<T>): Promise<T> {
  const ws = new WebSocket(`${ha.url.replace(/^http/, 'ws')}/api/websocket`);
  const pending = new Map<number, {resolve: (value: unknown) => void; reject: (error: Error) => void}>();
  let id = 0;
  await new Promise<void>((resolve, reject) => {
    ws.addEventListener('error', () => reject(new Error('the WebSocket did not open')));
    ws.addEventListener('message', event => {
      const message = JSON.parse(String(event.data)) as {
        type: string;
        id?: number;
        success?: boolean;
        result?: unknown;
        error?: unknown;
        message?: string;
      };
      if (message.type === 'auth_required') ws.send(JSON.stringify({type: 'auth', access_token: ha.token}));
      else if (message.type === 'auth_ok') resolve();
      else if (message.type === 'auth_invalid')
        reject(new Error(`the WebSocket refused the token: ${message.message}`));
      else if (message.type === 'result' && message.id !== undefined) {
        const call = pending.get(message.id);
        pending.delete(message.id);
        if (message.success) call?.resolve(message.result);
        else call?.reject(new Error(JSON.stringify(message.error)));
      }
    });
  });
  const call: Call = command =>
    new Promise((resolve, reject) => {
      id += 1;
      pending.set(id, {resolve: resolve as (value: unknown) => void, reject});
      ws.send(JSON.stringify({id, ...command}));
    });
  try {
    return await work(call);
  } finally {
    ws.close();
  }
}

/** The panel's value in the house's system data, or in the owner's user data, as Home Assistant holds it now. */
const readKey = (call: Call, kind: 'system' | 'user') =>
  call<{value: Record<string, unknown> | null}>({type: `frontend/get_${kind}_data`, key: PANEL_KEY}).then(
    data => data.value ?? {},
  );

/**
 * Before the page opens, the first-run marks (spec 42, Install 14 to 16), each merged into what Home Assistant holds: a house `welcomed` sees no
 * welcome, and its owner has been through the tour and has seen this version's news, so no first-run sheet covers what a test taps. Not welcomed,
 * the house has its `welcomed` taken out, and the first visit is a fresh install's: the welcome is due, and the one sheet of that visit.
 */
async function firstRun(welcomed: boolean): Promise<void> {
  await withSocket(async call => {
    const house = await readKey(call, 'system');
    if (welcomed) house.welcomed = pkg.version;
    else delete house.welcomed;
    await call({type: 'frontend/set_system_data', key: PANEL_KEY, value: house});
    if (!welcomed) return;
    const person = await readKey(call, 'user');
    await call({
      type: 'frontend/set_user_data',
      key: PANEL_KEY,
      value: {...person, tour: 'done', seen_version: pkg.version},
    });
  });
}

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

test.describe('a fresh house', () => {
  test.use({welcomed: false});

  test('welcomes its first admin, and Done marks the house welcomed in Home Assistant', async ({panel}) => {
    const welcome = panel.locator('hp-welcome-sheet');
    const sheet = welcome.getByRole('dialog');
    // it opens at the first quiet moment after the panel has read its data; the owner of a house with no options always meets it
    await expect(sheet).toBeVisible({timeout: 30_000});
    await welcome.getByRole('button', {name: 'Done'}).click();
    await expect(sheet).toBeHidden();
    await expect
      .poll(() => withSocket(call => readKey(call, 'system')).then(house => house.welcomed), {
        message: 'the panel wrote `welcomed` to the house',
      })
      .toBe(pkg.version);
  });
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
  await expect(panel.locator('hp-settings-popup .ccfoot .ccv')).toHaveText(
    new RegExp(`^Home panel v${pkg.version.replaceAll('.', '\\.')}\\b`),
  );
});
