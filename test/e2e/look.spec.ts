// The look follows the person (spec 41, D4 and D5, ADR 0050): a choice made on one screen is in the person's user data, and another screen of theirs opens
// with it; "Only on this screen" keeps a screen's own; the first load of a browser migrates its look; the first frame is painted from the browser's copy; the
// house's look is what a person who has chosen nothing sees. Another device is the same page with its browser storage cleared: the person's user data is
// Home Assistant's, which the harness keeps through a reload (harness.html), so it outlives the browser's.
import {test, expect, type House} from './fixtures';
import {FULL_CFG} from './houses';
import {openSettings, popup, setTextSize, setTheme} from './settings-controls';

test.use({houseOpts: {cfg: FULL_CFG}});

// a popup left open would reach over the next test's first tap: it is closed as a person closes it
test.afterEach(async ({house}) => {
  if (await house.root().locator('#setpop').isVisible()) await house.page.keyboard.press('Escape');
});

const app = (house: House) => house.root().locator('.app');
const userWrites = (house: House) => house.ws.filter(m => m.type === 'frontend/set_user_data');
const lastLook = (house: House) =>
  (userWrites(house).at(-1)?.value as {look?: Record<string, unknown>} | undefined)?.look;
const scopeSwitch = (house: House) => popup(house).getByRole('switch', {name: 'Only on this screen'});

/** another device of the same person: this browser's storage is gone (and so is its scope), Home Assistant's user data stays; the fixture stores its theme again */
async function anotherDevice(house: House, storage: Record<string, string> = {}) {
  await house.page.evaluate(own => {
    localStorage.clear();
    for (const [key, value] of Object.entries(own)) localStorage.setItem(key, value);
  }, storage);
  await house.page.reload();
  await house.root().locator('#rail').first().waitFor({state: 'attached'});
}

test.describe('a choice follows the person', () => {
  test('to their other device, and a screen that keeps its own look keeps it', async ({house}) => {
    // the first load gave the person this browser's look (the fixture's Light)
    await expect.poll(() => lastLook(house)).toEqual({theme: 'light'});
    await openSettings(house);
    await setTheme(house, 'dark');
    await setTextSize(house, 'large');
    await expect.poll(() => lastLook(house)).toEqual({theme: 'dark', text: 'large'});
    await expect(app(house)).toHaveAttribute('data-theme', 'dark');

    // their tablet: nothing of its own, the person's look
    await anotherDevice(house);
    await expect(app(house)).toHaveAttribute('data-theme', 'dark');
    await openSettings(house);
    await expect(scopeSwitch(house)).toHaveAttribute('aria-checked', 'false');
    await expect(popup(house)).toContainText('Your look follows you to every device');

    // the hall's wall tablet keeps its own: Light, whatever the person chose
    await anotherDevice(house, {'home-panel-scope': 'device', 'home-panel-theme': 'light'});
    await expect(app(house)).toHaveAttribute('data-theme', 'light');
    await openSettings(house);
    await expect(scopeSwitch(house)).toHaveAttribute('aria-checked', 'true');
    await expect(popup(house)).toContainText('This screen keeps its own look');
  });

  test("Only on this screen: turned on, nothing changes on screen and a choice stays here; turned off, the person's is back", async ({
    house,
  }) => {
    await openSettings(house);
    await setTheme(house, 'dark');
    await expect.poll(() => lastLook(house)?.theme).toBe('dark');
    await scopeSwitch(house).dispatchEvent('click');
    await expect(scopeSwitch(house)).toHaveAttribute('aria-checked', 'true');
    await expect(app(house)).toHaveAttribute('data-theme', 'dark');
    const writes = userWrites(house).length;
    await setTheme(house, 'light');
    await expect(app(house)).toHaveAttribute('data-theme', 'light');
    expect(userWrites(house)).toHaveLength(writes);
    await scopeSwitch(house).dispatchEvent('click');
    await expect(scopeSwitch(house)).toHaveAttribute('aria-checked', 'false');
    await expect(app(house)).toHaveAttribute('data-theme', 'dark');
  });
});

test.describe('the migration, once per browser', () => {
  test.use({
    houseOpts: {cfg: FULL_CFG, theme: 'dark', userdata: {home_panel: {look: {theme: 'light', text: 'large'}}}},
  });

  test("a person who has a look keeps it: this browser's own is dropped in its favour", async ({house}) => {
    await expect(app(house)).toHaveAttribute('data-theme', 'light');
    // nothing is written to the look: the only write is the first visit's record of the version (What's new, spec 42), which keeps the look as it was
    for (const write of userWrites(house))
      expect(write.value).toEqual({look: {theme: 'light', text: 'large'}, seen_version: expect.any(String)});
    expect(await house.page.evaluate(() => localStorage.getItem('home-panel-scope'))).toBe('person');
    expect(await house.page.evaluate(() => localStorage.getItem('home-panel-text'))).toBe('large');
  });
});

test.describe('the migration of a browser whose person has no look', () => {
  test.use({houseOpts: {cfg: FULL_CFG, theme: 'dark'}});

  test("gives the person this browser's look, so every device keeps the look it had", async ({house}) => {
    await expect.poll(() => lastLook(house)).toEqual({theme: 'dark'});
    await expect(app(house)).toHaveAttribute('data-theme', 'dark');
    await anotherDevice(house);
    await expect(app(house)).toHaveAttribute('data-theme', 'dark');
  });
});

// a MutationObserver on the panel's root, hooked before the page loads, records each value `data-theme` takes (as appearance.spec.ts does)
const RECORD_THEMES = () => {
  const themes: string[] = [];
  (window as unknown as {themes: string[]}).themes = themes;
  const attach = Object.getOwnPropertyDescriptor(Element.prototype, 'attachShadow')!.value as Element['attachShadow'];
  Element.prototype.attachShadow = function (this: Element, init: ShadowRootInit) {
    const root = attach.call(this, init);
    if (this.localName === 'home-panel')
      new MutationObserver(() => {
        const theme = root.getElementById('app')?.dataset.theme;
        if (theme && themes.at(-1) !== theme) themes.push(theme);
      }).observe(root, {subtree: true, childList: true, attributes: true, attributeFilter: ['data-theme']});
    return root;
  };
};

test.describe('the first frame', () => {
  test.use({
    houseOpts: {
      cfg: FULL_CFG,
      theme: 'dark',
      colorScheme: 'light',
      scope: 'person',
      userdata: {home_panel: {look: {theme: 'dark'}}},
    },
  });

  test("is painted from the browser's copy: dark from the first paint, with no light frame before the person's look arrives", async ({
    house,
  }) => {
    await house.page.addInitScript(RECORD_THEMES);
    await house.page.reload();
    await expect(app(house)).toHaveAttribute('data-theme', 'dark');
    expect(await house.page.evaluate(() => (window as unknown as {themes: string[]}).themes)).toEqual(['dark']);
  });
});

test.describe("the house's look", () => {
  test('an admin saves it, after asking; a person who has chosen nothing sees it, a person with their own keeps theirs until they return to it', async ({
    house,
  }) => {
    await openSettings(house);
    await setTheme(house, 'dark');
    await popup(house).locator('[data-look="save-house"]').dispatchEvent('click');
    const dialog = popup(house).locator('hp-dialog');
    await expect(dialog.getByRole('heading', {name: "Make this the house's look?"})).toBeVisible();
    await dialog.getByRole('button', {name: "Use as the house's"}).click();
    await expect
      .poll(() => (house.ws.filter(m => m.type === 'frontend/set_system_data').at(-1)?.value as {look?: object})?.look)
      .toMatchObject({theme: 'dark'});

    // someone who has chosen nothing (an empty user data, on a new device): the house's look
    await house.page.evaluate(() => {
      sessionStorage.setItem('hp-userdata', JSON.stringify({home_panel: {}}));
      const sysdata = (window as unknown as {SYSDATA: object}).SYSDATA;
      sessionStorage.setItem('hp-sysdata', JSON.stringify(sysdata));
    });
    await house.page.addInitScript(() => {
      const kept = sessionStorage.getItem('hp-sysdata');
      if (kept) (window as unknown as {SYSDATA: object}).SYSDATA = JSON.parse(kept) as object;
    });
    await anotherDevice(house, {'home-panel-scope': 'person'});
    await expect(app(house)).toHaveAttribute('data-theme', 'dark');
    await openSettings(house);
    await expect(popup(house).locator('[data-look="use-house"]')).toBeDisabled();

    // a person with their own look keeps it, until they return to the house's
    await setTheme(house, 'light');
    await expect(app(house)).toHaveAttribute('data-theme', 'light');
    await expect(popup(house).locator('[data-look="use-house"]')).toBeEnabled();
    await popup(house).locator('[data-look="use-house"]').dispatchEvent('click');
    await expect(app(house)).toHaveAttribute('data-theme', 'dark');
    await expect.poll(() => lastLook(house)).toEqual({});
  });

  test.describe('for someone who is not an admin', () => {
    test.use({houseOpts: {cfg: FULL_CFG, admin: false}});

    test("there is no way to save the house's look", async ({house}) => {
      await openSettings(house);
      await expect(popup(house).locator('[data-look="use-house"]')).toBeVisible();
      await expect(popup(house).locator('[data-look="save-house"]')).toHaveCount(0);
    });
  });
});
