// Custom pages (spec 40, ticket C14): an admin adds a page from the dock in edit mode (a name, an icon), fills it from the library, renames it and deletes it; the page is a section of the dock on every screen of the house.
// Driven as a person drives it (the + button, the editor, the page's menu, the library); what is read back is the page, the dock, the live region and the system data the harness logs. A second screen is a new browser
// context that starts from what the first saved. Every spec here runs with Reduce Motion.
import AxeBuilder from '@axe-core/playwright';
import type {Browser, Page} from '@playwright/test';
import {test, expect, type House} from './fixtures';
import {AFTERNOON, FULL_CFG} from './houses';

test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON}});

const phone = () => test.info().project.name.startsWith('phone');
/** the layout class of the project's screen: what the panel saves under */
const cls = () => (phone() ? 'phone' : 'tablet');

const bar = (house: House) => house.root().getByRole('toolbar', {name: 'Edit this page'});
const editor = (house: House) => house.root().locator('hp-page-editor').getByRole('dialog');
/** the fields are slotted into the dialog, so they are the editor's children and not the dialog's */
const fields = (house: House) => house.root().locator('hp-page-editor');
const library = (house: House) =>
  house.root().locator('hp-library-sheet').getByRole('dialog', {name: 'Add to this page'});
const live = (house: House) => house.root().locator('.app > .sr[role="status"]');
const pane = (house: House) => house.root().locator('#pane-page');
const heading = (house: House) => pane(house).locator('hp-custom-page h2');
/** the page's heading, with the page on screen: on a phone the page's menu is reached from More, which is a page that hides it, so a tile of More's brings it back */
const headingShown = async (house: House) => {
  if (phone() && !(await pane(house).isVisible())) {
    const tile = house.root().locator(`#morelist hp-stat-tile[key="page:${KITCHEN.id}"] button`);
    if (!(await tile.isVisible())) await house.root().locator('#moretab').click();
    await tile.click();
  }
  return heading(house);
};
/** where a page that was deleted leaves the person: Home, and on a phone that deleted it from More's cell, More itself */
const afterDelete = (house: House) => house.root().locator(phone() ? '#pane-more' : '#pane-home');
/** a dock button by its key (`page:<id>`: the id of the element has a colon, so it is found by the attribute) */
const button = (house: House, key: string) => house.root().locator(`.rtab[data-tab="${key}"]`);

type SavedPage = {id: string; name: string; icon: string};
type Saved = {
  pages?: SavedPage[];
  dock?: {order: string[]; hidden: string[]};
  layouts?: Record<string, Record<string, {items: {key: string; size: string}[]; hidden: string[]}>>;
};
/** what the house has saved, from the last write the panel sent */
const saved = (house: House): Saved | undefined =>
  (house.ws.filter(m => m.type === 'frontend/set_system_data').at(-1) as {value: Saved} | undefined)?.value;
const writes = (house: House) => house.ws.filter(m => m.type === 'frontend/set_system_data').length;

/** the way in that needs no hold: the Settings popup's "Edit this page" */
const edit = async (house: House) => {
  await house.root().locator('#gear').click();
  await house.root().locator('[data-edit]').click();
  await expect(bar(house)).toBeVisible();
};

/** the editor opened by the + button, a name typed in the field */
const openEditor = async (house: House, name?: string) => {
  await house.root().locator('#addtab').click();
  await expect(editor(house)).toBeVisible();
  if (name !== undefined) await fields(house).getByLabel('Name').fill(name);
};
const save = (house: House) => editor(house).getByRole('button', {name: 'Save'});

/** a page added from the dock: edit mode on, the editor filled and saved; the library is open on the new page after it */
const addPage = async (house: House, name: string, icon?: string): Promise<string> => {
  await edit(house);
  await openEditor(house, name);
  if (icon) await fields(house).getByRole('radio', {name: icon}).check({force: true});
  await save(house).click();
  await expect(library(house)).toBeVisible();
  await expect.poll(() => saved(house)?.pages?.length).toBe(1);
  return saved(house)!.pages![0].id;
};

/** one item of the open library added to the page */
const addItem = async (house: House, key: string) => {
  await house.root().locator(`hp-library-sheet .arow[data-key="${key}"]`).click();
  await expect
    .poll(() =>
      (saved(house)?.layouts ?? {})[Object.keys(saved(house)?.layouts ?? {}).at(-1) ?? '']?.[cls()]?.items.map(
        i => i.key,
      ),
    )
    .toContain(key);
};

/** the page's menu, from the button that has it (the tablet's dock) or the More page's cell (the phone's) */
const openPageMenu = async (house: House, id: string) => {
  if (await button(house, `page:${id}`).isVisible()) await button(house, `page:${id}`).locator('.dockmenu').click();
  else {
    const cell = house.root().locator(`hp-more-page .morecell[data-key="page:${id}"] .moremenu`);
    // More stays on screen behind the editor of a rename
    if (!(await cell.isVisible())) await house.root().locator('#moretab').click();
    await cell.click();
  }
  await expect(house.root().locator('hp-page-menu').getByRole('menu')).toBeVisible();
};
const choose = (house: House, name: 'Rename' | 'Delete') =>
  house.root().locator('hp-page-menu').getByRole('menuitem', {name}).click();

/** a second screen of the house: a new browser context that starts from the system data the first saved, signed in as an admin or not, showing the page that was saved as the `tab` setting */
const secondScreen = async (browser: Browser, house: House, value: Saved, tab: string, admin = true): Promise<Page> => {
  const context = await browser.newContext({
    viewport: house.page.viewportSize()!,
    baseURL: new URL(house.page.url()).origin,
    reducedMotion: 'reduce',
    timezoneId: 'America/Toronto',
    locale: 'en-CA',
  });
  const page = await context.newPage();
  await page.addInitScript(
    ([cfg, sysdata, tab]) => {
      window.PANEL_CFG = cfg;
      window.SYSDATA = sysdata;
      localStorage.setItem('home-panel-theme', 'light');
      localStorage.setItem('home-panel-tab', tab);
    },
    [FULL_CFG, {home_panel: value}, tab] as const,
  );
  await page.clock.install({time: new Date(AFTERNOON)});
  await page.goto(`/?house=full&lang=en&admin=${admin ? 1 : 0}`);
  await page.locator('home-panel #rail').first().waitFor({state: 'attached'});
  return page;
};

const KITCHEN = {id: 'ab12cd34', name: 'Kitchen wall', icon: 'desk'};
const withPages = (...pages: SavedPage[]) => ({
  houseOpts: {cfg: FULL_CFG, time: AFTERNOON, sysdata: {home_panel: {pages}}},
});

test.describe('the + button', () => {
  test('ends the dock in edit mode, and is not there otherwise', async ({house}) => {
    await expect(house.root().locator('#addtab')).toHaveCount(0);
    await edit(house);
    const add = house.root().locator('#addtab');
    await expect(add).toBeVisible();
    await expect(add).toHaveAccessibleName('Add a page');
    // the last button of the dock but More's (a phone's) and Rooms' (the tablet's, once the house has rooms)
    const keys = await house
      .root()
      .locator('#rail .rtab:visible')
      .evaluateAll(els => els.map(el => el.id || el.getAttribute('data-tab')));
    expect(keys.indexOf('addtab')).toBeGreaterThan(keys.indexOf('home'));
    expect(keys.slice(keys.indexOf('addtab') + 1).filter(k => k !== 'roomstab' && k !== 'moretab')).toEqual([]);
    await house.root().getByRole('button', {name: 'Done'}).click();
    await expect(house.root().locator('#addtab')).toHaveCount(0);
  });

  test.describe('with eight pages', () => {
    test.use(
      withPages(...Array.from({length: 8}, (_, i) => ({id: `p000000${i}`, name: `Page ${i + 1}`, icon: 'sofa'}))),
    );

    test('is hidden', async ({house}) => {
      await edit(house);
      await expect(house.root().locator('#addtab')).toHaveCount(0);
    });
  });

  test('opens the editor: a name field and a grid of icons, Save off until the name is one', async ({house}) => {
    await edit(house);
    await openEditor(house);
    await expect(editor(house).getByRole('heading', {name: 'New page'})).toBeVisible();
    await expect(fields(house).getByLabel('Name')).toBeFocused();
    const icons = fields(house).getByRole('radiogroup', {name: 'Icon'});
    await expect(icons.getByRole('radio')).toHaveCount(24);
    await expect(icons.getByRole('radio', {name: 'Sofa'})).toBeChecked();
    await expect(save(house)).toBeDisabled();
    for (const bad of ['', '    ', 'x'.repeat(25), `  ${'y'.repeat(25)}  `]) {
      await fields(house).getByLabel('Name').fill(bad);
      await expect(save(house)).toBeDisabled();
    }
    for (const good of ['x', ` ${'z'.repeat(24)} `]) {
      await fields(house).getByLabel('Name').fill(good);
      await expect(save(house)).toBeEnabled();
    }
  });

  test('Cancel and Escape drop the draft and save nothing; the backdrop does not cancel it', async ({house}) => {
    await edit(house);
    await openEditor(house, 'Dropped');
    await editor(house).getByRole('button', {name: 'Cancel'}).click();
    await expect(editor(house)).toBeHidden();
    await expect(bar(house)).toBeVisible();
    await openEditor(house);
    await expect(fields(house).getByLabel('Name')).toHaveValue('');
    await fields(house).getByLabel('Name').fill('Dropped too');
    await house.page.mouse.click(2, 2);
    await expect(editor(house)).toBeVisible();
    await house.page.keyboard.press('Escape');
    await expect(editor(house)).toBeHidden();
    await expect(bar(house)).toBeVisible();
    expect(writes(house)).toBe(0);
  });

  test('has no accessibility violation open', async ({house}) => {
    await edit(house);
    await openEditor(house, 'Den');
    // the kit's dialog titles are `h4` for every dialog of the panel, whatever is above them: not this editor's to change
    const {violations} = await new AxeBuilder({page: house.page})
      .include([['home-panel', 'hp-page-editor']])
      .disableRules(['heading-order'])
      .analyze();
    expect(violations).toEqual([]);
  });
});

test.describe('adding a page', () => {
  test('Save appends {id, name, icon}, shows the page, and stays in edit mode with the library open', async ({
    house,
  }) => {
    await edit(house);
    await openEditor(house, '  Kitchen wall ');
    await fields(house).getByRole('radio', {name: 'Desk'}).check({force: true});
    await save(house).click();
    await expect(library(house)).toBeVisible();
    await expect(editor(house)).toBeHidden();
    await expect.poll(() => saved(house)?.pages).toHaveLength(1);
    const [page] = saved(house)!.pages!;
    expect(page).toEqual({id: expect.stringMatching(/^[0-9a-f]{8}$/), name: 'Kitchen wall', icon: 'desk'});
    // the page is on screen, under its name, and it is the `tab` setting; edit mode went on
    await expect(pane(house)).toBeVisible();
    await expect(heading(house)).toHaveText('Kitchen wall');
    expect(await house.page.evaluate(() => localStorage.getItem('home-panel-tab'))).toBe(`page:${page.id}`);
    await house.root().locator('hp-library-sheet').getByRole('button', {name: 'Close'}).click();
    await expect(bar(house)).toBeVisible();
    await expect(pane(house).locator('hp-custom-page')).toHaveAttribute('editing', '');
    if (!phone()) {
      await expect(button(house, `page:${page.id}`)).toHaveAttribute('aria-selected', 'true');
      await expect(button(house, `page:${page.id}`)).toHaveAccessibleName('Kitchen wall');
      await expect(button(house, `page:${page.id}`)).toHaveAttribute('title', 'Kitchen wall');
    }
    // the dock has not been arranged by it: the page is after the sections, where an unsaved dock puts it
    expect(saved(house)!.dock).toBeUndefined();
  });

  test('two ids made one after the other are not the same, and not made of the name', async ({house}) => {
    await edit(house);
    await openEditor(house, 'Same name');
    await save(house).click();
    await expect(library(house)).toBeVisible();
    await house.root().locator('hp-library-sheet').getByRole('button', {name: 'Close'}).click();
    await openEditor(house, 'Same name');
    await save(house).click();
    await expect.poll(() => saved(house)?.pages).toHaveLength(2);
    const [a, b] = saved(house)!.pages!;
    expect(a.id).not.toBe(b.id);
    expect(a.id).not.toContain('same');
    expect(a.name).toBe(b.name);
  });

  test('the page takes two items from the library, and a second screen shows them', async ({house, browser}) => {
    const id = await addPage(house, 'Kitchen wall');
    await addItem(house, 'card:weather');
    await addItem(house, 'scene:scene.dinner');
    const value = saved(house)!;
    expect(value.layouts![`page:${id}`][cls()].items.map(i => i.key)).toEqual(['card:weather', 'scene:scene.dinner']);
    // the first screen shows both, in order
    await house.root().locator('hp-library-sheet').getByRole('button', {name: 'Close'}).click();
    await expect(pane(house).locator('#hpage > [data-key]')).toHaveCount(2);
    // a second screen, a new context that has the saved value, shows the page and its two items
    const other = await secondScreen(browser, house, value, `page:${id}`);
    try {
      const keys = await other
        .locator('home-panel #pane-page #hpage > [data-key]')
        .evaluateAll(els => els.map(el => el.getAttribute('data-key')));
      expect(keys).toEqual(['card:weather', 'scene:scene.dinner']);
      await expect(other.locator('home-panel #pane-page hp-custom-page h2')).toHaveText('Kitchen wall');
      await expect(other.locator('home-panel #addtab')).toHaveCount(0);
    } finally {
      await other.context().close();
    }
  });

  test('the live region says the page was added, in the library', async ({house}) => {
    await addPage(house, 'Den');
    await expect(house.root().locator('hp-library-sheet [role="status"][aria-live]')).toHaveText('Page added: Den');
  });
});

test.describe('an empty page', () => {
  test.use(withPages(KITCHEN));

  test.beforeEach(async ({house}) => {
    await house.page.evaluate(id => localStorage.setItem('home-panel-tab', `page:${id}`), KITCHEN.id);
    await house.page.reload();
    await house.root().locator('#rail').first().waitFor({state: 'attached'});
  });

  test('says one line and, to an admin, has an Add button that begins edit mode with the library open', async ({
    house,
  }) => {
    await expect(heading(house)).toHaveText('Kitchen wall');
    await expect(pane(house).getByText('Nothing here yet')).toBeVisible();
    await pane(house).getByRole('button', {name: 'Add'}).click();
    await expect(bar(house)).toBeVisible();
    await expect(library(house)).toBeVisible();
    await expect(pane(house).locator('hp-custom-page')).toHaveAttribute('editing', '');
  });

  test('has no accessibility violation', async ({house}) => {
    await expect(pane(house).getByText('Nothing here yet')).toBeVisible();
    const {violations} = await new AxeBuilder({page: house.page}).include('home-panel').analyze();
    expect(violations).toEqual([]);
  });

  test.describe('for someone who is not an admin', () => {
    test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON, admin: false, sysdata: {home_panel: {pages: [KITCHEN]}}}});

    test('says the line alone', async ({house}) => {
      await expect(pane(house).getByText('Nothing here yet')).toBeVisible();
      await expect(pane(house).getByRole('button', {name: 'Add'})).toHaveCount(0);
    });
  });
});

test.describe('a page that is saved', () => {
  test.use(withPages(KITCHEN));

  test('is a dock row with its icon, and its name is the button’s name and tooltip and the pane’s title', async ({
    house,
  }) => {
    test.skip(phone(), 'a phone’s bar holds four sections: the page is under More');
    await expect(button(house, 'page:ab12cd34')).toHaveAccessibleName('Kitchen wall');
    await expect(button(house, 'page:ab12cd34')).toHaveAttribute('title', 'Kitchen wall');
    await expect(button(house, 'page:ab12cd34').locator('svg')).toHaveCount(1);
    await button(house, 'page:ab12cd34').click();
    await expect(heading(house)).toHaveText('Kitchen wall');
    await expect(heading(house)).toHaveAttribute('translate', 'no');
    await expect(house.root().locator('#pane-home')).toBeHidden();
  });

  test('is a tile of More on a phone, and shows from there', async ({house}) => {
    test.skip(!phone(), 'the phone has More');
    await house.root().locator('#moretab').click();
    const tile = house.root().locator('#morelist hp-stat-tile[key="page:ab12cd34"]');
    await tile.locator('button').click();
    await expect(heading(house)).toHaveText('Kitchen wall');
    await expect(house.root().locator('#moretab')).toHaveAttribute('aria-selected', 'true');
  });

  test('is drawn as text, never as HTML, whatever the name holds', async ({house}) => {
    await house.page.evaluate(() => localStorage.setItem('home-panel-tab', 'page:ab12cd34'));
    await house.page.reload();
    await edit(house);
    await openPageMenu(house, KITCHEN.id);
    await choose(house, 'Rename');
    await fields(house).getByLabel('Name').fill('<b>x</b>&<img src=x>');
    await save(house).click();
    await expect.poll(() => saved(house)?.pages?.[0].name).toBe('<b>x</b>&<img src=x>');
    await expect(await headingShown(house)).toHaveText('<b>x</b>&<img src=x>');
    await expect(heading(house).locator('b, img')).toHaveCount(0);
  });

  test('a `tab` setting that names a page that is gone shows Home', async ({house}) => {
    await house.page.evaluate(() => localStorage.setItem('home-panel-tab', 'page:ghost'));
    await house.page.reload();
    await expect(house.root().locator('#pane-home')).toBeVisible();
    await expect(pane(house)).toBeHidden();
    await expect(button(house, 'home')).toHaveAttribute('aria-selected', 'true');
  });

  test.describe('hidden from the dock', () => {
    test.use({
      houseOpts: {
        cfg: FULL_CFG,
        time: AFTERNOON,
        sysdata: {home_panel: {pages: [KITCHEN], dock: {order: [], hidden: ['page:ab12cd34']}}},
      },
    });

    test('is not reachable: a `tab` setting that names it shows Home, and the edit bar brings it back', async ({
      house,
    }) => {
      await house.page.evaluate(() => localStorage.setItem('home-panel-tab', 'page:ab12cd34'));
      await house.page.reload();
      await expect(house.root().locator('#pane-home')).toBeVisible();
      await expect(pane(house)).toBeHidden();
      await expect(button(house, 'page:ab12cd34')).toBeHidden();
      await edit(house);
      await house.root().getByRole('button', {name: 'Show Kitchen wall again'}).click();
      await expect.poll(() => saved(house)?.dock?.hidden).toEqual([]);
      if (!phone()) await expect(button(house, 'page:ab12cd34')).toBeVisible();
    });
  });
});

test.describe('renaming and deleting', () => {
  test.describe('a page the house has', () => {
    test.use(withPages(KITCHEN, {id: 'ef56ab78', name: 'Hall', icon: 'door'}));

    test.beforeEach(async ({house}) => {
      await house.page.evaluate(id => localStorage.setItem('home-panel-tab', `page:${id}`), KITCHEN.id);
      await house.page.reload();
      await edit(house);
    });

    test('the menu offers Rename and Delete', async ({house}) => {
      await openPageMenu(house, KITCHEN.id);
      const menu = house.root().locator('hp-page-menu').getByRole('menu', {name: 'Options for Kitchen wall'});
      await expect(menu.getByRole('menuitem')).toHaveText(['Rename', 'Delete']);
      await house.page.keyboard.press('Escape');
      await expect(menu).toBeHidden();
    });

    test('a section’s button has no menu', async ({house}) => {
      test.skip(phone(), 'the phone’s bar and its More page are checked in the page’s cells');
      await expect(button(house, 'lights').locator('.dockmenu')).toHaveCount(0);
    });

    test('Rename opens the same editor on the page, and Save changes the name and the icon, not the id', async ({
      house,
    }) => {
      await openPageMenu(house, KITCHEN.id);
      await choose(house, 'Rename');
      await expect(editor(house).getByRole('heading', {name: 'Edit page'})).toBeVisible();
      await expect(fields(house).getByLabel('Name')).toHaveValue('Kitchen wall');
      await expect(fields(house).getByRole('radio', {name: 'Desk'})).toBeChecked();
      await fields(house).getByLabel('Name').fill('Pantry');
      await fields(house).getByRole('radio', {name: 'Moon'}).check({force: true});
      await save(house).click();
      await expect.poll(() => saved(house)?.pages?.[0]).toEqual({id: 'ab12cd34', name: 'Pantry', icon: 'moon'});
      expect(saved(house)!.pages![1]).toEqual({id: 'ef56ab78', name: 'Hall', icon: 'door'});
      await expect(await headingShown(house)).toHaveText('Pantry');
      await expect(live(house)).toHaveText('Page renamed: Pantry');
      await expect(bar(house)).toBeVisible();
    });

    test('Cancel on the editor changes nothing', async ({house}) => {
      await openPageMenu(house, KITCHEN.id);
      await choose(house, 'Rename');
      await fields(house).getByLabel('Name').fill('Nope');
      await editor(house).getByRole('button', {name: 'Cancel'}).click();
      await expect(editor(house)).toBeHidden();
      expect(writes(house)).toBe(0);
      await expect(await headingShown(house)).toHaveText('Kitchen wall');
    });

    test('Delete asks first; Cancel keeps the page', async ({house}) => {
      await openPageMenu(house, KITCHEN.id);
      await choose(house, 'Delete');
      const ask = house.root().getByRole('dialog', {name: 'Delete Kitchen wall?'});
      await expect(ask).toBeVisible();
      await ask.getByRole('button', {name: 'Cancel'}).click();
      await expect(ask).toBeHidden();
      expect(writes(house)).toBe(0);
      await expect(await headingShown(house)).toHaveText('Kitchen wall');
    });

    test('Delete removes the page, its layouts and its place in the dock in one save, and Home shows', async ({
      house,
    }) => {
      await openPageMenu(house, KITCHEN.id);
      await choose(house, 'Delete');
      const ask = house.root().getByRole('dialog', {name: 'Delete Kitchen wall?'});
      await ask.getByRole('button', {name: 'Delete'}).click();
      await expect.poll(() => writes(house)).toBe(1);
      expect(saved(house)!.pages).toEqual([{id: 'ef56ab78', name: 'Hall', icon: 'door'}]);
      expect(Object.keys(saved(house)!.layouts ?? {})).not.toContain('page:ab12cd34');
      expect(JSON.stringify(saved(house)!.dock ?? {})).not.toContain('page:ab12cd34');
      await expect(afterDelete(house)).toBeVisible();
      await expect(pane(house)).toBeHidden();
      await expect(button(house, 'page:ab12cd34')).toHaveCount(0);
      await expect(live(house)).toHaveText('Page deleted: Kitchen wall');
      // edit mode went on, on Home
      await expect(bar(house)).toBeVisible();
    });
  });

  test.describe('a page with a layout and a place in the dock', () => {
    test.use({
      houseOpts: {
        cfg: FULL_CFG,
        time: AFTERNOON,
        sysdata: {
          home_panel: {
            pages: [KITCHEN],
            dock: {order: ['air', 'page:ab12cd34'], hidden: ['car']},
            layouts: {
              'page:ab12cd34': {
                tablet: {items: [{key: 'card:weather', size: 'l'}], hidden: []},
                phone: {items: [{key: 'card:weather', size: 'l'}], hidden: []},
              },
              home: {tablet: {items: [], hidden: []}},
            },
          },
        },
      },
    });

    test('Delete takes all three away and leaves the rest as it was', async ({house}) => {
      await edit(house);
      await openPageMenu(house, KITCHEN.id);
      await choose(house, 'Delete');
      await house
        .root()
        .getByRole('dialog', {name: 'Delete Kitchen wall?'})
        .getByRole('button', {name: 'Delete'})
        .click();
      await expect.poll(() => writes(house)).toBe(1);
      expect(saved(house)).toEqual({
        pages: [],
        dock: {order: ['air'], hidden: ['car']},
        layouts: {home: {tablet: {items: [], hidden: []}}},
      });
    });
  });
});

test.describe('where the dock sits', () => {
  for (const dock of ['side', 'side-labels']) {
    test.describe(dock, () => {
      test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON, dock}});

      test('the + button adds a page, and the page has its menu', async ({house}) => {
        test.skip(phone(), 'a phone always draws the bottom bar');
        await edit(house);
        await openEditor(house, 'Side page');
        await save(house).click();
        await expect(library(house)).toBeVisible();
        await expect.poll(() => saved(house)?.pages).toHaveLength(1);
        const id = saved(house)!.pages![0].id;
        await house.root().locator('hp-library-sheet').getByRole('button', {name: 'Close'}).click();
        await expect(button(house, `page:${id}`)).toHaveAttribute('aria-selected', 'true');
        await openPageMenu(house, id);
        const menu = house.root().locator('hp-page-menu .pagemenu');
        const box = (await menu.boundingBox())!;
        const tab = (await button(house, `page:${id}`).boundingBox())!;
        // beside the column, to its right, and on screen
        expect(box.x).toBeGreaterThanOrEqual(tab.x + tab.width);
        expect(box.y).toBeGreaterThanOrEqual(0);
      });
    });
  }
});

test.describe('in French', () => {
  test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON, lang: 'fr'}});

  test('the + button, the editor and the empty page speak Québec French', async ({house}) => {
    await house.root().locator('#gear').click();
    await house.root().locator('[data-edit]').click();
    await expect(house.root().locator('#addtab')).toHaveAccessibleName('Ajouter une page');
    await house.root().locator('#addtab').click();
    const dialog = house.root().locator('hp-page-editor').getByRole('dialog');
    await expect(dialog.getByRole('heading', {name: 'Nouvelle page'})).toBeVisible();
    await expect(fields(house).getByRole('radio', {name: 'Canapé'})).toBeChecked();
    await fields(house).getByLabel('Nom').fill('Cuisine murale');
    await dialog.getByRole('button', {name: 'Enregistrer'}).click();
    await expect(house.root().locator('hp-library-sheet').getByRole('dialog')).toBeVisible();
    await house.root().locator('hp-library-sheet').getByRole('button', {name: 'Fermer'}).click();
    await house.root().getByRole('button', {name: 'Terminé'}).click();
    await expect(heading(house)).toHaveText('Cuisine murale');
    await expect(pane(house).getByText('Rien ici pour l’instant')).toBeVisible();
  });
});

test.describe('a house served over plain HTTP', () => {
  for (const how of ['has no randomUUID', 'has a randomUUID that throws']) {
    test(`adds a page where the page ${how}`, async ({house}) => {
      await house.page.evaluate(missing => {
        Object.defineProperty(crypto, 'randomUUID', {
          configurable: true,
          value: missing
            ? undefined
            : () => {
                throw new TypeError('not a secure context');
              },
        });
      }, how === 'has no randomUUID');
      const id = await addPage(house, 'Plain HTTP');
      expect(id).toMatch(/^[0-9a-f]{8}$/);
      await expect(heading(house)).toHaveText('Plain HTTP');
    });
  }
});

test.describe('a save Home Assistant refuses', () => {
  test('is said, and nothing is added', async ({house}) => {
    await edit(house);
    await openEditor(house, 'Den');
    await house.failNext('set_system_data');
    await save(house).click();
    await expect(live(house)).toHaveText('The page was not added: Den');
    // the write was refused: no page button, and Home still shows (the harness lists the refused write too, so the log is not the proof)
    await expect(house.root().locator('.rtab[data-tab^="page:"]')).toHaveCount(0);
    await expect(house.root().locator('#pane-page')).toBeHidden();
  });

  test.describe('on a page the house has', () => {
    test.use(withPages(KITCHEN));

    test.beforeEach(async ({house}) => {
      await house.page.evaluate(id => localStorage.setItem('home-panel-tab', `page:${id}`), KITCHEN.id);
      await house.page.reload();
      await edit(house);
    });

    test('a delete is said, and the page stays', async ({house}) => {
      await openPageMenu(house, KITCHEN.id);
      await choose(house, 'Delete');
      await house.failNext('set_system_data');
      await house
        .root()
        .getByRole('dialog', {name: 'Delete Kitchen wall?'})
        .getByRole('button', {name: 'Delete'})
        .click();
      await expect(live(house)).toHaveText('The page was not deleted: Kitchen wall');
      await expect(await headingShown(house)).toHaveText('Kitchen wall');
    });

    test('a rename is said, and the page keeps its name', async ({house}) => {
      await openPageMenu(house, KITCHEN.id);
      await choose(house, 'Rename');
      await fields(house).getByLabel('Name').fill('Pantry');
      await house.failNext('set_system_data');
      await save(house).click();
      await expect(live(house)).toHaveText('The page was not renamed: Pantry');
      await expect(await headingShown(house)).toHaveText('Kitchen wall');
    });

    test('the name is text the browser’s translation leaves alone: the dock button, and the name in the question', async ({
      house,
    }) => {
      await expect(button(house, `page:${KITCHEN.id}`)).toHaveAttribute('translate', 'no');
      await openPageMenu(house, KITCHEN.id);
      await choose(house, 'Delete');
      const ask = house.root().getByRole('dialog', {name: 'Delete Kitchen wall?'});
      await expect(ask.locator('span[translate="no"]')).toHaveText('Kitchen wall');
    });
  });
});

test.describe('an icon another version saved', () => {
  test.use(withPages({id: 'ab12cd34', name: 'Old name', icon: 'from-a-newer-grid'}));

  test('stays on the page through a rename, unless the person picks another', async ({house}) => {
    await house.page.evaluate(() => localStorage.setItem('home-panel-tab', 'page:ab12cd34'));
    await house.page.reload();
    await edit(house);
    await openPageMenu(house, 'ab12cd34');
    await choose(house, 'Rename');
    await expect(fields(house).getByRole('radio', {checked: true})).toHaveCount(0);
    await fields(house).getByLabel('Name').fill('New name');
    await save(house).click();
    await expect
      .poll(() => saved(house)?.pages?.[0])
      .toEqual({id: 'ab12cd34', name: 'New name', icon: 'from-a-newer-grid'});
    await openPageMenu(house, 'ab12cd34');
    await choose(house, 'Rename');
    await fields(house).getByRole('radio', {name: 'Moon'}).check({force: true});
    await save(house).click();
    await expect.poll(() => saved(house)?.pages?.[0]?.icon).toBe('moon');
  });
});

test.describe('the keyboard and the edit mode', () => {
  test('the + button is a Tab stop in edit mode: the button before it hands the focus on, and Enter opens the editor', async ({
    house,
  }) => {
    await edit(house);
    const add = house.root().locator('#addtab');
    await expect(add).toHaveAttribute('tabindex', '0');
    await house.root().locator('.rtab[data-unit]:visible').last().focus();
    await house.page.keyboard.press('Tab');
    await expect(add).toBeFocused();
    await house.page.keyboard.press('Enter');
    await expect(editor(house)).toBeVisible();
    await house.page.keyboard.press('Escape');
    await expect(add).toBeFocused();
  });

  test('Undo is disabled once the page whose changes it held is deleted', async ({house}) => {
    const id = await addPage(house, 'Short lived');
    await addItem(house, 'card:weather');
    await house.root().locator('hp-library-sheet').getByRole('button', {name: 'Close'}).click();
    const undo = house.root().getByRole('button', {name: 'Undo'});
    await expect(undo).toBeEnabled();
    await openPageMenu(house, id);
    await choose(house, 'Delete');
    await house.root().getByRole('dialog', {name: 'Delete Short lived?'}).getByRole('button', {name: 'Delete'}).click();
    await expect(afterDelete(house)).toBeVisible();
    await expect(undo).toBeDisabled();
    // the focus went to a control that is drawn and works, not to the disabled button
    await expect
      .poll(() =>
        house.root().evaluate(el => {
          const now = (el as HTMLElement).shadowRoot?.activeElement as HTMLButtonElement | null;
          return !!now && !now.disabled && now.checkVisibility();
        }),
      )
      .toBe(true);
  });

  test.describe('a page the dock then hides', () => {
    test('ends edit mode, as another tab does', async ({house}) => {
      test.skip(phone(), 'the phone’s bar and More hold the page, the badge is the tablet’s');
      const id = await addPage(house, 'Hidden next');
      await house.root().locator('hp-library-sheet').getByRole('button', {name: 'Close'}).click();
      await button(house, `page:${id}`).locator('.dockrm').click();
      await expect.poll(() => saved(house)?.dock?.hidden).toEqual([`page:${id}`]);
      await expect(house.root().locator('#pane-home')).toBeVisible();
      await expect(bar(house)).toBeHidden();
    });
  });
});

test.describe('deleting from More on a phone', () => {
  test.use(withPages(KITCHEN));

  test('leaves the focus on a button that is drawn', async ({house}) => {
    test.skip(!phone(), 'the phone has More');
    await edit(house);
    await openPageMenu(house, KITCHEN.id);
    await choose(house, 'Delete');
    await house
      .root()
      .getByRole('dialog', {name: 'Delete Kitchen wall?'})
      .getByRole('button', {name: 'Delete'})
      .click();
    await expect.poll(() => saved(house)?.pages).toEqual([]);
    // the focused button itself, through every shadow root: More is still the page on screen, so the focus is a tile of More's
    await expect
      .poll(() =>
        house.root().evaluate(el => {
          let now = (el as HTMLElement).shadowRoot?.activeElement as HTMLElement | null;
          while (now?.shadowRoot?.activeElement) now = now.shadowRoot.activeElement as HTMLElement;
          return !!now && now.localName === 'button' && now.checkVisibility();
        }),
      )
      .toBe(true);
    await expect(house.root().locator('#pane-more')).toBeVisible();
  });
});
