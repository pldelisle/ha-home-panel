// A modal sheet holds the keyboard (#834): while it is open Tab and Shift+Tab stay inside it and wrap, what is behind it cannot be reached, and focus goes back to what opened it.
// Every sheet that says `aria-modal` is driven the way a keyboard drives it: the light sheet (its own chrome), the fan, the cover and the thermostat sheets (<hp-sheet> in a room view), and
// an element's sheet over the page. The tablet's inline detail is no modal and keeps the whole page; a sheet that opens while another leaves is held by the new one alone; Material behaves as Liquid Glass does.
// Nothing outside the panel (the host page around it) is made inert, and the toast with its action, the live region and the idle overlay stay live behind a sheet.
import {test, expect, phoneOnly, tabletOnly, type House} from './fixtures';
import {AFTERNOON, FULL_CFG} from './houses';
import {OFFICE_ROW} from './lights';
import {openRoom} from './rooms-nav';

test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON, frozen: true}});

const root = (house: House) => house.root();

// how the focused element is named in a failure: its tag, id and classes, and where it is (through every shadow root, as `path`)
type Where = {name: string; inside: boolean};

/** the focused element, through every shadow root, and whether it is in `modal` (the composed tree: slots and shadow roots) */
const whereFocus = (modal: ReturnType<House['root']>) =>
  modal.evaluate((m): Where => {
    let el: Element | null = document.activeElement;
    while (el?.shadowRoot?.activeElement) el = el.shadowRoot.activeElement;
    if (!el) return {name: 'nothing', inside: false};
    let inside = false;
    for (
      let at: Node | null = el;
      at;
      at = (at as Element).assignedSlot ?? at.parentNode ?? (at as ShadowRoot).host ?? null
    )
      if (at === m) inside = true;
    return {
      name: `${el.localName}${el.id ? '#' + el.id : ''}${el.classList.length ? '.' + [...el.classList].join('.') : ''}`,
      inside,
    };
  });

/** how many elements of the page, in every shadow root, are inert now */
const inertCount = (house: House) =>
  house.page.evaluate(() => {
    const count = (node: ParentNode): number => {
      let n = 0;
      for (const el of Array.from(node.querySelectorAll('*'))) {
        if (el.hasAttribute('inert')) n++;
        if (el.shadowRoot) n += count(el.shadowRoot);
      }
      return n;
    };
    return count(document);
  });

/** the focused element named as the specs of the sheet host name it, to compare the opener before and after */
const focusedName = (house: House) =>
  house.page.evaluate(() => {
    let el: Element | null = document.activeElement;
    while (el?.shadowRoot?.activeElement) el = el.shadowRoot.activeElement;
    const tile = (el?.getRootNode() as ShadowRoot | undefined)?.host;
    return el ? `${tile?.localName ?? ''} ${el.localName}.${[...el.classList].join('.')}` : 'nothing';
  });

/**
 * Presses `key` until the focus is back where it began, and says every stop on the way: each is inside `modal`, and the walk comes back (a wrap) within a bounded number of presses.
 * Without containment the focus leaves the sheet for the room, the header or the dock behind it, or runs out of the page.
 */
async function walk(house: House, modal: ReturnType<House['root']>, key: 'Tab' | 'Shift+Tab'): Promise<string[]> {
  const start = await whereFocus(modal);
  expect(start.inside, `the sheet takes focus as it opens (${start.name})`).toBe(true);
  const stops: string[] = [start.name];
  for (let press = 0; press < 60; press++) {
    await house.page.keyboard.press(key);
    const now = await whereFocus(modal);
    expect(now.inside, `${key} press ${press + 1} left the sheet for ${now.name} (after ${stops.join(', ')})`).toBe(
      true,
    );
    if (now.name === start.name && press > 0) return stops;
    stops.push(now.name);
  }
  throw new Error(`${key} never came back to ${start.name}: ${stops.join(', ')}`);
}

/** Tab goes round and wraps; Shift+Tab goes round the other way over the same stops */
async function expectHeld(house: House, modal: ReturnType<House['root']>, minStops = 2): Promise<void> {
  const forward = await walk(house, modal, 'Tab');
  expect(forward.length, `the sheet has stops to wrap over: ${forward.join(', ')}`).toBeGreaterThanOrEqual(minStops);
  const back = await walk(house, modal, 'Shift+Tab');
  expect([...back].sort(), 'the same stops, the other way').toEqual([...forward].sort());
}

// what a sheet is: how it is opened, the element that holds it, and the focus's opener
type Case = {
  name: string;
  open: (house: House) => Promise<void>;
  modal: (house: House) => ReturnType<House['root']>;
  opener: RegExp;
};

const tile = (house: House, id: string) => root(house).locator(`#pane-room hp-device-tile[data-entity="${id}"]`);

const TABLET_SHEETS: Case[] = [
  {
    name: 'the fan sheet',
    open: async house => {
      await openRoom(house, 'bedroom');
      await tile(house, 'fan.bedroom_ceiling_fan').locator('button.details').click();
      await expect(root(house).locator('hp-fan-sheet').getByRole('dialog')).toBeVisible();
    },
    modal: house => root(house).locator('hp-fan-sheet'),
    opener: /button\.details/,
  },
  {
    name: 'the cover sheet',
    open: async house => {
      await openRoom(house, 'bedroom');
      await tile(house, 'cover.bedroom_blind').locator('button.details').click();
      await expect(root(house).locator('hp-cover-sheet').getByRole('dialog')).toBeVisible();
    },
    modal: house => root(house).locator('hp-cover-sheet'),
    opener: /button\.details/,
  },
  {
    name: 'the thermostat sheet',
    open: async house => {
      await openRoom(house, 'living_room');
      await root(house)
        .locator('#pane-room hp-climate-item[data-key="thermostat:living_room"] hp-device-tile button.tap')
        .click();
      await expect(root(house).locator('hp-climate-pane hp-sheet[open]').getByRole('dialog')).toBeVisible();
    },
    modal: house => root(house).locator('hp-climate-pane hp-sheet[open]'),
    opener: /button\.tap/,
  },
  {
    name: 'the light sheet',
    open: async house => {
      await house.tab('lights');
      await root(house).locator(`${OFFICE_ROW}:visible`).focus();
      await house.page.keyboard.press('Enter');
      await expect(root(house).locator('#sh-light')).toBeVisible();
    },
    modal: house => root(house).locator('hp-light-sheet'),
    opener: /button\.tap/,
  },
];

for (const design of ['glass', 'material'] as const) {
  test.describe(`on a tablet, under ${design}`, () => {
    test.use({
      houseOpts: {cfg: FULL_CFG, time: AFTERNOON, frozen: true, design: design === 'material' ? 'material' : undefined},
    });
    test.beforeEach(() => tabletOnly());

    for (const sheet of TABLET_SHEETS) {
      test(`${sheet.name}: Tab and Shift+Tab stay inside and wrap, the page behind is inert, and Escape gives the opener its focus back`, async ({
        house,
      }) => {
        expect(await inertCount(house), 'nothing is inert before').toBe(0);
        await sheet.open(house);
        expect(await inertCount(house), 'what is behind is inert while it is open').toBeGreaterThan(0);
        await expectHeld(house, sheet.modal(house));
        await house.page.keyboard.press('Escape');
        await expect(sheet.modal(house).getByRole('dialog')).toBeHidden();
        expect(await focusedName(house), 'the opener has the focus again').toMatch(sheet.opener);
        expect(await inertCount(house), 'nothing stays inert').toBe(0);
      });
    }
  });
}

test.describe('on a tablet', () => {
  test.beforeEach(() => tabletOnly());

  test('Close hands focus back to the opener as well, and the room behind is reachable again', async ({house}) => {
    await openRoom(house, 'bedroom');
    await tile(house, 'fan.bedroom_ceiling_fan').locator('button.details').click();
    const sheet = root(house).locator('hp-fan-sheet');
    await expect(sheet.getByRole('dialog')).toBeVisible();
    await sheet.getByRole('button', {name: 'Close'}).click();
    await expect(sheet).toHaveCount(0);
    expect(await focusedName(house)).toMatch(/button\.details/);
    expect(await inertCount(house)).toBe(0);
    await house.page.keyboard.press('Tab');
    expect(await focusedName(house), 'Tab goes on in the room').not.toBe('nothing');
    await expect(root(house).locator('#pane-room')).toBeVisible();
  });

  test('the room, the header and the dock are inert behind an open sheet, and nothing beyond what is behind', async ({
    house,
  }) => {
    await openRoom(house, 'bedroom');
    await tile(house, 'fan.bedroom_ceiling_fan').locator('button.details').click();
    await expect(root(house).locator('hp-fan-sheet').getByRole('dialog')).toBeVisible();
    await expect(root(house).locator('#pane-room')).toHaveJSProperty('inert', true);
    await expect(root(house).locator('hp-fan-sheet')).toHaveJSProperty('inert', false);
    await expect(root(house).locator('hp-fan-sheet').getByRole('dialog')).toBeVisible();
  });

  test('nothing outside the panel is touched: the host page around it (Home Assistant’s sidebar, a second panel) stays live', async ({
    house,
  }) => {
    // what Home Assistant draws beside the panel, in the panel's own document
    await house.page.evaluate(() => {
      const frame = document.createElement('nav');
      frame.id = 'host-frame';
      frame.append(Object.assign(document.createElement('button'), {textContent: 'Sidebar'}));
      document.body.prepend(frame);
    });
    await openRoom(house, 'bedroom');
    await tile(house, 'fan.bedroom_ceiling_fan').locator('button.details').click();
    await expect(root(house).locator('hp-fan-sheet').getByRole('dialog')).toBeVisible();
    await expect(root(house).locator('#pane-room')).toHaveJSProperty('inert', true);
    const outside = await house.page.evaluate(() =>
      [...document.body.children].filter(el => el.hasAttribute('inert')).map(el => el.localName + '#' + el.id),
    );
    expect(outside, 'no node of the host page is made inert').toEqual([]);
    await expect(house.page.locator('#host-frame button')).toHaveJSProperty('inert', false);
    await expect(root(house).locator('.app')).toHaveJSProperty('inert', false);
  });

  test('the toast (its action too) and the live region stay live behind an open sheet', async ({house}) => {
    await openRoom(house, 'bedroom');
    await tile(house, 'fan.bedroom_ceiling_fan').locator('button.details').click();
    const sheet = root(house).locator('hp-fan-sheet');
    await expect(sheet.getByRole('dialog')).toBeVisible();
    // a message from the sheet's own controls, with an action on it, as an Undo is
    await sheet.evaluate(el => {
      const from = el.shadowRoot!.querySelector('hp-sheet')!;
      from.dispatchEvent(
        new CustomEvent('toast', {
          bubbles: true,
          composed: true,
          detail: {
            message: 'Saved',
            sticky: false,
            action: {label: 'Undo', run: () => ((window as unknown as {undone: boolean}).undone = true)},
          },
        }),
      );
    });
    const toast = root(house).locator('hp-toast');
    await expect(toast.getByRole('button', {name: 'Undo'})).toBeVisible();
    await expect(toast).toHaveJSProperty('inert', false);
    await expect(root(house).locator('.app > .sr[role="status"]')).toHaveJSProperty('inert', false);
    await expect(root(house).locator('#idle')).toHaveJSProperty('inert', false);
    await toast.getByRole('button', {name: 'Undo'}).click();
    await expect.poll(() => house.page.evaluate(() => (window as unknown as {undone?: boolean}).undone)).toBe(true);
    await expect(sheet.getByRole('dialog'), 'the sheet stays open').toBeVisible();
  });

  test('the Energy page is no modal: it makes nothing inert and the page stays reachable', async ({house}) => {
    await root(house)
      .locator('#hhome')
      .getByRole('button', {name: /^Energy/})
      .click();
    await expect(root(house).locator('#pane-energy hp-header-bar')).toBeVisible(); // a tablet shows the page; its history is a sheet, open only when asked for
    expect(await inertCount(house)).toBe(0);
  });

  test('a tile added behind an open sheet is inert too', async ({house}) => {
    await house.tab('lights');
    await root(house).locator(`${OFFICE_ROW}:visible`).focus();
    await house.page.keyboard.press('Enter');
    await expect(root(house).locator('#sh-light')).toBeVisible();
    const before = await inertCount(house);
    await root(house)
      .locator('#pane-lights')
      .evaluate(pane => {
        const lateComer = document.createElement('button');
        lateComer.id = 'late';
        pane.parentElement!.append(lateComer);
        pane.parentElement!.parentElement!.append(document.createElement('div'));
      });
    await expect.poll(() => inertCount(house)).toBeGreaterThan(before);
  });
});

test.describe('on a phone', () => {
  test.beforeEach(() => phoneOnly());

  test('the More page is no modal: nothing is inert, the bar is a Tab away and Escape changes nothing', async ({
    house,
  }) => {
    await root(house).locator('#moretab').focus();
    await root(house).locator('#moretab').press('Enter');
    await expect(root(house).locator('#pane-more')).toBeVisible();
    expect(await inertCount(house)).toBe(0);
    await expect(root(house).locator('hp-more-page [aria-modal="true"]')).toHaveCount(0);
    await house.page.keyboard.press('Escape');
    await expect(root(house).locator('#pane-more')).toBeVisible();
    expect(await focusedName(house)).toMatch(/button\.rtab\.rmore/);
  });

  test('an element’s sheet over the page (Energy) holds the keyboard', async ({house}) => {
    await root(house)
      .locator('#hhome')
      .getByRole('button', {name: /^Energy/})
      .focus();
    await house.page.keyboard.press('Enter');
    const modal = root(house).locator('hp-energy-pane hp-sheet[open]');
    await expect(modal.getByRole('dialog')).toBeVisible();
    await expectHeld(house, modal);
    await house.page.keyboard.press('Escape');
    await expect(modal.getByRole('dialog')).toBeHidden();
    expect(await inertCount(house)).toBe(0);
  });

  test('the thermostat’s full-screen sheet on the Climate grid holds the keyboard too', async ({house}) => {
    await house.tab('climate');
    await root(house)
      .locator('#pane-climate hp-climate-item[data-key="thermostat:bedroom"] hp-device-tile button.tap')
      .click({position: {x: 16, y: 16}});
    const modal = root(house).locator('#pane-climate hp-climate-pane hp-sheet[open]');
    await expect(modal.getByRole('dialog')).toBeVisible();
    await expectHeld(house, modal);
    await house.page.keyboard.press('Escape');
    await expect(modal.getByRole('dialog')).toBeHidden();
    expect(await inertCount(house)).toBe(0);
  });

  test('stacked: a sheet that opens while another is leaving is held alone, and nothing stays inert once it closes', async ({
    house,
  }) => {
    await root(house)
      .locator('#hhome')
      .getByRole('button', {name: /^Energy/})
      .click();
    await expect(root(house).locator('hp-energy-pane hp-sheet[open]').getByRole('dialog')).toBeVisible();
    await root(house).evaluate(panel =>
      panel.shadowRoot!.querySelector('#hello')!.dispatchEvent(
        new CustomEvent('sheet-request', {
          bubbles: true,
          composed: true,
          detail: {id: 'lights.room', detail: {key: 'office'}},
        }),
      ),
    );
    const light = root(house).locator('hp-light-sheet');
    await expect(root(house).locator('#sh-light')).toBeVisible();
    await expect(root(house).locator('hp-energy-pane hp-sheet[open]').getByRole('dialog')).toBeHidden();
    await expectHeld(house, light);
    await house.page.keyboard.press('Escape');
    await expect(root(house).locator('#sh-light')).toBeHidden();
    expect(await inertCount(house)).toBe(0);
  });
});
