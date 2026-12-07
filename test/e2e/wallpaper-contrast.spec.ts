// Contrast over the wallpaper (spec 30, "Testing Decisions"; ADR 0042): a surface that shows the wallpaper through it has the contrast of what is
// behind it, which axe cannot read, so this measures the pixels. Every pane is drawn over a plain white and a plain black picture (the lightest
// and the darkest wallpaper there can be, test/e2e/wallpapers/), in light and in dark, under Live, Light and Off, on the tablet and on the phone. "Every pane" is
// the tabs of the dock or bar, on a phone the ones More lists too, and a room's own view; the sheets and popups over them (the rooms or More sheet, the settings
// popup and its Glass submenu, a light's sheet) and the idle clock are measured as well. The text is taken out of the
// page (made transparent), the page is photographed, and each text's own box is read for the colour that was behind it; the text's colour, over
// that, must hold 4.5:1, or 3:1 for a large figure (24 px, or 18.66 px in bold). A text's contrast is its tenth-percentile pixel, so a corner of a
// rounded chip or a hairline under it does not decide it, and a text that is half over a bad ground does.
// Arranging (spec 40, epic #688) is measured the same way: the edit mode of every page that can be arranged (the bar, the dock with its + button and Hidden sections row, the tiles'
// round buttons), the library, a custom page empty, in edit mode and filled, the page's editor and menu, the item's menu, the Removed note and the confirmations, the dock on the
// side with and without its names, and the Settings popup's Appearance submenu that chooses it.
// Not measured: text drawn inside a chart's SVG (the chart's own colours are tested with the chart), a disabled control and decoration hidden from
// screen readers (WCAG exempts both) and text that is not on screen.
import {test, expect, eachShownTab, isPhone, type House} from './fixtures';
import {AFTERNOON, PINS_CFG, PHONE_TABS} from './houses';
import {openOfficeSheet} from './lights';
import {goIdle} from './idle';
import {openFrontDoor, openPopup, pill, stopCharging} from './live';
import {openRoom} from './rooms-nav';
import {openSettings, openSubmenu} from './settings-controls';

const PICTURES = {lightest: '/wallpapers/lightest.svg', darkest: '/wallpapers/darkest.svg'};
type Blur = 'live' | 'light' | 'off';
/**
 * The settings every picture and theme is read under: each Blur, and the transparency slider at both ends under Live and Light (0 makes the glass 1.8 times denser, 100 five times thinner than
 * the middle, `--g-m`): the panels that carry text (sheets, popups) keep their thickness at the thin end. The panes themselves are read under the Blur choices alone: the slider is the sheets'.
 */
const SETTINGS: {blur: Blur; glassT?: 0 | 100}[] = [
  {blur: 'live'},
  {blur: 'light'},
  {blur: 'off'},
  {blur: 'live', glassT: 0},
  {blur: 'live', glassT: 100},
  {blur: 'light', glassT: 100},
];
const THEMES = ['light', 'dark'] as const;

/** one text that is on screen: where, in which colour, how large, and its words */
type Seen = {
  text: string;
  rect: {x: number; y: number; width: number; height: number};
  color: [number, number, number, number];
  large: boolean;
  where: string;
  /** whether the text is inside the scope asked for: the pane of the tab that is open (the header, the sheets and the navigation are not), or the sheet or popup being measured */
  inPane: boolean;
};

/** the texts of the panel that are on screen, in every shadow root, with the colour each is drawn in (the opacity above it included) */
const collect = (house: House, scope: string) =>
  house.page.evaluate((scope): Seen[] => {
    const out: Seen[] = [];
    const probe = document.createElement('canvas').getContext('2d', {willReadFrequently: true})!;
    const rgba = (css: string): [number, number, number, number] => {
      probe.clearRect(0, 0, 1, 1);
      probe.fillStyle = '#000';
      probe.fillStyle = css;
      probe.fillRect(0, 0, 1, 1);
      const [r, g, b, a] = probe.getImageData(0, 0, 1, 1).data;
      return [r, g, b, a / 255];
    };
    const parentOf = (el: Element): Element | null => el.parentElement ?? (el.getRootNode() as ShadowRoot).host ?? null;
    const opacityAbove = (el: Element | null): number => {
      let o = 1;
      for (; el; el = parentOf(el)) o *= Number(getComputedStyle(el).opacity);
      return o;
    };
    // decoration a screen reader is told to skip (the `›` that ends a row) and a component that is inactive (a stepper at its bound, which
    // the panel draws at 40%) are exempt, as WCAG's own text for them is; the walk goes up through the shadow roots, where a host says it
    // the idle clock's overlay is hidden from screen readers as a whole, but it is what the wall shows, so its texts are measured: the walk stops at it
    const exempt = (el: Element | null): boolean => {
      for (; el; el = parentOf(el))
        if (el.id === 'idle') return false;
        else if (
          el.getAttribute('aria-hidden') === 'true' ||
          el.hasAttribute('disabled') ||
          el.getAttribute('aria-disabled') === 'true'
        )
          return true;
      return false;
    };
    // the element on top at a point, through the shadow roots
    const topAt = (x: number, y: number): Element | null => {
      let top = document.elementFromPoint(x, y);
      for (;;) {
        const inner = top?.shadowRoot?.elementFromPoint(x, y);
        if (!inner || inner === top) return top;
        top = inner;
      }
    };
    // a text the phone's tab bar or the edit bar lies over (the page scrolls under them) is not shown: the bar's own labels are what is read there
    // `closest` through the shadow roots: the edit bar's segmented control draws in its own
    const within = (el: Element | null, selector: string): boolean => {
      for (; el; el = parentOf(el)) if (el.matches(selector)) return true;
      return false;
    };
    const underBar = (el: Element, x: number, y: number): boolean => {
      const top = topAt(x, y);
      return (!within(el, '.rail') && within(top, '.rail')) || (!within(el, '.editbar') && within(top, '.editbar'));
    };
    // the scope (the pane of the open tab, or a sheet), through the shadow roots: the walk up from a text meets an element that matches it
    const inPane = (el: Element | null): boolean => {
      for (; el; el = parentOf(el)) if (el.matches(scope)) return true;
      return false;
    };
    const view = {w: window.innerWidth, h: window.innerHeight};
    const walk = (root: Node): void => {
      const texts = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      for (let n = texts.nextNode(); n; n = texts.nextNode()) {
        const words = (n.textContent ?? '').replace(/\s+/g, ' ').trim();
        const el = n.parentElement;
        if (!words || !el || /^(SCRIPT|STYLE|TITLE)$/.test(el.tagName) || el.closest('svg')) continue;
        if (!el.checkVisibility({checkOpacity: true, checkVisibilityCSS: true}) || exempt(el)) continue;
        // a box of 1 px is text for a screen reader only (the shell's live region): its words overflow the box, clipped
        const own = el.getBoundingClientRect();
        if (own.width < 4 || own.height < 4) continue;
        const range = document.createRange();
        range.selectNodeContents(n);
        for (const r of range.getClientRects()) {
          const x = Math.max(0, r.left),
            y = Math.max(0, r.top),
            width = Math.min(view.w, r.right) - x,
            height = Math.min(view.h, r.bottom) - y;
          if (width < 2 || height < 2) continue;
          if (underBar(el, x + width / 2, y + height / 2)) continue;
          const style = getComputedStyle(el);
          const size = parseFloat(style.fontSize);
          const color = rgba(style.color);
          color[3] *= opacityAbove(el);
          if (color[3] < 0.05) continue; // not drawn
          out.push({
            text: words.slice(0, 40),
            rect: {x, y, width, height},
            color,
            large: size >= 24 || (size >= 18.66 && Number(style.fontWeight) >= 700),
            where: `${el.tagName.toLowerCase()}${el.className && typeof el.className === 'string' ? '.' + el.className.trim().split(/\s+/).join('.') : ''}`,
            inPane: inPane(el),
          });
        }
      }
      for (const el of (root as ParentNode).querySelectorAll('*')) if (el.shadowRoot) walk(el.shadowRoot);
    };
    walk(document);
    return out;
  }, scope);

/**
 * The dock's icons that are on screen, as a non-text mark (WCAG 1.4.11): the icon is what names a button to the eye, in the colour the button gives it (the open one's blue,
 * the others' grey). A `large` mark holds 3:1, which is the bar the measure below applies to it.
 */
const collectDockIcons = (house: House) =>
  house.page.evaluate((): Seen[] => {
    const probe = document.createElement('canvas').getContext('2d', {willReadFrequently: true})!;
    const rgba = (css: string): [number, number, number, number] => {
      probe.clearRect(0, 0, 1, 1);
      probe.fillStyle = '#000';
      probe.fillStyle = css;
      probe.fillRect(0, 0, 1, 1);
      const [r, g, b, a] = probe.getImageData(0, 0, 1, 1).data;
      return [r, g, b, a / 255];
    };
    const glyph = (svg: SVGSVGElement) => {
      const r = svg.getBoundingClientRect();
      const vb = svg.viewBox.baseVal;
      const bb = svg.getBBox();
      const [sx, sy] = [r.width / (vb.width || 24), r.height / (vb.height || 24)];
      return {x: r.x + (bb.x - vb.x) * sx, y: r.y + (bb.y - vb.y) * sy, width: bb.width * sx, height: bb.height * sy};
    };
    const root = document.querySelector('home-panel')!.shadowRoot!;
    const pill = root.querySelector('#rail')!.getBoundingClientRect();
    const out: Seen[] = [];
    for (const button of root.querySelectorAll<HTMLElement>('#rail .rtab')) {
      const svg = button.querySelector('svg');
      if (!svg || !button.checkVisibility()) continue;
      const r = svg.getBoundingClientRect();
      // a button scrolled out of the pill is clipped, not seen
      if (r.left < pill.left || r.right > pill.right || r.top < pill.top || r.bottom > pill.bottom) continue;
      // the drawing's own box and not the icon's square: in edit mode the remove badge sits over the square's corner, where there is no drawing
      const g = glyph(svg);
      out.push({
        text: `icon ${button.id}`,
        rect: g,
        color: rgba(getComputedStyle(svg).color),
        large: true,
        where: `${button.id}${button.getAttribute('aria-selected') === 'true' ? ' (open)' : ''}`,
        inPane: false,
      });
    }
    return out;
  });

/**
 * The round buttons of edit mode that are on screen, as non-text marks (WCAG 1.4.11): the minus badge and the menu button of a tile, the size handle at its corner, and the dock's own minus and menu. Each is a drawing on a
 * round fill of its own, so the drawing's colour is held against that fill (the photograph has the fill and not the drawing).
 */
const collectEditMarks = (house: House) =>
  house.page.evaluate((): Seen[] => {
    const probe = document.createElement('canvas').getContext('2d', {willReadFrequently: true})!;
    const rgba = (css: string): [number, number, number, number] => {
      probe.clearRect(0, 0, 1, 1);
      probe.fillStyle = '#000';
      probe.fillStyle = css;
      probe.fillRect(0, 0, 1, 1);
      const [r, g, b, a] = probe.getImageData(0, 0, 1, 1).data;
      return [r, g, b, a / 255];
    };
    const view = {w: window.innerWidth, h: window.innerHeight};
    const out: Seen[] = [];
    // the element on top at a point, through the shadow roots
    const topAt = (x: number, y: number): Element | null => {
      let top = document.elementFromPoint(x, y);
      for (;;) {
        const inner = top?.shadowRoot?.elementFromPoint(x, y);
        if (!inner || inner === top) return top;
        top = inner;
      }
    };
    const wrap = document.querySelector('home-panel')?.shadowRoot?.querySelector('.wrap');
    const edge =
      wrap && getComputedStyle(wrap, '::after').content !== 'none'
        ? parseFloat(getComputedStyle(wrap, '::after').height) || 0
        : 0;
    const walk = (root: Document | ShadowRoot): void => {
      for (const el of root.querySelectorAll('*')) if (el.shadowRoot) walk(el.shadowRoot);
      for (const svg of root.querySelectorAll('svg')) {
        const button = svg.closest('.btn.badge, .btn.menu-btn, .btn.handle, .dockrm, .dockmenu');
        if (!button || !svg.checkVisibility()) continue;
        const r = svg.getBoundingClientRect();
        if (r.left < 0 || r.top < 0 || r.right > view.w || r.bottom > view.h) continue;
        // a button the dock or the edit bar floats over (the page scrolls under them) is not shown: whatever is on top of its centre is not it
        if (!button.contains(topAt(r.x + r.width / 2, r.y + r.height / 2))) continue;
        // and one in the dock's scroll edge, where what scrolls under the dock dissolves (the band is a veil over the page, its fade is not a ground to read against)
        if (r.y + r.height / 2 > view.h - edge) continue;
        out.push({
          text: `mark ${button.className.toString().trim().split(/\s+/).join('.')}`,
          rect: {x: r.x, y: r.y, width: r.width, height: r.height},
          color: rgba(getComputedStyle(svg).color),
          large: true,
          where: button.closest('[data-key]')?.getAttribute('data-key') ?? button.closest('.rtab')?.id ?? '',
          inPane: false,
        });
      }
    };
    walk(document);
    return out;
  });

/** the page with every text made transparent, as a PNG: what was behind the words */
async function withoutText(house: House): Promise<Buffer> {
  const css = '*{color:transparent!important;-webkit-text-fill-color:transparent!important;text-shadow:none!important}';
  await house.page.evaluate(css => {
    const add = (root: Document | ShadowRoot) => {
      const style = document.createElement('style');
      style.dataset.notext = '';
      style.textContent = css;
      (root instanceof Document ? root.head : root).append(style);
      for (const el of root.querySelectorAll('*')) if (el.shadowRoot) add(el.shadowRoot);
    };
    add(document);
  }, css);
  try {
    return await house.page.screenshot({animations: 'disabled'});
  } finally {
    await house.page.evaluate(() => {
      const remove = (root: Document | ShadowRoot) => {
        root.querySelectorAll('style[data-notext]').forEach(s => s.remove());
        for (const el of root.querySelectorAll('*')) if (el.shadowRoot) remove(el.shadowRoot);
      };
      remove(document);
    });
  }
}

/** the texts whose colour, over what was behind them, falls short: the tenth-percentile contrast against 4.5 (3 for a large figure) */
const WATCH: unknown[] = [];
const shortfalls = (house: House, texts: Seen[], png: Buffer) =>
  house.page
    .evaluate(
      async ([texts, base64]) => {
        const bytes = Uint8Array.from(atob(base64), c => c.charCodeAt(0));
        const bitmap = await createImageBitmap(new Blob([bytes], {type: 'image/png'}));
        const canvas = document.createElement('canvas');
        canvas.width = bitmap.width;
        canvas.height = bitmap.height;
        const ctx = canvas.getContext('2d', {willReadFrequently: true})!;
        ctx.drawImage(bitmap, 0, 0);
        const light = (c: number[]) => {
          const [r, g, b] = c.map(v => {
            const s = v / 255;
            return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
          });
          return 0.2126 * r + 0.7152 * g + 0.0722 * b;
        };
        (window as unknown as {WATCH: unknown[]}).WATCH = [];
        const bad: {text: string; where: string; ratio: number; need: number}[] = [];
        for (const t of texts) {
          const {x, y, width, height} = t.rect;
          const px = ctx.getImageData(Math.floor(x), Math.floor(y), Math.ceil(width), Math.ceil(height)).data;
          const ratios: number[] = [];
          for (let i = 0; i < px.length; i += 8) {
            const over = [0, 1, 2].map(c => t.color[c] * t.color[3] + px[i + c] * (1 - t.color[3]));
            const [a, b] = [light(over), light([px[i], px[i + 1], px[i + 2]])];
            ratios.push((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05));
          }
          ratios.sort((p, q) => p - q);
          const ratio = ratios[Math.floor(ratios.length * 0.1)];
          const need = t.large ? 3 : 4.5;
          const n = px.length / 4;
          const mean = [0, 1, 2].map(c => Math.round(px.filter((_, k) => k % 4 === c).reduce((p, q) => p + q, 0) / n));
          const mid = Math.floor(n / 2) * 4;
          const info = {
            mean,
            mid: [px[mid], px[mid + 1], px[mid + 2]],
            color: t.color.map(v => Math.round(v * 100) / 100),
            rect: [x, y, width, height].map(Math.round),
          };
          if (/Neutral white|Tap one to add|^2$|mark btn/.test(t.text))
            (window as unknown as {WATCH: unknown[]}).WATCH.push({
              text: t.text,
              where: t.where,
              ratio: Math.round(ratio * 100) / 100,
              ...info,
            });
          if (ratio < need)
            bad.push({text: t.text, where: t.where, ratio: Math.round(ratio * 100) / 100, need, ...info});
        }
        return {bad, watch: (window as unknown as {WATCH: unknown[]}).WATCH};
      },
      [texts, png.toString('base64')] as const,
    )
    .then(r => {
      WATCH.push(...r.watch);
      return r.bad;
    });

// PROBE (temporary, #1006/#1007): what is still moving or hidden when the page is photographed, and how long each step took
const probe = async (house: House, label: string, since: number, bad: unknown[], png: Buffer) => {
  const info = await house.page.evaluate(() => {
    const roots: (Document | ShadowRoot)[] = [document];
    for (let i = 0; i < roots.length; i++)
      for (const el of roots[i].querySelectorAll('*')) if (el.shadowRoot) roots.push(el.shadowRoot);
    const anims = roots
      .flatMap(r => r.getAnimations())
      .filter(a => a.playState === 'running' || a.playState === 'pending');
    const desc = anims.slice(0, 8).map(a => {
      const t = (a.effect as KeyframeEffect | null)?.target as Element | null;
      return `${(a as CSSTransition).transitionProperty ?? (a as CSSAnimation).animationName ?? '?'}@${t?.tagName?.toLowerCase()}.${typeof t?.className === 'string' ? t.className : ''}`;
    });
    const hidden: string[] = [];
    for (const r of roots)
      for (const el of r.querySelectorAll('.btn.badge, .btn.handle, .btn.menu-btn, .rtab, hp-item-controls')) {
        const v = getComputedStyle(el).visibility;
        if (v === 'hidden') hidden.push(`${el.tagName.toLowerCase()}.${el.className}`);
      }
    const unsettled = [...document.querySelectorAll('home-panel')].flatMap(h => [
      ...(h.shadowRoot?.querySelectorAll('[data-unsettled]') ?? []),
    ]).length;
    return {running: anims.length, desc, hidden: hidden.length, hiddenSample: hidden.slice(0, 3), unsettled};
  });
  const ms = Date.now() - since;
  const watched = WATCH.splice(0) as {text: string}[];
  console.log(`PROBE-WATCH ${label} ${JSON.stringify(watched)}`);
  const chainOf = watched.find(w => /Neutral white|Tap one/.test(w.text)) ?? (bad[0] as {text: string} | undefined);
  console.log(
    `PROBE ${test.info().titlePath.slice(-3).join(' > ')} | ${label} | ${ms}ms | ${JSON.stringify(info)} | bad=${bad.length}`,
  );
  if (chainOf) {
    const chain = await house.page.evaluate(
      ([first, supports]) => {
        const found: Element[] = [];
        const walk = (root: Node): void => {
          const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
          for (let n = w.nextNode(); n; n = w.nextNode())
            if ((n.textContent ?? '').trim().startsWith(first) && n.parentElement) found.push(n.parentElement);
          for (const el of (root as ParentNode).querySelectorAll('*')) if (el.shadowRoot) walk(el.shadowRoot);
        };
        walk(document);
        const out: string[] = [
          `supports=${supports ? CSS.supports('backdrop-filter', 'blur(1px)') : ''} -webkit=${CSS.supports('-webkit-backdrop-filter', 'blur(1px)')}`,
        ];
        let el: Element | null = found[0] ?? null;
        for (let i = 0; el && i < 14; i++) {
          const cs = getComputedStyle(el);
          const bf = cs.backdropFilter || (cs as unknown as Record<string, string>).webkitBackdropFilter;
          out.push(
            `${el.tagName.toLowerCase()}.${typeof el.className === 'string' ? el.className.trim().replace(/\s+/g, '.') : ''} bg=${cs.backgroundColor} img=${cs.backgroundImage.slice(0, 160)} bf=${bf} op=${cs.opacity} color=${cs.color} fg2=${cs.getPropertyValue('--fg2')} ink2=${cs.getPropertyValue('--lsheet-ink2')} gm=${cs.getPropertyValue('--g-m')} dense=${cs.getPropertyValue('--g-dense')}`,
          );
          el = el.parentElement ?? (el.getRootNode() as ShadowRoot).host ?? null;
        }
        return out;
      },
      [chainOf.text.slice(0, 12), true] as const,
    );
    console.log(`PROBE-CHAIN ${label}\n  ${chain.join('\n  ')}`);
  }
  if (bad.length) {
    console.log(`PROBE-BAD ${label} ${JSON.stringify(bad)}`);
    const file = test.info().outputPath(`bad-${label}`.replace(/[^\w-]+/g, '_') + '.png');
    (await import('node:fs')).writeFileSync(file, png);
    await test.info().attach('bad', {path: file, contentType: 'image/png'});
    const live = file.replace('.png', '-live.png');
    (await import('node:fs')).writeFileSync(live, await house.page.screenshot({animations: 'disabled'}));
    await test.info().attach('bad-live', {path: live, contentType: 'image/png'});
  }
};

/** the frame has drawn: two animation frames have passed */
const settled = (house: House) =>
  house.page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));

/** photographs a pane as it is and returns the texts and the dock's icons that fall short of their contrast: every text on screen, the pane's own among them */
const measurePane = async (house: House, tab: string) => {
  const t0 = Date.now();
  await settled(house);
  const texts = await collect(house, `#pane-${tab}`);
  expect(texts.filter(t => t.inPane).length, `the ${tab} pane shows some text`).toBeGreaterThanOrEqual(1);
  // the dock's icons are marks, not texts: 3:1 over what is behind them (WCAG 1.4.11), the pill's glass and the page it floats over
  const icons = await collectDockIcons(house);
  expect(icons.length, `the dock shows its icons over the ${tab} pane`).toBeGreaterThanOrEqual(3);
  // the open section's icon is the one in the accent's blue, the likeliest to fall short: it is among the marks measured whenever the pane is one of the dock's or the bar's
  if (tab !== 'room' && (!isPhone(house) || PHONE_TABS.includes(tab)))
    expect(
      icons.filter(i => i.where.endsWith('(open)')).map(i => i.text),
      `the open icon of the ${tab} pane is measured`,
    ).toEqual([`icon ${await house.root().locator('#rail .rtab[aria-selected="true"]').first().getAttribute('id')}`]);
  // edit mode's round buttons are marks too: the page in edit mode has them, and any other has none
  const marks = await collectEditMarks(house);
  const png = await withoutText(house);
  const bad = await shortfalls(house, [...texts, ...icons, ...marks], png);
  await probe(house, `pane ${tab}`, t0, bad, png);
  return bad;
};

/** the same for what lies over a pane (a sheet, a popup, the idle clock): the texts of `scope` alone, since what is behind a sheet's scrim is not read */
const measureOver = async (house: House, scope: string) => {
  const t0 = Date.now();
  await settled(house);
  const texts = (await collect(house, scope)).filter(t => t.inPane);
  expect(texts.length, `${scope} shows some text`).toBeGreaterThanOrEqual(1);
  const png = await withoutText(house);
  const bad = await shortfalls(house, texts, png);
  await probe(house, `over ${scope}`, t0, bad, png);
  return bad;
};

/** a phone's pane that the bar does not hold, which More lists: opened through the sheet, as a person does */
const openFromMore = async (house: House, tab: string) => {
  await house.root().locator('#moretab').click();
  await house.root().locator(`#morelist hp-stat-tile[key="${tab}"] button`).click();
  await expect(house.root().locator(`#pane-${tab}`)).toBeVisible();
};

/** a section, as the screen offers it: the dock's or the bar's button, or on a phone a cell of More */
const toTab = async (house: House, tab: string) => {
  if (isPhone(house) && !PHONE_TABS.includes(tab)) await openFromMore(house, tab);
  else await house.tab(tab);
};

/** the way into edit mode that needs no hold: the Settings popup's "Edit this page" */
const startEditing = async (house: House) => {
  await openSettings(house);
  await house.root().locator('[data-edit]').click();
  await expect(house.root().getByRole('toolbar', {name: 'Edit this page'})).toBeVisible();
};
const stopEditing = async (house: House) => {
  await house.root().getByRole('button', {name: 'Done'}).click();
  await expect(house.root().getByRole('toolbar', {name: 'Edit this page'})).toBeHidden();
};

/** the library, open: the edit bar's Add */
const openLibrary = async (house: House) => {
  await house.root().getByRole('toolbar', {name: 'Edit this page'}).getByRole('button', {name: 'Add'}).click();
  await expect(house.root().locator('hp-library-sheet').getByRole('dialog', {name: 'Add to this page'})).toBeVisible();
};

/** a house that has arranged: a page of its own (`KITCHEN`), a section hidden from the dock (Air), so that the edit bar lists it */
const KITCHEN = {id: 'ab12cd34', name: 'Kitchen wall', icon: 'desk'};
const ARRANGED = {home_panel: {pages: [KITCHEN], dock: {order: [], hidden: ['air']}}};
const PAGE = `page:${KITCHEN.id}`;

/** the blur setting, kept as the Glass submenu keeps it; the page is loaded again so that the whole frame starts from it */
const setBlur = async (house: House, blur: Blur, glassT?: number) => {
  await house.page.evaluate(
    ([b, t]) => {
      // this screen's own look ("Only on this screen", spec 41): the browser's storage is the look's owner
      localStorage.setItem('home-panel-scope', 'device');
      localStorage.setItem('home-panel-blur', b);
      if (t !== undefined) localStorage.setItem('home-panel-glass-t', String(t));
    },
    [blur, glassT] as const,
  );
  await house.page.reload();
  const app = house.root().locator('.app');
  await expect(app).toHaveAttribute('data-blur', blur);
  if (glassT !== undefined) await expect(app).toHaveCSS('--g-m', glassT === 0 ? '1.800' : '0.200');
  await expect(app).toHaveAttribute('data-house', '');
  if (blur === 'light') await expect(app).toHaveCSS('--hp-frost-img', /^url\("blob:/);
};

for (const [wallpaper, picture] of Object.entries(PICTURES))
  for (const theme of THEMES)
    for (const {blur, glassT} of SETTINGS)
      test.describe(`over the ${wallpaper} wallpaper, in ${theme}, with ${blur} blur${glassT === undefined ? '' : ` and the transparency at ${glassT}`}`, () => {
        test.use({houseOpts: {cfg: {...PINS_CFG, house_image: picture}, time: AFTERNOON, theme, frozen: true}});

        if (glassT === undefined)
          test('every pane holds 4.5:1 for text and 3:1 for a large figure', async ({house}) => {
            await setBlur(house, blur, glassT);
            const failing: Record<string, unknown> = {};
            const check = async (tab: string, label = tab) => {
              const bad = await measurePane(house, tab);
              if (bad.length) failing[label] = bad;
            };
            const opened = await eachShownTab(house, tab => check(tab));
            // a phone's bar holds four tabs: the others are More's
            if (isPhone(house)) {
              await house.root().locator('#moretab').click();
              const held = await house
                .root()
                .locator('#morelist hp-stat-tile')
                .evaluateAll(l => l.map(e => e.getAttribute('key')!));
              await house.page.keyboard.press('Escape');
              expect(held.length, 'More lists the other panes').toBe(8); // the seven the bar did not hold, and Network
              for (const tab of held) {
                await openFromMore(house, tab);
                // the flows of the Automations pane are drawn after the pane is
                if (tab === 'auto')
                  await expect(house.root().locator('#pane-auto .augraph:not([data-drawn])')).toHaveCount(0, {
                    timeout: 10_000,
                  });
                await check(tab);
                opened.push(tab);
              }
            }
            expect(opened.length, 'every pane of the screen was visited').toBe(
              isPhone(house) ? PHONE_TABS.length + 8 : 12, // the eleven panes of a tablet's dock, and Network
            );
            // a room's own view: its picture and readings under the veil, then its tiles
            await openRoom(house, 'living_room');
            await check('room');
            // the office's own view, which holds the pinned sensors of the room (spec 31, B14)
            await openRoom(house, 'office');
            await expect(house.root().locator('#pane-room hp-pin-tiles hp-device-tile')).toHaveCount(2);
            await check('room', 'room (office)');
            expect(failing, 'texts under their contrast, by pane').toEqual({});
          });

        // the Devices tab (spec 31, B16) shows only for a device with no other home: a plug and a lock with no area arrive as Home Assistant adds them, and the tab is the dock's or More's
        if (glassT === undefined)
          test('the Devices pane, with its group for the devices with no room, holds 4.5:1', async ({house}) => {
            await setBlur(house, blur, glassT);
            await house.setState('switch.shed_plug', {
              state: 'on',
              attributes: {friendly_name: 'Shed plug', device_class: 'outlet'},
            });
            await house.setState('lock.shed_lock', {state: 'locked', attributes: {friendly_name: 'Shed lock'}});
            if (isPhone(house)) await openFromMore(house, 'devices');
            else await house.tab('devices');
            await expect(house.root().locator('#pane-devices hp-devices-heading h2').first()).toBeVisible();
            const bad = await measurePane(house, 'devices');
            expect(bad, 'texts under their contrast, in the Devices pane').toEqual([]);
          });

        // arranging (spec 40): the pages that can be arranged, in edit mode: the edit bar over the page, the dock with its + button and the Hidden sections row, the tiles' controls
        if (glassT === undefined)
          test.describe('a house that has arranged', () => {
            test.use({
              houseOpts: {
                cfg: {...PINS_CFG, house_image: picture},
                time: AFTERNOON,
                theme,
                frozen: true,
                sysdata: ARRANGED,
              },
            });

            test('every page that can be arranged holds 4.5:1 in edit mode', async ({house}) => {
              await setBlur(house, blur, glassT);
              await house.setState('switch.shed_plug', {
                state: 'on',
                attributes: {friendly_name: 'Shed plug', device_class: 'outlet'},
              });
              const failing: Record<string, unknown> = {};
              const edited = async (tab: string, open: () => Promise<void>) => {
                await open();
                await startEditing(house);
                // the page's tiles have their round buttons: a walk that met none would pass for the wrong reason
                expect(
                  (await collectEditMarks(house)).length,
                  `${tab} in edit mode shows its round buttons`,
                ).toBeGreaterThan(3);
                const bad = await measurePane(house, tab);
                if (bad.length) failing[`${tab} in edit mode`] = bad;
                await stopEditing(house);
              };
              await edited('home', () => house.tab('home'));
              await edited('lights', () => house.tab('lights'));
              await edited('climate', () => house.tab('climate'));
              await edited('auto', async () => {
                await toTab(house, 'auto');
                await expect(house.root().locator('#pane-auto .augraph:not([data-drawn])')).toHaveCount(0, {
                  timeout: 10_000,
                });
              });
              await edited('devices', () => toTab(house, 'devices'));
              await edited('room', () => openRoom(house, 'living_room'));
              await edited('room', () => openRoom(house, 'office'));
              expect(failing, 'texts under their contrast, by page').toEqual({});
            });

            test('a page of its own holds 4.5:1: empty, in edit mode, and filled from the library', async ({house}) => {
              await setBlur(house, blur, glassT);
              const failing: Record<string, unknown> = {};
              const check = async (what: string) => {
                const bad = await measurePane(house, 'page');
                if (bad.length) failing[what] = bad;
              };
              // the page is a section of the dock for a tablet and one of More's for a phone
              if (isPhone(house)) {
                await house.root().locator('#moretab').click();
                await house.root().locator(`#morelist hp-stat-tile[key="${PAGE}"] button`).click();
                await expect(house.root().locator('#pane-page')).toBeVisible();
              } else {
                await house.root().locator(`.rtab[data-tab="${PAGE}"]`).click();
                await expect(house.root().locator('#pane-page')).toBeVisible();
              }
              await expect(house.root().locator('#pane-page hp-custom-page h2')).toHaveText(KITCHEN.name);
              await check('empty');
              await startEditing(house);
              await check('empty, in edit mode');
              await openLibrary(house);
              const rows = house.root().locator('hp-library-sheet button.arow');
              for (let i = 0; i < 4; i++) await rows.nth(i).click();
              await house.page.keyboard.press('Escape');
              await expect(house.root().locator('hp-library-sheet').getByRole('dialog')).toBeHidden();
              expect((await collectEditMarks(house)).length, 'the filled page shows its round buttons').toBeGreaterThan(
                3,
              );
              await check('filled, in edit mode');
              await stopEditing(house);
              await check('filled');
              expect(failing, 'texts under their contrast, by state of the page').toEqual({});
            });
          });

        // the dock on the side (a per-screen setting; a phone keeps its bar), with its icons alone and with the names beside them, and in edit mode
        if (glassT === undefined)
          for (const dock of ['side', 'side-labels'] as const)
            test.describe(`with the dock on the side (${dock})`, () => {
              test.use({
                houseOpts: {cfg: {...PINS_CFG, house_image: picture}, time: AFTERNOON, theme, frozen: true, dock},
              });

              test('its pages and its edit mode hold 4.5:1', async ({house}) => {
                test.skip(isPhone(house), 'a phone always keeps its bottom bar');
                await setBlur(house, blur, glassT);
                await expect(house.root().locator('#rail').getByRole('tablist')).toHaveAttribute(
                  'aria-orientation',
                  'vertical',
                );
                const failing: Record<string, unknown> = {};
                for (const tab of ['home', 'lights', 'climate']) {
                  await house.tab(tab);
                  const bad = await measurePane(house, tab);
                  if (bad.length) failing[tab] = bad;
                }
                await house.tab('home');
                await startEditing(house);
                const bad = await measurePane(house, 'home');
                if (bad.length) failing['home in edit mode'] = bad;
                expect(failing, 'texts under their contrast, by page').toEqual({});
              });
            });

        // the sheets, popups and notes of arranging (spec 40), under every setting: the library and its search, an item's menu, the Removed note, the confirmations, the page's editor and its menu
        test.describe('arranging, over a house that has arranged', () => {
          test.use({
            houseOpts: {
              cfg: {...PINS_CFG, house_image: picture},
              time: AFTERNOON,
              theme,
              frozen: true,
              sysdata: ARRANGED,
            },
          });

          test('the library, the menus, the note and the dialogs hold 4.5:1', async ({house}) => {
            await setBlur(house, blur, glassT);
            const root = house.root();
            const failing: Record<string, unknown> = {};
            const check = async (what: string, scope: string) => {
              const bad = await measureOver(house, scope);
              if (bad.length) failing[what] = bad;
            };
            await house.tab('home');
            await startEditing(house);
            // the library: its groups, a search that finds, a search that finds nothing
            await openLibrary(house);
            await check('the library', 'hp-library-sheet');
            const search = root.locator('hp-library-sheet').getByRole('searchbox');
            await search.fill('e');
            await expect(root.locator('hp-library-sheet button.arow').first()).toBeVisible();
            await check('the library, searched', 'hp-library-sheet');
            await search.fill('zzzqx');
            await expect(root.locator('hp-library-sheet .none')).not.toBeEmpty();
            await check('the library, with nothing found', 'hp-library-sheet');
            await house.page.keyboard.press('Escape');
            await expect(root.locator('hp-library-sheet').getByRole('dialog')).toBeHidden();
            // an item's menu (the moves, the sizes and Remove), then the note that follows a Remove, which has an Undo
            const box = root.locator('hp-item-controls .box[data-key="card:weather"]');
            await box.locator('.menu-btn').click();
            await expect(box.getByRole('menu')).toBeVisible();
            await check('an item\u2019s menu', 'hp-item-controls');
            await box.getByRole('menuitem', {name: 'Remove'}).click();
            await expect(root.locator('hp-toast #toast').getByRole('button', {name: 'Undo'})).toBeVisible();
            await check('the Removed note', 'hp-toast');
            // Reset asks first
            await root
              .getByRole('toolbar', {name: 'Edit this page'})
              .getByRole('button', {name: 'Reset this page'})
              .click();
            await expect(root.locator('hp-dialog dialog[open]')).toBeVisible();
            await check('the Reset question', 'hp-dialog');
            await root.locator('hp-dialog dialog[open]').getByRole('button', {name: 'Cancel'}).click();
            await expect(root.locator('hp-dialog dialog[open]')).toBeHidden();
            // the editor of a page of its own, empty and with a name typed, and the page's menu, with the question Delete asks
            await root.locator('#addtab').click();
            const editor = root.locator('hp-page-editor').getByRole('dialog');
            await expect(editor).toBeVisible();
            await check('the page editor', 'hp-page-editor');
            await root.locator('hp-page-editor').getByLabel('Name').fill('Garage');
            await check('the page editor, with a name', 'hp-page-editor');
            await editor.getByRole('button', {name: 'Cancel'}).click();
            await expect(editor).toBeHidden();
            if (isPhone(house)) {
              await root.locator('#moretab').click();
              await root.locator(`hp-more-sheet .morecell[data-key="${PAGE}"] .moremenu`).click();
            } else await root.locator(`.rtab[data-tab="${PAGE}"] .dockmenu`).click();
            await expect(root.locator('hp-page-menu').getByRole('menu')).toBeVisible();
            await check('the page menu', 'hp-page-menu');
            await root.locator('hp-page-menu').getByRole('menuitem', {name: 'Delete'}).click();
            await expect(root.locator('hp-dialog dialog[open]')).toBeVisible();
            await check('the Delete question', 'hp-dialog');
            expect(failing, 'texts under their contrast, by sheet').toEqual({});
          });
        });

        test('the sheets, the popup and the idle clock hold 4.5:1 too', async ({house}) => {
          await setBlur(house, blur, glassT);
          const failing: Record<string, unknown> = {};
          const check = async (what: string, scope: string) => {
            const bad = await measureOver(house, scope);
            if (bad.length) failing[what] = bad;
          };
          // the sheet that lists the sections the bar does not hold (a phone's More) or the rooms (a tablet's dock)
          if (isPhone(house)) {
            await house.root().locator('#moretab').click();
            await expect(house.root().locator('hp-more-sheet .sheet')).toBeVisible();
            await check('the More sheet', 'hp-more-sheet');
          } else {
            await house.root().locator('#roomstab').click();
            await expect(house.root().locator('hp-rooms-sheet .sheet')).toBeVisible();
            await check('the Rooms sheet', 'hp-rooms-sheet');
          }
          await house.page.keyboard.press('Escape');
          // the settings popup: the modules, then the Glass submenu that holds the Blur setting
          await openSettings(house);
          await check('the settings popup', 'hp-settings-popup');
          await openSubmenu(house, 'glass');
          await check('the Glass submenu', 'hp-settings-popup');
          await house.page.keyboard.press('Escape');
          // Appearance holds the Navigation choice (where the dock is) with the theme's
          await openSubmenu(house, 'appearance');
          await check('the Appearance submenu', 'hp-settings-popup');
          await house.page.keyboard.press('Escape');
          await house.page.keyboard.press('Escape');
          await expect(house.root().locator('#setpop')).toBeHidden();
          // a room's sheet, tinted with the colour of its lights
          await openOfficeSheet(house);
          await check('the light sheet', '#sh-light');
          await house.page.keyboard.press('Escape');
          await expect(house.root().locator('#sh-light')).toBeHidden();
          // the idle clock and the card beside it, gone to from Home: the clock's five-minute jump also runs what the light sheet left to run on
          // closing, and that counts as a touch on the Lights page and wakes the screen at once
          await house.tab('home');
          await goIdle(house);
          await check('the idle clock', '#idle');
          expect(failing, 'texts under their contrast, by sheet').toEqual({});
        });

        // the sheets the device tiles open (spec 31), the lock, camera and history sheets and the Status popup: each is a panel of the navigation layer, its texts alone are measured
        test('the device sheets and the Status popup hold 4.5:1 too', async ({house}) => {
          // it opens, photographs and closes twenty sheets: 23 s to 31 s on a busy machine, against the 30 s every test gets
          test.slow();
          await setBlur(house, blur, glassT);
          const failing: Record<string, unknown> = {};
          const root = house.root();
          // measures what is open, closes it with Escape and waits until it is gone (`gone` is what to wait for: the sheet's panel, unless the scope is itself the popup)
          const check = async (what: string, scope: string, gone = `${scope} hp-sheet .sheet`) => {
            const bad = await measureOver(house, scope);
            if (bad.length) failing[what] = bad;
            await house.page.keyboard.press('Escape');
            await expect(root.locator(gone)).toBeHidden();
          };
          // a device's item in a room's view (spec 44): the room, the entity, and the button that opens its sheet (a tile whose tap switches it has Details)
          const fromRoom = async (area: string, entity: string, button: 'tap' | 'details') => {
            await openRoom(house, area);
            await root.locator(`#pane-room #hroom > [data-key="device:${entity}"] button.${button}`).click();
          };
          // an item of a section's dashboard, by its key, tapped
          const item = (grid: string, key: string) => root.locator(`#hdash-${grid} > [data-key="${key}"] button.tap`);
          // a section's tab, as the screen offers it (a phone's bar, or More)
          const toTab = async (tab: string) => {
            if (isPhone(house) && !PHONE_TABS.includes(tab)) await openFromMore(house, tab);
            else await house.tab(tab);
          };
          // the test house has no camera: Home Assistant adds one the way it adds any entity
          await house.setState('camera.porch', {
            state: 'idle',
            attributes: {friendly_name: 'Porch', attribution: 'UniFi Protect', access_token: 'x'},
          });
          const sheets: [string, string, () => Promise<void>][] = [
            [
              'the batteries',
              'hp-battery-sheet',
              async () => {
                await house.tab('home');
                await root.locator('hp-devices-home hp-battery-tiles hp-device-tile button.tap').click();
              },
            ],
            [
              'a lock',
              'hp-lock-sheet',
              async () => {
                await toTab('cams');
                await item('cams', 'lock:lock.front_door').click();
              },
            ],
            [
              'a camera',
              'hp-camera-sheet',
              async () => {
                await toTab('cams');
                await root.locator('hp-camera-card button.cam').first().click();
              },
            ],
            [
              'a door history',
              'hp-sensor-history',
              async () => {
                await toTab('cams');
                await item('cams', 'door:binary_sensor.front_door').click();
                await expect(root.locator('hp-sensor-history .sevents li').first()).toBeVisible();
              },
            ],
            [
              "a weather card's sheet",
              'hp-weather-sheet',
              async () => {
                await toTab('weather');
                await item('weather', 'weather:figure:wind').click();
              },
            ],
            [
              'an air history',
              'hp-air-history',
              async () => {
                await toTab('air');
                await item('air', 'air:metric:fan.office_purifier:co2').click();
                await expect(root.locator('hp-air-history hp-chart .apexcharts-canvas')).toBeVisible();
              },
            ],
            ['a cover', 'hp-cover-sheet', () => fromRoom('bedroom', 'cover.bedroom_blind', 'details')],
            ['a fan', 'hp-fan-sheet', () => fromRoom('bedroom', 'fan.bedroom_ceiling_fan', 'details')],
            ['a vacuum', 'hp-vacuum-sheet', () => fromRoom('office', 'vacuum.office_vacuum', 'tap')],
            [
              'a humidifier',
              'hp-humidifier-sheet',
              () => fromRoom('bedroom', 'humidifier.bedroom_humidifier', 'details'),
            ],
            ['a water heater', 'hp-water-heater-sheet', () => fromRoom('garage', 'water_heater.tank', 'tap')],
            ['a valve', 'hp-valve-sheet', () => fromRoom('garage', 'valve.garden_valve', 'details')],
            ['a timer', 'hp-timer-sheet', () => fromRoom('kitchen', 'timer.kitchen_timer', 'details')],
            [
              'the calendar',
              'hp-calendar-sheet',
              async () => {
                await house.tab('home');
                await root.locator('hp-calendar-tile hp-device-tile button.tap').click();
                await expect(root.locator('hp-calendar-sheet .cevent').first()).toBeVisible();
              },
            ],
            [
              'a to-do list',
              'hp-todo-sheet',
              async () => {
                await house.tab('home');
                await root
                  .locator('hp-devices-home hp-todo-tiles hp-device-tile[data-entity="todo.shopping_list"] button.tap')
                  .click();
              },
            ],
          ];
          for (const [what, scope, open] of sheets) {
            await open();
            await expect(root.locator(`${scope} hp-sheet .sheet`)).toBeVisible();
            await check(what, scope);
          }
          // the alarm's sheet, then the keypad that arming it asks for, over the sheet
          const alarm = '#hdash-cams > [data-key="alarm:alarm_control_panel.house_alarm"] button.tap';
          const openAlarm = async () => {
            if (isPhone(house)) await openFromMore(house, 'cams');
            else await house.tab('cams');
            await root.locator(alarm).click();
            await expect(root.locator('hp-alarm-sheet hp-sheet .sheet')).toBeVisible();
          };
          await openAlarm();
          await check('an alarm', 'hp-alarm-sheet');
          await openAlarm();
          await root.locator('hp-alarm-sheet [data-action="home"]').click();
          await expect(root.locator('hp-alarm-sheet hp-dialog[data-ask="alarm"] .keypad')).toBeVisible();
          const keypad = await measureOver(house, 'hp-dialog[data-ask="alarm"]');
          if (keypad.length) failing['the alarm keypad'] = keypad;
          await house.page.keyboard.press('Escape');
          await expect(root.locator('hp-alarm-sheet hp-dialog[data-ask="alarm"] .keypad')).toBeHidden();
          await house.page.keyboard.press('Escape');
          await expect(root.locator('hp-alarm-sheet hp-sheet .sheet')).toBeHidden();
          // the light sheet's colour row (the office's Adaptive Lighting colour switch is off, a light has a hue)
          await house.setState('switch.adaptive_lighting_office_adapt_color', {state: 'off'});
          await house.setState('light.office_1', {attributes: {color_mode: 'hs', hs_color: [240, 100]}});
          await openOfficeSheet(house);
          await expect(root.locator('#lsheet hp-colour-row [role="radio"]')).toHaveCount(8);
          await check('the light sheet with its colour row', '#sh-light', '#sh-light');
          // the Status popup, while the car charges and while the front door needs a look
          await openPopup(house);
          await check('the Status popup, charging', '#attpop', '#attpop');
          await stopCharging(house);
          await openFrontDoor(house);
          await expect(pill(house).locator('.lwarn')).toHaveCount(1);
          await openPopup(house);
          await check('the Status popup, needing attention', '#attpop', '#attpop');
          expect(failing, 'texts under their contrast, by sheet').toEqual({});
        });
      });

// A person's own photo (spec 41, D9) is drawn as the house picture is, its veil read from its own pixels: the lightest and the darkest photo there can be (the test server serves
// the made-up pictures for these ids) hold the same contrast on Home, in light and in dark.
for (const photo of ['lightest', 'darkest'] as const)
  for (const theme of THEMES)
    test.describe(`over the ${photo} photo a person uploaded, in ${theme}`, () => {
      test.use({
        houseOpts: {
          cfg: PINS_CFG,
          time: AFTERNOON,
          theme,
          frozen: true,
          userdata: {home_panel: {look: {theme, wallpaper: `image:${photo}`}}},
        },
      });

      test('Home holds 4.5:1 for text and 3:1 for a large figure', async ({house}) => {
        const app = house.root().locator('.app');
        await expect(app).toHaveCSS('--hp-wall', new RegExp(`/api/image/serve/${photo}/original`));
        await expect(app).not.toHaveCSS('--wall-veil-alpha', '');
        expect(await measurePane(house, 'home'), 'texts under their contrast on Home').toEqual([]);
      });
    });
