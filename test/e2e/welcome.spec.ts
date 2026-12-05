// The welcome sheet (spec 42, Install 14): the first admin of a fresh install is told what the panel found and what it has no source for, once; a missing line's button opens House settings on its field; it
// never opens over another sheet, edit mode or the idle screen, never for someone who is not an admin, and never for a house with options. The made-up bare house with no config is the fresh install;
// what the panel saved is read from the harness's log of `frontend/set_system_data`, never from the element. `welcome: true` is the harness's way to say that this house has not been welcomed.
import {test, expect, type House} from './fixtures';
import {AFTERNOON, FULL_CFG} from './houses';
import {pressSleepNow} from './idle';

const welcome = (house: House) => house.root().locator('hp-welcome-sheet');
const sheet = (house: House) => welcome(house).locator('hp-sheet .sheet');
const houseSettings = (house: House) => house.root().locator('hp-house-settings hp-sheet .sheet');

/** what the panel wrote under the house's system data key `home_panel`, in order */
const writes = (house: House) =>
  house.ws
    .filter(m => m.type === 'frontend/set_system_data' && m.key === 'home_panel')
    .map(m => m.value as {welcomed?: string});

/** the chain of elements the focus is in, from the document down through each shadow root, each with its `data-path` */
const focusChain = (house: House) =>
  house.page.evaluate(() => {
    const chain: string[] = [];
    for (let at: Element | null = document.activeElement; at; at = at.shadowRoot?.activeElement ?? null) {
      const el = at as HTMLElement;
      chain.push(el.localName + (el.dataset.path ? `[${el.dataset.path}]` : ''));
    }
    return chain;
  });

/** the house is asked again, as Home Assistant would answer it after a reload: what the panel saved is kept */
const reloadKeeping = async (house: House) => {
  const saved = writes(house).at(-1);
  await house.page.addInitScript(value => {
    window.SYSDATA = {home_panel: value};
  }, saved);
  await house.page.reload();
  await house.root().locator('#rail').first().waitFor({state: 'attached'});
};

test.describe('a fresh install, to its first admin', () => {
  test.use({houseOpts: {house: 'bare', cfg: null, welcome: true}});

  test('says what it found and what it lacks, writes `welcomed` when Done is pressed, and does not come back after a reload', async ({
    house,
  }) => {
    await expect(sheet(house)).toBeVisible();
    await expect(welcome(house).getByRole('dialog', {name: 'Welcome to Home panel'})).toBeVisible();
    const found = welcome(house).locator('#welcome-found-list');
    await expect(found.locator('li')).toHaveText(['1 light in 1 room', 'The weather']);
    const missing = welcome(house).locator('#welcome-missing-list');
    await expect(missing.locator('li[data-key="energy"]')).toContainText('Energy: needs the grid power sensor');
    await expect(missing.locator('li[data-key="car"]')).toContainText('Car: needs the FordPass integration');
    // a field to fill has a button; an integration to install has none
    await expect(missing.locator('li[data-key="energy"] button')).toHaveText('Set up');
    await expect(missing.locator('li[data-key="car"] button')).toHaveCount(0);
    expect(writes(house)).toEqual([]);

    await welcome(house).getByRole('button', {name: 'Done'}).click();
    await expect(sheet(house)).toBeHidden();
    await expect.poll(() => writes(house).length).toBe(1);
    expect(writes(house)[0].welcomed).toMatch(/^\d+\.\d+\.\d+/);

    await reloadKeeping(house);
    await expect(house.root().locator('#rail').first()).toBeAttached();
    await house.page.waitForTimeout(800);
    await expect(sheet(house)).toBeHidden();
  });

  test('a missing line’s button opens House settings on its field, and the house is welcomed', async ({house}) => {
    await expect(sheet(house)).toBeVisible();
    await welcome(house).locator('li[data-key="energy"] button').click();
    await expect(houseSettings(house)).toBeVisible();
    await expect(sheet(house)).toBeHidden();
    await expect.poll(() => focusChain(house)).toContain('hp-field[entities.grid_power]');
    await expect.poll(() => writes(house).length).toBe(1);
    expect(writes(house)[0].welcomed).toBeTruthy();
  });

  test('Open House settings opens it on its first section', async ({house}) => {
    await expect(sheet(house)).toBeVisible();
    await welcome(house).getByRole('button', {name: 'Open House settings'}).click();
    await expect(houseSettings(house)).toBeVisible();
    await expect.poll(() => writes(house).length).toBe(1);
  });

  test('Escape closes it and the house is welcomed', async ({house}) => {
    await expect(sheet(house)).toBeVisible();
    await house.page.keyboard.press('Escape');
    await expect(sheet(house)).toBeHidden();
    await expect.poll(() => writes(house).length).toBe(1);
  });
});

test.describe('a fresh install, in French', () => {
  test.use({houseOpts: {house: 'bare', cfg: null, welcome: true, lang: 'fr'}});

  test('says it in French', async ({house}) => {
    await expect(welcome(house).getByRole('dialog', {name: 'Bienvenue dans Home panel'})).toBeVisible();
    await expect(welcome(house).locator('#welcome-found-list li').first()).toHaveText(/1 lumière dans 1 pièce/);
    await expect(welcome(house).getByRole('button', {name: 'Terminé'})).toBeVisible();
  });
});

test.describe('the full house with no config', () => {
  test.use({houseOpts: {cfg: null, welcome: true}});

  test('lists what it found with its counts', async ({house}) => {
    await expect(sheet(house)).toBeVisible();
    await expect(welcome(house).locator('#welcome-found-list li').first()).toHaveText(/5 lights in 3 rooms/);
    await expect(welcome(house).locator('#welcome-found-list li[data-key="car"]')).toHaveText(/A car/);
  });
});

test.describe('who never sees it', () => {
  test.describe('someone who is not an admin', () => {
    test.use({houseOpts: {house: 'bare', cfg: null, welcome: true, admin: false}});

    test('is not shown it', async ({house}) => {
      await house.page.waitForTimeout(800);
      await expect(sheet(house)).toBeHidden();
      expect(writes(house)).toEqual([]);
    });
  });

  test.describe('a house with a YAML block', () => {
    test.use({houseOpts: {cfg: FULL_CFG, welcome: true}});

    test('is not shown it', async ({house}) => {
      await house.page.waitForTimeout(800);
      await expect(sheet(house)).toBeHidden();
    });
  });

  test.describe('a house with saved options', () => {
    test.use({
      houseOpts: {
        cfg: null,
        welcome: true,
        sysdata: {home_panel_config: {version: 1, config: FULL_CFG}},
      },
    });

    test('is not shown it', async ({house}) => {
      await house.page.waitForTimeout(800);
      await expect(sheet(house)).toBeHidden();
    });
  });

  test.describe('a house already welcomed', () => {
    test.use({houseOpts: {house: 'bare', cfg: null, welcome: true, sysdata: {home_panel: {welcomed: '3.3.0'}}}});

    test('is not shown it again', async ({house}) => {
      await house.page.waitForTimeout(800);
      await expect(sheet(house)).toBeHidden();
    });
  });
});

test.describe('it waits for a quiet moment', () => {
  // the house's data answers after the screen has been put to use: the first draw waits at most a second and a half for the saved options, then the person has until the data comes
  test.use({houseOpts: {house: 'bare', cfg: null, welcome: true, sysdataDelay: 3200}});

  test('not over a sheet: House settings opened first, and the welcome after it closes', async ({house}) => {
    await house.root().locator('#gear').click();
    await house.root().locator('#setpop [data-house-settings]').click();
    await expect(houseSettings(house)).toBeVisible();
    await house.page.waitForTimeout(3600);
    await expect(sheet(house)).toBeHidden();
    await house.page.keyboard.press('Escape');
    await expect(houseSettings(house)).toBeHidden();
    await expect(sheet(house)).toBeVisible();
  });

  test('not over edit mode: it shows once the page is no longer arranged', async ({house}) => {
    await house.root().locator('#gear').click();
    await house.root().locator('[data-edit]').click();
    await expect(house.root().getByRole('toolbar', {name: 'Edit this page'})).toBeVisible();
    await house.page.waitForTimeout(3600);
    await expect(sheet(house)).toBeHidden();
    await house.root().getByRole('toolbar', {name: 'Edit this page'}).getByRole('button', {name: 'Done'}).click();
    await expect(sheet(house)).toBeVisible();
  });

  // the morning's first touch opens the Morning brief, a sheet, so the wake is in the afternoon
  test.describe('and the idle screen', () => {
    test.use({houseOpts: {house: 'bare', cfg: null, welcome: true, sysdataDelay: 3200, time: AFTERNOON}});

    test('not over the idle screen: it shows once the screen is awake', async ({house}) => {
      await pressSleepNow(house);
      await expect(house.root().locator('#idle')).toBeVisible();
      await house.page.waitForTimeout(3600);
      await expect(sheet(house)).toBeHidden();
      // a corner: the centre could land on a stack card
      await house
        .root()
        .locator('#idle')
        .click({position: {x: 10, y: 10}});
      await expect(house.root().locator('#idle')).toBeHidden();
      await expect(sheet(house)).toBeVisible();
    });
  });
});
