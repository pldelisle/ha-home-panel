// The dock (spec 30 ticket A8, ADR 0043): under Liquid Glass the navigation is a floating pill of round, icon-only buttons, centred at the bottom of a tablet and across a
// phone's screen. It is the rail's `<nav>` and tablist, so the tabs' roles and keys are a11y.spec.ts's; this spec drives what the dock adds, as a person does (the buttons, the
// keyboard, the scroll) and reads back boxes, roles and colours: its sizes, its names and tooltips, the open one's fill, blue and glow, every button at once where the screen has room (it scrolls on a narrower one),
// the scroll edge that fades the page out under it,
// the room above it and the sheet over it, the tablet dock's More, the retired sidebar setting, the one blur, and what is not the dock (Material's rail and bar).
import {test, expect, tabletOnly, phoneOnly, fontsLoaded, type House} from './fixtures';
import {AFTERNOON, FULL_CFG, TABLET_TABS} from './houses';
import {openRoom, openRoomFromDock} from './rooms-nav';

test.beforeEach(({house}) => fontsLoaded(house));

const rail = (house: House) => house.root().locator('#rail');
const buttons = (house: House) => rail(house).locator('.rtab:visible');
/** the dock's pill and its tablist, as the screen has them */
const pill = (house: House) =>
  rail(house).evaluate(el => {
    const r = el.getBoundingClientRect();
    const style = getComputedStyle(el);
    return {
      left: r.left,
      right: r.right,
      top: r.top,
      bottom: r.bottom,
      width: r.width,
      height: r.height,
      position: style.position,
      radius: style.borderTopLeftRadius,
      backdrop: style.backdropFilter,
      overflow: style.overflow,
    };
  });
/** each visible button of the dock with the boxes of its icon and its name, and whether the name is cut (an ellipsis, or more text than the box shows) */
const barBoxes = (house: House) =>
  buttons(house).evaluateAll(els =>
    els.map(e => {
      const b = e.getBoundingClientRect();
      const icon = e.querySelector('svg')!.getBoundingClientRect();
      const span = e.querySelector('span')!;
      const label = span.getBoundingClientRect();
      return {
        text: span.textContent.trim(),
        left: b.left,
        right: b.right,
        bottom: b.bottom,
        height: b.height,
        iconBottom: icon.bottom,
        labelTop: label.top,
        labelLeft: label.left,
        labelRight: label.right,
        labelBottom: label.bottom,
        labelWidth: label.width,
        clipped: span.scrollWidth > span.clientWidth,
      };
    }),
  );
/** a custom property of the frame resolved as a colour or a shadow, by letting the browser compute it on a probe */
const resolved = (house: House, property: 'color' | 'background-color' | 'box-shadow', value: string) =>
  house
    .root()
    .locator('#app')
    .evaluate(
      (app, [property, value]) => {
        const probe = document.createElement('i');
        probe.style.setProperty(property, value);
        app.append(probe);
        const out = getComputedStyle(probe).getPropertyValue(property);
        probe.remove();
        return out;
      },
      [property, value] as const,
    );
const styleOf = (house: House, selector: string, property: string) =>
  house
    .root()
    .locator(selector)
    .first()
    .evaluate((el, property) => getComputedStyle(el).getPropertyValue(property), property);
/** the topmost element at a point of the screen, through the shadow roots: what a finger would land on */
const topAt = (house: House, x: number, y: number) =>
  house.root().evaluate(
    (host, [x, y]) => {
      let top: Element | null = host.shadowRoot!.elementFromPoint(x, y);
      for (;;) {
        const inner: Element | null | undefined = top?.shadowRoot?.elementFromPoint(x, y);
        if (!inner || inner === top) break;
        top = inner;
      }
      return {inDock: !!top?.closest('#rail'), name: top?.localName ?? null};
    },
    [x, y] as const,
  );

test.describe('the dock on the tablet', () => {
  test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON, frozen: true}});

  test('is a floating glass pill at the bottom, centred, 64 px high, drawn from the rail’s own nav', async ({
    house,
  }) => {
    tabletOnly();
    await expect(rail(house)).toHaveJSProperty('localName', 'nav');
    await expect(rail(house).getByRole('tablist')).toHaveAttribute('aria-orientation', 'horizontal');
    const p = await pill(house);
    expect(p.position).toBe('fixed');
    expect(p.height).toBe(64);
    // 20 px above the bottom edge, centred on the screen, the corners as round as the pill is high
    expect(Math.round(820 - p.bottom)).toBe(20);
    expect(Math.abs((p.left + p.right) / 2 - 590)).toBeLessThanOrEqual(1);
    expect(parseFloat(p.radius)).toBeGreaterThanOrEqual(32);
    // glass: one live blur, and the fill is the recipe's translucent one
    expect(p.backdrop).not.toBe('none');
    expect(await styleOf(house, '#rail', 'background-color')).not.toBe('rgb(255, 255, 255)');
  });

  test('holds round 50 px buttons with a 24 px icon and no drawn label, each with its name and its tooltip', async ({
    house,
  }) => {
    tabletOnly();
    const boxes = await buttons(house).evaluateAll(els =>
      els.map(e => {
        const b = e.getBoundingClientRect();
        const icon = e.querySelector('svg')!.getBoundingClientRect();
        const label = e.querySelector('span')!.getBoundingClientRect();
        return {
          w: b.width,
          h: b.height,
          icon: icon.width,
          label: Math.max(label.width, label.height),
          r: getComputedStyle(e).borderTopLeftRadius,
        };
      }),
    );
    expect(boxes.length).toBeGreaterThanOrEqual(9);
    for (const b of boxes) {
      expect(b).toEqual({w: 50, h: 50, icon: 24, label: 1, r: '50%'});
    }
    // the name is the text a screen reader reads, and the tooltip says it too
    for (const [name, key] of [
      ['Home', 'home'],
      ['Lights', 'lights'],
      ['Automations', 'auto'],
    ] as const) {
      const tab = house.root().getByRole('tab', {name, exact: true});
      await expect(tab).toHaveAttribute('data-tab', key);
      await expect(tab).toHaveAttribute('title', name);
    }
  });

  test('draws the open one with the selection fill, the one blue on its icon and a glow, whichever section it is', async ({
    house,
  }) => {
    tabletOnly();
    const fill = await resolved(house, 'background-color', 'var(--nav-sel-bg)');
    const blue = await resolved(house, 'color', 'var(--nav-sel-fg)');
    const glow = await resolved(house, 'box-shadow', 'var(--dock-glow)');
    expect(glow).toContain('rgba(80, 140, 230, 0.45)');
    for (const key of ['home', 'lights', 'climate'] as const) {
      await house.tab(key);
      const open = `#rail [data-tab="${key}"]`;
      await expect(house.root().locator(open)).toHaveAttribute('aria-selected', 'true');
      expect(await styleOf(house, open, 'background-color'), `${key}: the fill`).toBe(fill);
      expect(await styleOf(house, `${open} svg`, 'color'), `${key}: the icon`).toBe(blue);
      expect(await styleOf(house, open, 'box-shadow'), `${key}: the glow`).toBe(glow);
    }
    // the others are grey and unlit, the same for every section: no section colours the dock
    const others = house.root().locator('#rail .rtab[aria-selected="false"]:visible');
    const colours = new Set(await others.evaluateAll(els => els.map(e => getComputedStyle(e).color)));
    expect([...colours]).toHaveLength(1);
    expect(await others.evaluateAll(els => els.map(e => getComputedStyle(e).boxShadow))).toEqual(
      Array(await others.count()).fill('none'),
    );
  });

  test('shows every section the house has in the registry’s order, Home first, all of them at once when the screen has room', async ({
    house,
  }) => {
    tabletOnly();
    expect(await buttons(house).evaluateAll(els => els.map(e => (e as HTMLElement).dataset.tab ?? e.id))).toEqual([
      ...TABLET_TABS,
      'moretab',
    ]);
    // the strip still scrolls on a screen too narrow for every button, but a tablet's has room: nothing is cut, the last one (More) is whole
    const strip = rail(house).locator('.rtabs');
    expect(await strip.evaluate(e => getComputedStyle(e).overflowX)).toBe('auto');
    const [scroll, client] = await strip.evaluate(e => [e.scrollWidth, e.clientWidth]);
    expect(scroll).toBe(client);
    const rect = (await rail(house).boundingBox())!;
    const box = (await house.root().locator('#rail #moretab').boundingBox())!;
    expect(box.x + box.width).toBeLessThanOrEqual(rect.x + rect.width);
    // and the pill keeps its margin from the screen's edges
    const p = await pill(house);
    expect(p.left).toBeGreaterThanOrEqual(20);
    expect(house.page.viewportSize()!.width - p.right).toBeGreaterThanOrEqual(20);
  });

  test('scrolls sideways on a screen too narrow for every button, and the last one is reached by scrolling', async ({
    house,
  }) => {
    tabletOnly();
    // the narrowest tablet layout at the largest text size: eleven buttons of 75 px do not fit in 740 px
    await house.page.setViewportSize({width: 740, height: 820});
    await house.page.evaluate(
      () => (localStorage.setItem('home-panel-scope', 'device'), localStorage.setItem('home-panel-text', 'larger')),
    );
    await house.page.reload();
    const strip = rail(house).locator('.rtabs');
    await expect.poll(() => strip.evaluate(e => e.scrollWidth > e.clientWidth)).toBe(true);
    const last = house.root().locator('#rail #moretab');
    await last.scrollIntoViewIfNeeded();
    const [box, rect] = [(await last.boundingBox())!, (await rail(house).boundingBox())!];
    expect(box.x + box.width).toBeLessThanOrEqual(rect.x + rect.width);
  });

  test('brings the open section into view when the panel starts on one past the eighth button', async ({house}) => {
    tabletOnly();
    await house.page.evaluate(() => localStorage.setItem('home-panel-tab', 'auto'));
    await house.page.reload();
    await expect(house.root().locator('#pane-auto')).toBeVisible();
    const open = house.root().locator('#rail [data-tab="auto"]');
    await expect(open).toHaveAttribute('aria-selected', 'true');
    await expect
      .poll(async () => {
        const [b, r] = [await open.boundingBox(), await rail(house).boundingBox()];
        return b!.x >= r!.x && b!.x + b!.width <= r!.x + r!.width;
      })
      .toBe(true);
  });

  test('keeps the panes clear of the dock and the safe area, and a message above it', async ({house}) => {
    tabletOnly();
    const p = await pill(house);
    await house.page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    // the page ends above the dock: the last pane's last pixel is over the pill's top edge
    const end = await house
      .root()
      .locator('#pane-home')
      .evaluate(e => e.getBoundingClientRect().bottom);
    expect(end).toBeLessThanOrEqual(p.top);
    // and the room is the token: the dock, the space under it, a little air
    expect(await styleOf(house, '.wrap', 'padding-bottom')).toBe('108px');
  });

  test('fades out what scrolls behind it: a band of the wallpaper under the pill that catches no touch', async ({
    house,
  }) => {
    tabletOnly();
    const p = await pill(house);
    const band = await house
      .root()
      .locator('.wrap')
      .evaluate(e => {
        const s = getComputedStyle(e, '::after');
        return {
          position: s.position,
          bottom: s.bottom,
          height: parseFloat(s.height),
          z: s.zIndex,
          events: s.pointerEvents,
          mask: s.maskImage,
        };
      });
    expect(band.position).toBe('fixed');
    expect(band.bottom).toBe('0px');
    expect(band.events).toBe('none');
    // under the pill and over the page, and it reaches above the pill's top edge
    expect(Number(band.z)).toBeLessThan(12);
    expect(house.page.viewportSize()!.height - band.height).toBeLessThan(p.top);
    expect(band.mask).toContain('linear-gradient');
    // a finger over the pill still lands on the dock
    expect((await topAt(house, p.left + p.width / 2, p.top + p.height / 2)).inDock).toBe(true);
  });

  test('is under a sheet: the sheet covers it, whatever the dock draws', async ({house}) => {
    tabletOnly();
    const p = await pill(house);
    const centre = [(p.left + p.right) / 2, (p.top + p.bottom) / 2] as const;
    expect((await topAt(house, ...centre)).inDock).toBe(true);
    // the library: from the gear, edit mode, then the edit bar's Add
    await house.root().locator('#gear').click();
    await house.root().locator('[data-edit]').click();
    await house.root().locator('.editadd').click();
    await expect(house.root().locator('hp-library-sheet .sheet')).toBeVisible();
    expect((await topAt(house, ...centre)).inDock).toBe(false);
  });

  test('blurs once: the pill carries the blur, and nothing inside it draws another', async ({house}) => {
    tabletOnly();
    expect((await pill(house)).backdrop).not.toBe('none');
    const nested = await rail(house)
      .locator('*')
      .evaluateAll(els =>
        els.filter(e => getComputedStyle(e).backdropFilter !== 'none').map(e => `${e.localName}.${e.className}`),
      );
    expect(nested).toEqual([]);
  });

  // Light and Off take the blur away from the pill (the content layer's tokens): Light draws the pre-blurred copy of the wallpaper under the fill, Off the solid card
  for (const blur of ['light', 'off'] as const)
    test.describe(`under the ${blur} blur`, () => {
      test.use({
        houseOpts: {
          cfg: {...FULL_CFG, house_image: {day: '/wallpapers/house-day.svg', night: '/wallpapers/house-night.svg'}},
          time: AFTERNOON,
          frozen: true,
        },
      });

      test('blurs once: the pill filters nothing, and nothing inside it does either', async ({house}) => {
        tabletOnly();
        await house.page.evaluate(
          b => (localStorage.setItem('home-panel-scope', 'device'), localStorage.setItem('home-panel-blur', b)),
          blur,
        );
        await house.page.reload();
        await expect(house.root().locator('#app')).toHaveAttribute('data-blur', blur);
        if (blur === 'light') await expect(house.root().locator('#app')).toHaveCSS('--hp-frost-img', /^url\("blob:/);
        expect((await pill(house)).backdrop).toBe('none');
        const image = await styleOf(house, '#rail', 'background-image');
        if (blur === 'light') expect(image).toContain('blob:');
        else expect(image).toBe('none');
        const nested = await rail(house)
          .locator('*')
          .evaluateAll(els => els.filter(e => getComputedStyle(e).backdropFilter !== 'none').length);
        expect(nested).toBe(0);
      });
    });

  test('walks sideways with the arrow keys', async ({house}) => {
    tabletOnly();
    await house.root().locator('#rail .rtab[tabindex="0"]').focus();
    await expect(house.root().locator('#rail [data-tab="home"]')).toBeFocused();
    await house.page.keyboard.press('ArrowRight');
    await expect(house.root().locator('#rail [data-tab="lights"]')).toBeFocused();
    await house.page.keyboard.press('ArrowLeft');
    await expect(house.root().locator('#rail [data-tab="home"]')).toBeFocused();
    // the focus ring is drawn on the button, inside the pill
    expect(await styleOf(house, '#rail [data-tab="home"]', 'outline-style')).toBe('solid');
    // Enter selects, and the dock keeps the focus on the button
    await house.page.keyboard.press('ArrowRight');
    await house.page.keyboard.press('Enter');
    await expect(house.root().locator('#pane-lights')).toBeVisible();
    await expect(house.root().locator('#rail [data-tab="lights"]')).toBeFocused();
  });
});

test.describe('the tablet dock’s More (ADR 0074)', () => {
  test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON, frozen: true}});

  test('shows the More page in place of the view, every section after Home and the rooms, and a row opens the room', async ({
    house,
  }) => {
    tabletOnly();
    const entry = house.root().locator('#rail #moretab');
    await expect(entry).toHaveAccessibleName('More');
    await expect(entry).toHaveAttribute('role', 'tab');
    await expect(entry).not.toHaveAttribute('aria-haspopup');
    await expect(entry).toHaveAttribute('aria-selected', 'false');
    await entry.click();
    const page = house.root().locator('#pane-more');
    await expect(page).toBeVisible();
    await expect(page).toHaveAccessibleName('More');
    await expect(entry).toHaveAttribute('aria-selected', 'true');
    await expect(house.root().locator('#rail .rtab[aria-selected="true"]')).toHaveCount(1);
    // no sheet: nothing over the page, the dock still drawn
    await expect(house.root().locator('hp-sheet[open]')).toHaveCount(0);
    const tiles = page.locator('#morelist hp-stat-tile');
    await expect(tiles.first().locator('button')).toBeVisible();
    const keys = await tiles.evaluateAll(els => els.map(e => e.getAttribute('key')));
    expect(keys).not.toContain('home');
    expect(keys).toContain('lights');
    await expect(page.locator('hp-more-page .arow b')).toHaveText([
      'Bedroom',
      'Garage',
      'Kitchen',
      'Living room',
      'Office',
    ]);
    // the page is no remembered tab (ADR 0069): the setting never names it
    expect(await house.page.evaluate(() => localStorage.getItem('home-panel-tab'))).not.toBe('more');
    await page.locator('hp-more-page .arow[data-room="office"]').click();
    await expect(house.root().locator('#pane-room')).toBeVisible();
    await expect(house.root().locator('#pane-room hp-header-bar h1')).toHaveText('Office');
    await expect(page).toBeHidden();
    // the dock has no button for a room: More, the way to the rooms, stays the selected one, and no section is
    await expect(entry).toHaveAttribute('aria-selected', 'true');
    await expect(house.root().locator('#rail .rtab[aria-selected="true"]')).toHaveCount(1);
    expect(await house.page.evaluate(() => localStorage.getItem('home-panel-tab'))).toBe('room:office');
  });

  test('a section’s tile shows the section, and its own dock button is the selected one', async ({house}) => {
    tabletOnly();
    await house.root().locator('#rail #moretab').click();
    await house.root().locator('#morelist hp-stat-tile[key="energy"] button').click();
    await expect(house.root().locator('#pane-energy')).toBeVisible();
    await expect(house.root().locator('#pane-more')).toBeHidden();
    await expect(house.root().locator('#rail [data-tab="energy"]')).toHaveAttribute('aria-selected', 'true');
    await expect(house.root().locator('#rail #moretab')).toHaveAttribute('aria-selected', 'false');
    // no Back on a tablet: the section has its own button in the dock
    await expect(house.root().locator('#moreback')).toHaveCount(0);
  });

  test('from a room it opened, More again shows the page, and a dock button leaves it', async ({house}) => {
    tabletOnly();
    await openRoomFromDock(house, 'kitchen');
    const entry = house.root().locator('#rail #moretab');
    await expect(entry).toHaveAttribute('aria-selected', 'true');
    await entry.click();
    await expect(house.root().locator('#pane-more')).toBeVisible();
    await expect(house.root().locator('#pane-room')).toBeHidden();
    await house.root().locator('#rail [data-tab="lights"]').click();
    await expect(house.root().locator('#pane-lights')).toBeVisible();
    await expect(house.root().locator('#pane-more')).toBeHidden();
    await expect(entry).toHaveAttribute('aria-selected', 'false');
  });

  test('is one tab stop of the dock: the keyboard walks to it after the sections', async ({house}) => {
    tabletOnly();
    await house.root().locator('#rail [data-tab="auto"]').focus();
    await house.page.keyboard.press('ArrowRight');
    await expect(house.root().locator('#rail #moretab')).toBeFocused();
    await house.page.keyboard.press('ArrowRight');
    await expect(house.root().locator('#rail [data-tab="home"]')).toBeFocused();
  });

  test('a room is also reached from Home’s room cards, two taps from any other section', async ({house}) => {
    tabletOnly();
    await house.tab('climate');
    await openRoom(house, 'living_room');
    await expect(house.root().locator('#pane-room hp-header-bar h1')).toHaveText('Living room');
  });

  test('the phone’s More page lists the rooms too', async ({house}) => {
    phoneOnly();
    await house.root().locator('#moretab').click();
    await expect(house.root().locator('hp-more-page .arow[data-room="office"]')).toBeVisible();
  });
});

test.describe('a house with few sections', () => {
  test.use({houseOpts: {house: 'bare'}});

  test('does not scroll a dock that fits the screen', async ({house}) => {
    tabletOnly();
    const count = await buttons(house).count();
    const [scroll, client] = await rail(house)
      .locator('.rtabs')
      .evaluate(e => [e.scrollWidth, e.clientWidth]);
    expect(scroll).toBe(client);
    expect(count).toBeGreaterThanOrEqual(3);
  });
});

test.describe('the dock on the phone', () => {
  test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON, frozen: true}});

  test('runs across the screen, 62 px high, with the four sections of the bar and More, each named under its icon', async ({
    house,
  }) => {
    phoneOnly();
    const p = await pill(house);
    expect(p.position).toBe('fixed');
    expect(p.height).toBe(62);
    expect(p.left).toBe(14);
    expect(393 - p.right).toBe(14);
    expect(await buttons(house).evaluateAll(els => els.map(e => (e as HTMLElement).dataset.tab ?? e.id))).toEqual([
      'home',
      'lights',
      'climate',
      'car',
      'moretab',
    ]);
    for (const name of ['Home', 'Lights', 'Climate', 'Car', 'More']) {
      await expect(house.root().getByRole('tab', {name, exact: true})).toHaveAttribute('title', name);
    }
    // the name is drawn under the icon, inside the button, as an iPhone tab bar has it
    const boxes = await barBoxes(house);
    expect(boxes.map(b => b.text)).toEqual(['Home', 'Lights', 'Climate', 'Car', 'More']);
    for (const b of boxes) {
      expect(b.iconBottom).toBeLessThanOrEqual(b.labelTop);
      expect(b.labelWidth).toBeGreaterThan(10);
      expect(b.labelLeft).toBeGreaterThanOrEqual(b.left);
      expect(b.labelRight).toBeLessThanOrEqual(b.right);
      expect(b.labelBottom).toBeLessThanOrEqual(b.bottom);
      expect(b.height).toBe(50);
      expect(b.clipped).toBe(false);
    }
    // the open one is lit, and its section is the one that shows
    await expect(house.root().locator('#rail [data-tab="home"]')).toHaveAttribute('aria-selected', 'true');
    expect(await styleOf(house, '#rail [data-tab="home"]', 'box-shadow')).toContain('rgba(80, 140, 230, 0.45)');
  });

  test("keeps the page clear of it, More's page too (it is a page, and no sheet covers the dock)", async ({house}) => {
    phoneOnly();
    const p = await pill(house);
    await house.page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    const end = await house
      .root()
      .locator('#pane-home')
      .evaluate(e => e.getBoundingClientRect().bottom);
    expect(end).toBeLessThanOrEqual(p.top);
    await house.root().locator('#moretab').click();
    await expect(house.root().locator('#pane-more')).toBeVisible();
    await house.page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    const more = await house
      .root()
      .locator('#pane-more')
      .evaluate(e => e.getBoundingClientRect().bottom);
    expect(more).toBeLessThanOrEqual(p.top);
    expect((await topAt(house, (p.left + p.right) / 2, (p.top + p.bottom) / 2)).inDock).toBe(true);
  });
});

test.describe('the names on the phone bar at the largest text size', () => {
  for (const lang of ['en', 'fr'] as const) {
    test.describe(`in ${lang === 'en' ? 'English' : 'French'}`, () => {
      test.use({houseOpts: {cfg: FULL_CFG, lang, time: AFTERNOON, frozen: true}});

      test('every name shows whole and the bar still fits 393 px', async ({house}) => {
        phoneOnly();
        await house.page.evaluate(
          () => (localStorage.setItem('home-panel-scope', 'device'), localStorage.setItem('home-panel-text', 'larger')),
        );
        await house.page.reload();
        await expect.poll(async () => (await pill(house)).height).toBeGreaterThan(70);
        const p = await pill(house);
        expect(p.left).toBeGreaterThanOrEqual(0);
        expect(p.right).toBeLessThanOrEqual(393);
        const boxes = await barBoxes(house);
        expect(boxes).toHaveLength(5);
        for (const b of boxes) {
          expect(b.clipped, b.text).toBe(false);
          expect(b.labelLeft, b.text).toBeGreaterThanOrEqual(b.left);
          expect(b.labelRight, b.text).toBeLessThanOrEqual(b.right);
          expect(b.labelBottom, b.text).toBeLessThanOrEqual(b.bottom);
        }
        const widths = boxes.map(b => b.right - b.left);
        expect(boxes[4].right).toBeLessThanOrEqual(p.right);
        expect(Math.min(...widths)).toBeGreaterThan(40);
      });
    });
  }
});

test.describe('a section whose name is long on the phone bar', () => {
  test.use({
    houseOpts: {
      cfg: FULL_CFG,
      time: AFTERNOON,
      frozen: true,
      sysdata: {home_panel: {dock: {order: ['lights', 'climate', 'auto']}}},
    },
  });

  test('wears its short name, and keeps its whole name for the tooltip and a screen reader', async ({house}) => {
    phoneOnly();
    const tab = house.root().locator('#rail [data-tab="auto"]');
    await expect(tab).toBeVisible();
    await expect(tab.locator('span')).toHaveText('Routines');
    await expect(tab).toHaveAttribute('title', 'Automations');
    await expect(house.root().getByRole('tab', {name: 'Automations', exact: true})).toBeVisible();
    for (const b of await barBoxes(house)) expect(b.clipped, b.text).toBe(false);
  });
});

test.describe('the dock in French', () => {
  test.use({houseOpts: {cfg: FULL_CFG, lang: 'fr', time: AFTERNOON, frozen: true}});

  test('names and tooltips every button in French, and Plus, the More page, in French too', async ({house}) => {
    for (const name of ['Maison', 'Lumières', 'Climat']) {
      await expect(house.root().getByRole('tab', {name, exact: true})).toHaveAttribute('title', name);
    }
    await expect(house.root().getByRole('tab', {name: 'Plus', exact: true})).toHaveAttribute('title', 'Plus');
    await house.root().locator('#rail #moretab').click();
    await expect(house.root().locator('hp-more-page').getByText('Toutes les sections')).toBeVisible();
    await expect(house.root().locator('hp-more-page').getByText('Pièces', {exact: true})).toBeVisible();
  });
});

test.describe('the retired sidebar setting', () => {
  test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON, frozen: true}});

  test('is ignored and left as it was: no toggle, the dock as ever, the key untouched', async ({house}) => {
    await house.page.evaluate(() => localStorage.setItem('home-panel-sidebar', 'open'));
    await house.page.reload();
    await expect(rail(house).locator('.rside, .rhead')).toHaveCount(0);
    await expect(house.root().locator('#app')).not.toHaveClass(/\bsbo\b/);
    if (!test.info().project.name.startsWith('phone')) expect((await pill(house)).height).toBe(64);
    await house.tab('lights');
    expect(await house.page.evaluate(() => localStorage.getItem('home-panel-sidebar'))).toBe('open');
  });
});

test.describe('the dock with the glass look off', () => {
  test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON, frozen: true}});

  test('is the solid card: no blur, the card colour', async ({house}) => {
    await house.page.evaluate(
      () => (localStorage.setItem('home-panel-scope', 'device'), localStorage.setItem('home-panel-glass', 'none')),
    );
    await house.page.reload();
    await expect(house.root().locator('#app')).not.toHaveClass(/\bgl\b/);
    await expect(house.root().locator('#app')).toHaveClass(/\bdk\b/);
    const p = await pill(house);
    expect(p.backdrop).toBe('none');
    expect(await styleOf(house, '#rail', 'background-color')).toBe('rgb(255, 255, 255)');
    expect(p.position).toBe('fixed');
  });
});

test.describe('the dock with large text', () => {
  test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON, frozen: true}});

  test('grows with the text size, up to one and a half times', async ({house}) => {
    await house.page.evaluate(
      () => (localStorage.setItem('home-panel-scope', 'device'), localStorage.setItem('home-panel-text', 'larger')),
    );
    await house.page.reload();
    await expect.poll(async () => (await pill(house)).height).toBeGreaterThan(70);
    const [button] = await buttons(house).evaluateAll(els => els.map(e => e.getBoundingClientRect().width));
    expect(button).toBeGreaterThan(55);
    expect(button).toBeLessThanOrEqual(75);
  });
});

test.describe('what is not the dock', () => {
  test.use({houseOpts: {cfg: FULL_CFG, design: 'material', time: AFTERNOON, frozen: true}});

  test('Material keeps its rail and its bar: labels showing, no More on the tablet, no dock', async ({house}) => {
    await expect(house.root().locator('#app')).not.toHaveClass(/\bdk\b/);
    if (!test.info().project.name.startsWith('phone'))
      await expect(house.root().locator('#rail #moretab')).toBeHidden();
    const label = house.root().locator('#rail [data-tab="lights"] span');
    expect((await label.boundingBox())!.width).toBeGreaterThan(10);
    if (test.info().project.name.startsWith('phone')) {
      expect((await rail(house).boundingBox())!.width).toBe(393);
    } else {
      expect((await rail(house).boundingBox())!.width).toBe(96);
      await expect(house.root().locator('#rail .rtabs')).toHaveCSS('display', 'contents');
    }
  });
});
