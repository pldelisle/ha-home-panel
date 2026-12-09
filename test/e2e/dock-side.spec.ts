// The dock on the side (spec 40, ticket C18, ADR 0048): a per-screen setting (`home-panel-dock`: `bottom`, `side` or `side-labels`) puts the dock where it is today, at the bottom, or in a column at the
// left edge, with icons alone or with the section's name. Driven as a person drives it (the Settings popup, the buttons, the keys, the pointer) and read back as boxes, roles, attributes and the setting kept.
// What is checked: each layout in its place, the page clear of it, its keys and its names, edit mode in the side layouts, the sheet over it, the phone that keeps its bottom bar whatever is stored, Material that keeps
// its rail, the wide layout that measures the pane, and the Navigation choice in the popup. The baselines of both side layouts (tablet, light and dark, English and French) are recorded once, at 3.0.0.
import AxeBuilder from '@axe-core/playwright';
import {test, expect, tabletOnly, phoneOnly, fontsLoaded, type House} from './fixtures';
import {AFTERNOON, FULL_CFG, TABLET_TABS, VIEWPORTS} from './houses';
import {openSubmenu} from './settings-controls';

test.beforeEach(({house}) => fontsLoaded(house));

const rail = (house: House) => house.root().locator('#rail');
const app = (house: House) => house.root().locator('#app');
const tabs = (house: House) => rail(house).locator('.rtab[data-tab]:visible');
const tab = (house: House, key: string) => house.root().locator(`#tab-${key}`);
const stored = (house: House, key: string) => house.page.evaluate(k => localStorage.getItem(k), key);
const box = (house: House, selector: string) =>
  house
    .root()
    .locator(selector)
    .first()
    .evaluate(el => {
      const r = el.getBoundingClientRect();
      return {left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width, height: r.height};
    });
/** the dock's buttons that are on screen, as the keys of the sections they open, in order */
const keys = (house: House) => tabs(house).evaluateAll(els => els.map(el => el.getAttribute('data-tab')!));
const topAt = (house: House, x: number, y: number) =>
  house.root().evaluate(
    (host, [x, y]) => {
      let top: Element | null = host.shadowRoot!.elementFromPoint(x, y);
      for (;;) {
        const inner: Element | null | undefined = top?.shadowRoot?.elementFromPoint(x, y);
        if (!inner || inner === top) break;
        top = inner;
      }
      return {inDock: !!top?.closest('#rail')};
    },
    [x, y] as const,
  );
/**
 * Waits until the shell has measured the column. Edit mode gives each named row its badge, so the column grows (188 to 200 px); the shell reads its width (a ResizeObserver) into `--dock-w`, which the edit bar and
 * the page keep clear of, so the bar is first drawn 6 px off its place and moves when the observation arrives, a frame later. WebKit on a loaded runner is read in between, and some runs stayed there. The wait
 * asks for a frame at each poll, and ends when the measure is the width the column has.
 */
const columnMeasured = (house: House) =>
  expect
    .poll(
      () =>
        house.root().evaluate(
          host =>
            new Promise<string>(resolve =>
              requestAnimationFrame(() => {
                const root = host.shadowRoot!;
                const width = Math.ceil(root.querySelector('#rail')!.getBoundingClientRect().width);
                const measured = root.querySelector<HTMLElement>('#app')!.style.getPropertyValue('--dock-w');
                resolve(`${measured} for a column of ${width}px`);
              }),
            ),
        ),
      {message: 'the shell has measured the column'},
    )
    .toMatch(/^(\d+)px for a column of \1px$/);
const edit = async (house: House) => {
  await house.root().locator('#gear').click();
  await house.root().locator('[data-edit]').click();
  await expect(house.root().getByRole('toolbar', {name: 'Edit this page'})).toBeVisible();
};
const centre = async (house: House, key: string) => {
  const b = (await tab(house, key).boundingBox())!;
  return {x: b.x + b.width / 2, y: b.y + b.height / 2};
};
const drag = async (house: House, from: string, to: string) => {
  const a = await centre(house, from);
  const b = await centre(house, to);
  await house.page.mouse.move(a.x, a.y);
  await house.page.mouse.down();
  await house.page.mouse.move(b.x, b.y, {steps: 4});
  await house.page.mouse.up();
  await house.clock.runFor(100);
};

test.describe('the dock on the side, icons only', () => {
  test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON, frozen: true, dock: 'side'}});

  test('is a full-height glass bar at the left edge, of round buttons, with the rooms under the sections and no More (ADR 0077)', async ({
    house,
  }) => {
    tabletOnly();
    await expect(app(house)).toHaveClass(/\bdks\b/);
    await expect(rail(house)).toHaveJSProperty('localName', 'nav');
    const p = await box(house, '#rail');
    const height = house.page.viewportSize()!.height;
    expect(p.left).toBe(12);
    expect(p.width).toBe(64);
    expect(p.top).toBe(12);
    expect(p.bottom).toBe(height - 12);
    // the rooms are icons under a hairline, each named for a screen reader and by its tooltip; More is not drawn
    await expect(rail(house).locator('#moretab')).toBeHidden();
    const kitchen = rail(house).getByRole('button', {name: 'Kitchen', exact: true});
    await expect(kitchen).toHaveAttribute('title', 'Kitchen');
    await expect(rail(house).locator('.sbline').first()).toBeVisible();
    expect(await rail(house).evaluate(el => getComputedStyle(el).position)).toBe('fixed');
    expect(await rail(house).evaluate(el => getComputedStyle(el).backdropFilter)).not.toBe('none');
    const buttons = await tabs(house).evaluateAll(els =>
      els.map(el => {
        const r = el.getBoundingClientRect();
        const label = el.querySelector('span')!.getBoundingClientRect();
        return {
          w: r.width,
          h: r.height,
          radius: getComputedStyle(el).borderTopLeftRadius,
          label: Math.max(label.width, label.height),
        };
      }),
    );
    expect(buttons.length).toBeGreaterThanOrEqual(9);
    for (const b of buttons) expect(b).toEqual({w: 44, h: 44, radius: '50%', label: 1});
    // one column: every button above the next
    const tops = await tabs(house).evaluateAll(els => els.map(el => el.getBoundingClientRect().top));
    expect([...tops].sort((a, b) => a - b)).toEqual(tops);
    expect(new Set(await tabs(house).evaluateAll(els => els.map(el => el.getBoundingClientRect().left))).size).toBe(1);
  });

  test('keeps the names and the tooltips of the bottom dock, and the open one its fill', async ({house}) => {
    tabletOnly();
    for (const [name, key] of [
      ['Home', 'home'],
      ['Lights', 'lights'],
      ['Automations', 'auto'],
    ] as const) {
      const button = house.root().getByRole('tab', {name, exact: true});
      await expect(button).toHaveAttribute('data-tab', key);
      await expect(button).toHaveAttribute('title', name);
    }
    await expect(tab(house, 'home')).toHaveAttribute('aria-selected', 'true');
    expect(await tab(house, 'home').evaluate(el => getComputedStyle(el).backgroundColor)).not.toBe('rgba(0, 0, 0, 0)');
  });

  test('the page is clear of it on the left, not at the bottom, and the scroll edge is not drawn', async ({house}) => {
    tabletOnly();
    const p = await box(house, '#rail');
    const pane = await box(house, '#pane-home');
    expect(pane.left).toBeGreaterThanOrEqual(p.right + 24);
    const edge = await house
      .root()
      .locator('.wrap')
      .evaluate(el => {
        const style = getComputedStyle(el, '::after');
        return {content: style.content, bottom: parseFloat(getComputedStyle(el).paddingBottom)};
      });
    expect(edge.content).toBe('none');
    // what ends the page at the bottom is the page's own air, not the bottom dock's height
    expect(edge.bottom).toBeLessThan(64);
    const header = await box(house, '.head');
    expect(header.left).toBeGreaterThanOrEqual(p.right);
    // and nothing is under the pill
    const row = await house
      .root()
      .locator('#hhome > *:visible')
      .evaluateAll(els => Math.min(...els.map(el => el.getBoundingClientRect().left)));
    expect(row).toBeGreaterThanOrEqual(p.right);
  });

  test('is one tab stop with a vertical orientation; Up, Down, Left, Right, Home and End move focus, and Enter opens', async ({
    house,
  }) => {
    tabletOnly();
    const list = rail(house).getByRole('tablist');
    await expect(list).toHaveAttribute('aria-orientation', 'vertical');
    expect(await tabs(house).evaluateAll(els => els.filter(el => el.getAttribute('tabindex') === '0').length)).toBe(1);
    const order = await keys(house);
    await tab(house, 'home').focus();
    await house.page.keyboard.press('ArrowDown');
    await expect(tab(house, order[1])).toBeFocused();
    await house.page.keyboard.press('ArrowDown');
    await expect(tab(house, order[2])).toBeFocused();
    await house.page.keyboard.press('ArrowUp');
    await expect(tab(house, order[1])).toBeFocused();
    await house.page.keyboard.press('ArrowRight');
    await expect(tab(house, order[2])).toBeFocused();
    await house.page.keyboard.press('ArrowLeft');
    await expect(tab(house, order[1])).toBeFocused();
    // the last section ends the tablist (the sidebar has no More, ADR 0077)
    await house.page.keyboard.press('End');
    await expect(tab(house, order.at(-1)!)).toBeFocused();
    await house.page.keyboard.press('Home');
    await expect(tab(house, 'home')).toBeFocused();
    await house.page.keyboard.press('ArrowUp');
    await expect(tab(house, order.at(-1)!)).toBeFocused();
    await house.page.keyboard.press('Home');
    await house.page.keyboard.press('ArrowDown');
    await house.page.keyboard.press('Enter');
    await expect(tab(house, order[1])).toHaveAttribute('aria-selected', 'true');
    await expect(house.root().locator(`#pane-${order[1]}`)).toBeVisible();
  });

  test('a click opens a section, and the bottom dock’s own keys (Up and Down are no longer the page’s) are not left behind', async ({
    house,
  }) => {
    tabletOnly();
    await tab(house, 'climate').click();
    await expect(house.root().locator('#pane-climate')).toBeVisible();
    await expect(tab(house, 'climate')).toHaveAttribute('aria-selected', 'true');
    expect(await keys(house)).toEqual(TABLET_TABS);
  });

  test('scrolls vertically, Home first, when the screen is too short for every section', async ({house}) => {
    tabletOnly();
    await house.page.setViewportSize({width: 1180, height: 400});
    // the whole bar scrolls, the sections and the rooms together
    const list = rail(house);
    const p = await box(house, '#rail');
    expect(p.top).toBeGreaterThanOrEqual(0);
    expect(p.bottom).toBeLessThanOrEqual(400);
    expect(await list.evaluate(el => el.scrollHeight > el.clientHeight)).toBe(true);
    expect(await list.evaluate(el => getComputedStyle(el).overflowY)).toBe('auto');
    expect((await keys(house))[0]).toBe('home');
    expect((await box(house, '#tab-home')).top).toBeGreaterThanOrEqual(p.top);
    // the last section is reached by the keyboard and scrolled to
    await tab(house, 'home').focus();
    await house.page.keyboard.press('End');
    const last = (await keys(house)).at(-1)!;
    await expect(tab(house, last)).toBeFocused();
    const b = await box(house, `#tab-${last}`);
    expect(b.bottom).toBeLessThanOrEqual(p.bottom);
    expect(b.top).toBeGreaterThanOrEqual(p.top);
  });

  test('is under a sheet: the sheet covers it, as it covers the bottom dock', async ({house}) => {
    tabletOnly();
    const p = await box(house, '#rail');
    // a point of the pill near its top, which is a button
    const top = [(p.left + p.right) / 2, p.top + 30] as const;
    expect((await topAt(house, ...top)).inDock).toBe(true);
    // the library: from the gear, edit mode, then the edit bar's Add
    await house.root().locator('#gear').click();
    await house.root().locator('[data-edit]').click();
    await house.root().locator('.editadd').click();
    await expect(house.root().locator('hp-library-sheet .sheet')).toBeVisible();
    expect((await topAt(house, ...top)).inDock).toBe(false);
  });

  test('a toast rises from the bottom edge, there being no dock under it', async ({house}) => {
    tabletOnly();
    const rise = await app(house).evaluate(el => {
      const probe = document.createElement('i');
      probe.style.cssText = 'position:absolute;visibility:hidden;height:var(--dock-rise)';
      el.append(probe);
      const px = probe.getBoundingClientRect().height;
      probe.remove();
      return px;
    });
    // the dock is not under it: the clear of the edge, where the bottom dock's is 96 and more
    expect(rise).toBe(20);
    const toast = await house
      .root()
      .locator('hp-toast')
      .evaluate(el => getComputedStyle(el.shadowRoot!.querySelector('.toast')!).bottom);
    expect(parseFloat(toast)).toBe(20);
  });

  test.describe('in edit mode', () => {
    test('the buttons are arranged along the vertical axis: a drag down puts a section after the next', async ({
      house,
    }) => {
      tabletOnly();
      await edit(house);
      const before = await keys(house);
      await drag(house, before[1], before[3]);
      expect(await keys(house)).toEqual([before[0], before[2], before[3], before[1], ...before.slice(4)]);
      const save = house.ws.filter(m => m.type === 'frontend/set_system_data').at(-1) as {
        value: {dock: {order: string[]}};
      };
      expect(save.value.dock.order.slice(0, 4)).toEqual([before[0], before[2], before[3], before[1]]);
    });

    test('Up and Down move a focused button, focus stays on it, and Home cannot be passed', async ({house}) => {
      tabletOnly();
      await edit(house);
      const before = await keys(house);
      await tab(house, before[1]).focus();
      await house.page.keyboard.press('ArrowDown');
      expect(await keys(house)).toEqual([before[0], before[2], before[1], ...before.slice(3)]);
      await expect(tab(house, before[1])).toBeFocused();
      await house.page.keyboard.press('ArrowUp');
      expect(await keys(house)).toEqual(before);
      await house.page.keyboard.press('ArrowUp');
      expect(await keys(house)).toEqual(before);
    });

    test('the library covers the column, as a sheet does, and the edit bar’s Add opens it', async ({house}) => {
      tabletOnly();
      await edit(house);
      const p = await box(house, '#rail');
      const top = [(p.left + p.right) / 2, p.top + 30] as const;
      expect((await topAt(house, ...top)).inDock).toBe(true);
      await house.root().getByRole('toolbar', {name: 'Edit this page'}).getByRole('button', {name: 'Add'}).click();
      await expect(
        house.root().locator('hp-library-sheet').getByRole('dialog', {name: 'Add to this page'}),
      ).toBeVisible();
      expect((await topAt(house, ...top)).inDock).toBe(false);
    });

    test('the edit bar stays at the bottom of the screen, centred in the room the dock leaves', async ({house}) => {
      tabletOnly();
      await edit(house);
      const bar = await box(house, '.editbar');
      const p = await box(house, '#rail');
      const size = house.page.viewportSize()!;
      expect(size.height - bar.bottom).toBeLessThanOrEqual(24);
      expect(size.height - bar.bottom).toBeGreaterThanOrEqual(16);
      expect(bar.left).toBeGreaterThan(p.right);
      const free = [p.right + 24, size.width];
      expect(Math.abs((bar.left + bar.right) / 2 - (free[0] + free[1]) / 2)).toBeLessThanOrEqual(2);
    });
  });
});

test.describe('the dock on the side, with names', () => {
  test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON, frozen: true, dock: 'side-labels'}});

  test('is the same column with each row an icon and the section’s name, as high as a button', async ({house}) => {
    tabletOnly();
    await expect(app(house)).toHaveClass(/\bdkn\b/);
    const p = await box(house, '#rail');
    expect(p.left).toBe(12);
    expect(p.width).toBeGreaterThan(64);
    const rows = await tabs(house).evaluateAll(els =>
      els.map(el => {
        const r = el.getBoundingClientRect();
        const label = el.querySelector('span')!;
        const l = label.getBoundingClientRect();
        const icon = el.querySelector('svg')!.getBoundingClientRect();
        return {
          h: r.height,
          shown: l.width > 20 && l.height > 8,
          labelAfterIcon: l.left >= icon.right,
          clipped: label.scrollWidth > label.clientWidth,
          text: label.textContent,
          name: el.getAttribute('title'),
        };
      }),
    );
    for (const row of rows) {
      expect(row.h).toBe(44);
      expect(row.shown).toBe(true);
      expect(row.labelAfterIcon).toBe(true);
      expect(row.clipped).toBe(false);
      expect(row.name).toBe(row.text);
    }
    expect(rows.map(r => r.text)).toContain('Automations');
    await expect(rail(house).getByRole('tablist')).toHaveAttribute('aria-orientation', 'vertical');
  });

  test('the open section has the dock’s selection fill and its one blue', async ({house}) => {
    tabletOnly();
    const style = (key: string) =>
      tab(house, key).evaluate(el => ({bg: getComputedStyle(el).backgroundColor, fg: getComputedStyle(el).color}));
    const open = await style('home');
    const other = await style('lights');
    expect(open.bg).not.toBe('rgba(0, 0, 0, 0)');
    expect(other.bg).toBe('rgba(0, 0, 0, 0)');
    expect(open.fg).not.toBe(other.fg);
    // the same fill and blue as the icon-only dock draws
    await house.page.evaluate(() => localStorage.setItem('home-panel-dock', 'side'));
    await house.page.reload();
    await expect(rail(house)).toBeVisible();
    expect(await style('home')).toEqual(open);
  });

  test('the page is clear of the wider column', async ({house}) => {
    tabletOnly();
    const p = await box(house, '#rail');
    const pane = await box(house, '#pane-home');
    expect(pane.left).toBeGreaterThanOrEqual(p.right + 24);
    await expect(app(house)).toHaveCSS('--dock-w', `${Math.ceil(p.width)}px`);
  });

  test('a name that is too long ends with an ellipsis and keeps its tooltip', async ({house}) => {
    tabletOnly();
    await app(house).evaluate(el => {
      el.style.setProperty('--dock-side-w-labels-min', '120px');
      el.style.setProperty('--dock-side-w-labels-max', '120px');
    });
    const p = await box(house, '#rail');
    expect(p.width).toBeLessThanOrEqual(120);
    const label = tab(house, 'auto').locator('span');
    expect(await label.evaluate(el => getComputedStyle(el).textOverflow)).toBe('ellipsis');
    expect(await label.evaluate(el => el.scrollWidth > el.clientWidth)).toBe(true);
    await expect(tab(house, 'auto')).toHaveAttribute('title', 'Automations');
  });

  test('navigates by click and by Up and Down', async ({house}) => {
    tabletOnly();
    await tab(house, 'energy').click();
    await expect(house.root().locator('#pane-energy')).toBeVisible();
    await tab(house, 'energy').focus();
    await house.page.keyboard.press('ArrowUp');
    await expect(tab(house, 'car')).toBeFocused();
    await house.page.keyboard.press('Enter');
    await expect(house.root().locator('#pane-car')).toBeVisible();
    await expect(tab(house, 'car')).toHaveAttribute('aria-selected', 'true');
  });

  test('in edit mode a row is dragged and moved by the keys, and the badge is at the row’s far end', async ({
    house,
  }) => {
    tabletOnly();
    await edit(house);
    const before = await keys(house);
    await drag(house, before[1], before[2]);
    expect(await keys(house)).toEqual([before[0], before[2], before[1], ...before.slice(3)]);
    await tab(house, before[1]).focus();
    await house.page.keyboard.press('ArrowDown');
    expect(await keys(house)).toEqual([before[0], before[2], before[3], before[1], ...before.slice(4)]);
    const row = await box(house, '#tab-lights');
    const badge = await box(house, '#tab-lights .dockrm');
    expect(badge.left).toBeGreaterThan(row.left + row.width / 2);
  });

  test('the edit bar is centred in the room beside the column', async ({house}) => {
    tabletOnly();
    await edit(house);
    await columnMeasured(house);
    const size = house.page.viewportSize()!;
    // the column's width reaches the bar in the next frame (`--dock-w`, #988)
    await expect(async () => {
      const bar = await box(house, '.editbar');
      const p = await box(house, '#rail');
      expect(bar.left).toBeGreaterThan(p.right);
      expect(Math.abs((bar.left + bar.right) / 2 - (p.right + 24 + size.width) / 2)).toBeLessThanOrEqual(2);
    }).toPass();
  });
});

test.describe('the names in French', () => {
  test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON, frozen: true, dock: 'side-labels', lang: 'fr'}});

  test('are not clipped, in the longest of them', async ({house}) => {
    tabletOnly();
    const rows = await tabs(house).evaluateAll(els =>
      els.map(el => {
        const label = el.querySelector('span')!;
        return {text: label.textContent, clipped: label.scrollWidth > label.clientWidth};
      }),
    );
    expect(rows.map(r => r.text)).toContain('Automatisations');
    for (const row of rows) expect(row.clipped, row.text ?? '').toBe(false);
  });
});

for (const dock of ['side', 'side-labels']) {
  for (const theme of ['light', 'dark'] as const) {
    for (const lang of ['en', 'fr'] as const) {
      test.describe(`axe, ${dock}, ${theme}, ${lang}`, () => {
        test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON, frozen: true, dock, theme, lang}});

        test('finds nothing serious in the panel with the dock on the side', async ({house}) => {
          tabletOnly();
          const {violations} = await new AxeBuilder({page: house.page}).include('home-panel').analyze();
          expect(
            violations
              .filter(v => v.impact === 'serious' || v.impact === 'critical')
              .map(v => `${v.id}: ${v.nodes.map(n => n.target).join(' ')}`),
          ).toEqual([]);
        });
      });
    }
  }
}

test.describe('the names in French, in edit mode', () => {
  test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON, frozen: true, dock: 'side-labels', lang: 'fr'}});

  test('the remove badge leaves the whole of every name clear, the longest included', async ({house}) => {
    tabletOnly();
    await house.root().locator('#gear').click();
    await house.root().locator('[data-edit]').click();
    await expect(house.root().locator('.editbar')).toBeVisible();
    const rows = await tabs(house).evaluateAll(els =>
      els
        .filter(el => el.hasAttribute('data-unit'))
        .map(el => {
          const label = el.querySelector('span')!;
          const text = document.createRange();
          text.selectNodeContents(label);
          const t = text.getBoundingClientRect();
          const b = el.querySelector('.dockrm')!.getBoundingClientRect();
          return {
            name: label.textContent,
            textRight: t.right,
            badgeLeft: b.left,
            clipped: label.scrollWidth > label.clientWidth,
          };
        }),
    );
    expect(rows.map(r => r.name)).toContain('Automatisations');
    for (const row of rows) {
      expect(row.textRight, row.name ?? '').toBeLessThanOrEqual(row.badgeLeft);
      expect(row.clipped, row.name ?? '').toBe(false);
    }
  });
});

test.describe('beside Home Assistant’s sidebar', () => {
  // the panel does not start at the window's left edge when Home Assistant's own sidebar is open (256 px) or collapsed (56 px)
  const offset = (house: House, px: number) =>
    house.page.evaluate(margin => {
      (document.querySelector('home-panel') as HTMLElement).style.marginLeft = `${margin}px`;
    }, px);
  const scene = (house: House) =>
    house.root().locator('#hscenes hp-scene-tiles').getByRole('button').filter({hasText: 'Movie night'});

  for (const dock of ['side', 'side-labels']) {
    test.describe(dock, () => {
      test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON, frozen: true, dock}});

      test('the column is at the panel’s left edge, not the window’s, and the page is clear of it', async ({house}) => {
        tabletOnly();
        for (const margin of [256, 56, 0]) {
          await offset(house, margin);
          await expect.poll(async () => (await box(house, '#rail')).left).toBe(margin + 12);
          const p = await box(house, '#rail');
          expect((await box(house, '#pane-home')).left).toBeGreaterThanOrEqual(p.right + 24);
        }
      });

      test('follows a change of the window’s width, which moves nothing of the panel’s left', async ({house}) => {
        tabletOnly();
        await offset(house, 256);
        await house.page.setViewportSize({width: 1100, height: 820});
        await expect.poll(async () => (await box(house, '#rail')).left).toBe(268);
      });

      test('the edit bar is centred in the room the column leaves of the panel', async ({house}) => {
        tabletOnly();
        await offset(house, 256);
        await edit(house);
        // the icons' column has one width; the named one is measured
        if (dock === 'side-labels') await columnMeasured(house);
        const p = await box(house, '#rail');
        expect(p.left).toBe(268);
        const width = house.page.viewportSize()!.width;
        // the column's width and the panel's left edge reach the bar in the next frame (`--dock-w`, `--panel-left`, #988)
        await expect(async () => {
          const bar = await box(house, '.editbar');
          expect(bar.left).toBeGreaterThan(p.right);
          expect(Math.abs((bar.left + bar.right) / 2 - (p.right + 24 + width) / 2)).toBeLessThanOrEqual(2);
        }).toPass();
      });

      test('a toast is centred in the same room and never covers the column', async ({house}) => {
        tabletOnly();
        await offset(house, 256);
        await scene(house).click();
        const toast = house.root().locator('hp-toast #toast');
        await expect(toast).toBeVisible();
        const width = house.page.viewportSize()!.width;
        // the panel's left edge reaches the toast in the next frame (`--panel-left`, #988)
        await expect(async () => {
          const p = await box(house, '#rail');
          const t = await toast.evaluate(el => {
            const r = el.getBoundingClientRect();
            return {left: r.left, right: r.right};
          });
          expect(t.left).toBeGreaterThan(p.right);
          expect(Math.abs((t.left + t.right) / 2 - (p.right + 24 + width) / 2)).toBeLessThanOrEqual(2);
        }).toPass();
      });
    });
  }

  test.describe('the bottom dock', () => {
    test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON, frozen: true}});

    test('is where it was: the dock’s place does not follow the panel', async ({house}) => {
      tabletOnly();
      const before = await box(house, '#rail');
      await offset(house, 256);
      await expect.poll(async () => (await box(house, '#pane-home')).left).toBeGreaterThan(256);
      const after = await box(house, '#rail');
      expect(after.left).toBe(before.left);
      await expect(app(house)).toHaveCSS('--panel-left', '0px');
    });
  });
});

test.describe('a very wide screen', () => {
  test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON, frozen: true, dock: 'side'}});

  test('keeps the page centred where there is room beside the column, and clear of it where there is not', async ({
    house,
  }) => {
    tabletOnly();
    await house.page.setViewportSize({width: 2600, height: 900});
    const pane = await box(house, '#pane-home');
    const p = await box(house, '#rail');
    expect(Math.abs(pane.left - (2600 - pane.right))).toBeLessThanOrEqual(1);
    expect(pane.left).toBeGreaterThan(p.right);
    await house.page.setViewportSize({width: 1500, height: 900});
    expect((await box(house, '#pane-home')).left).toBeGreaterThanOrEqual((await box(house, '#rail')).right + 24);
  });
});

test.describe('the phone', () => {
  for (const dock of ['side', 'side-labels']) {
    test.describe(dock, () => {
      test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON, frozen: true, dock}});

      test(`keeps its bottom bar with \`${dock}\` stored, and the stored choice stays for a tablet`, async ({
        house,
      }) => {
        phoneOnly();
        await expect(app(house)).not.toHaveClass(/\bdks\b|\bdkn\b/);
        const p = await box(house, '#rail');
        const size = house.page.viewportSize()!;
        expect(p.width).toBeGreaterThan(size.width - 40);
        expect(Math.round(size.height - p.bottom)).toBe(12);
        await expect(rail(house).getByRole('tablist')).toHaveAttribute('aria-orientation', 'horizontal');
        expect(await stored(house, 'home-panel-dock')).toBe(dock);
        // the swipe between sections is unchanged
        const pane = (await house.root().locator('#pane-home').boundingBox())!;
        await house.page.mouse.move(pane.x + pane.width - 2, 420);
        await house.page.mouse.down();
        await house.page.mouse.move(pane.x + pane.width - 122, 420, {steps: 10});
        await house.page.mouse.up();
        await expect(tab(house, 'lights')).toHaveAttribute('aria-selected', 'true');
      });
    });
  }

  test.describe('and the page keeps the phone’s clear', () => {
    test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON, frozen: true, dock: 'side'}});

    test('no inset on the left', async ({house}) => {
      phoneOnly();
      const pane = await box(house, '#pane-home');
      expect(pane.left).toBeLessThanOrEqual(20);
    });
  });
});

test.describe('Material keeps its rail', () => {
  test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON, design: 'material', dock: 'side-labels'}});

  test('whatever is stored for the dock', async ({house}) => {
    tabletOnly();
    await expect(app(house)).not.toHaveClass(/\bdk\b|\bdks\b|\bdkn\b/);
    await expect(rail(house).getByRole('tablist')).toHaveAttribute('aria-orientation', 'vertical');
  });
});

test.describe('the wide layout measures the pane', () => {
  const wide = (house: House) => app(house).evaluate(el => el.classList.contains('wide'));
  const panelWidth = (house: House, px: number) =>
    house.page.evaluate(width => {
      (document.querySelector('home-panel') as HTMLElement).style.width = `${width}px`;
    }, px);

  test.describe('with the dock at the bottom', () => {
    test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON, frozen: true}});

    test('a panel of 1600 px is wide', async ({house}) => {
      tabletOnly();
      await house.page.setViewportSize(VIEWPORTS.wide);
      await expect.poll(() => wide(house)).toBe(true); // the panel measures itself after the resize, as the next test waits for
    });
  });

  test.describe('with the dock on the side', () => {
    test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON, frozen: true, dock: 'side'}});

    test('the column’s width is taken before the 1500 px, and the hysteresis still holds', async ({house}) => {
      tabletOnly();
      await house.page.setViewportSize(VIEWPORTS.wide);
      // the column, the edge and the air are 100 px: a panel of 1600 px is 1500 of pane, wide
      await expect.poll(() => wide(house)).toBe(true);
      // the pane leaves the wide layout under 1480 px, so the panel does under 1580
      await panelWidth(house, 1582);
      expect(await wide(house)).toBe(true);
      await panelWidth(house, 1572);
      await expect.poll(() => wide(house)).toBe(false);
      // and enters it again at 1500 px of pane: a panel of 1590 px is not enough, 1600 px is
      await panelWidth(house, 1590);
      expect(await wide(house)).toBe(false);
      await panelWidth(house, 1600);
      await expect.poll(() => wide(house)).toBe(true);
    });

    test('a panel that loads at 1590 px is not wide: the first answer is about the pane', async ({house}) => {
      tabletOnly();
      await house.page.setViewportSize({width: 1590, height: VIEWPORTS.wide.height});
      await house.page.reload();
      await expect(rail(house)).toBeVisible();
      expect(await wide(house)).toBe(false);
    });
  });
});

test.describe('the Navigation choice in the settings', () => {
  test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON, frozen: true}});
  const popup = (house: House) => house.root().locator('hp-settings-popup');
  const option = (house: House, value: string) => popup(house).locator(`[data-dock-set="${value}"]`);

  test('is under Appearance with its three options, At the bottom chosen', async ({house}) => {
    tabletOnly();
    await openSubmenu(house, 'appearance');
    const group = popup(house).getByRole('group', {name: 'Navigation'});
    await expect(group).toBeVisible();
    await expect(group.getByRole('button')).toHaveText(['At the bottom', 'On the side', 'On the side, with names']);
    await expect(option(house, 'bottom')).toHaveAttribute('aria-pressed', 'true');
    await expect(option(house, 'side')).toHaveAttribute('aria-pressed', 'false');
  });

  test('a choice moves the dock at once and is kept for this screen', async ({house}) => {
    tabletOnly();
    await openSubmenu(house, 'appearance');
    await option(house, 'side').dispatchEvent('click');
    await expect(app(house)).toHaveClass(/\bdks\b/);
    expect(await stored(house, 'home-panel-dock')).toBe('side');
    await expect(option(house, 'side')).toHaveAttribute('aria-pressed', 'true');
    await option(house, 'side-labels').dispatchEvent('click');
    await expect(app(house)).toHaveClass(/\bdkn\b/);
    expect(await stored(house, 'home-panel-dock')).toBe('side-labels');
    const p = await box(house, '#rail');
    expect(p.left).toBe(12);
    await option(house, 'bottom').dispatchEvent('click');
    await expect(app(house)).not.toHaveClass(/\bdks\b|\bdkn\b/);
    expect((await box(house, '#rail')).bottom).toBeGreaterThan(700);
    await house.page.reload();
    await expect(rail(house)).toBeVisible();
    expect(await stored(house, 'home-panel-dock')).toBe('bottom');
  });

  test('a stored choice comes back after a reload', async ({house}) => {
    tabletOnly();
    await house.page.evaluate(() => localStorage.setItem('home-panel-dock', 'side'));
    await house.page.reload();
    await expect(rail(house)).toBeVisible();
    await expect(app(house)).toHaveClass(/\bdks\b/);
    await openSubmenu(house, 'appearance');
    await expect(option(house, 'side')).toHaveAttribute('aria-pressed', 'true');
  });

  test('is not drawn on a phone, which keeps its bar', async ({house}) => {
    phoneOnly();
    await openSubmenu(house, 'appearance');
    await expect(popup(house).locator('[data-dock-set]')).toHaveCount(0);
  });

  test.describe('under Material', () => {
    test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON, design: 'material'}});

    test('is not drawn: Material keeps its rail', async ({house}) => {
      tabletOnly();
      await openSubmenu(house, 'appearance');
      await expect(popup(house).locator('[data-dock-set]')).toHaveCount(0);
    });
  });

  test.describe('in French', () => {
    test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON, frozen: true, lang: 'fr'}});

    test('the choice is named in Québec French', async ({house}) => {
      tabletOnly();
      await openSubmenu(house, 'appearance');
      const group = popup(house).getByRole('group', {name: 'Navigation'});
      await expect(group.getByRole('button')).toHaveText(['En bas', 'Sur le côté', 'Sur le côté, avec les noms']);
    });
  });
});
