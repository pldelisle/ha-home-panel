// Contrast over the wallpaper (spec 30, "Testing Decisions"; ADR 0042): a surface that shows the wallpaper through it has the contrast of what is
// behind it, which axe cannot read, so this measures the pixels. Every pane is drawn over a plain white and a plain black picture (the lightest
// and the darkest wallpaper there can be, test/e2e/wallpapers/), in light and in dark, under Live and under Light. The text is taken out of the
// page (made transparent), the page is photographed, and each text's own box is read for the colour that was behind it; the text's colour, over
// that, must hold 4.5:1, or 3:1 for a large figure (24 px, or 18.66 px in bold). A text's contrast is its tenth-percentile pixel, so a corner of a
// rounded chip or a hairline under it does not decide it, and a text that is half over a bad ground does.
// Not measured: text drawn inside a chart's SVG (the chart's own colours are tested with the chart), a disabled control and decoration hidden from
// screen readers (WCAG exempts both) and text that is not on screen.
import {test, expect, eachShownTab, type House} from './fixtures';
import {AFTERNOON, FULL_CFG} from './houses';

const PICTURES = {lightest: '/wallpapers/lightest.svg', darkest: '/wallpapers/darkest.svg'};
const BLURS = ['live', 'light'] as const;
const THEMES = ['light', 'dark'] as const;

/** one text that is on screen: where, in which colour, how large, and its words */
type Seen = {
  text: string;
  rect: {x: number; y: number; width: number; height: number};
  color: [number, number, number, number];
  large: boolean;
  where: string;
  /** whether the text is inside the pane of the tab that is open (the header, the sheets and the navigation are not) */
  inPane: boolean;
};

/** the texts of the panel that are on screen, in every shadow root, with the colour each is drawn in (the opacity above it included) */
const collect = (house: House, tab: string) =>
  house.page.evaluate((tab): Seen[] => {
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
    const exempt = (el: Element | null): boolean => {
      for (; el; el = parentOf(el))
        if (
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
    // a text the phone's tab bar lies over (the page scrolls under it) is not shown: the bar's own labels are what is read there
    const underBar = (el: Element, x: number, y: number): boolean =>
      !el.closest('.rail') && !!topAt(x, y)?.closest('.rail');
    // the pane of the open tab, through the shadow roots: the walk up from a text meets `#pane-<tab>`
    const inPane = (el: Element | null): boolean => {
      for (; el; el = parentOf(el)) if (el.id === `pane-${tab}`) return true;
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
  }, tab);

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
    const root = document.querySelector('home-panel')!.shadowRoot!;
    const pill = root.querySelector('#rail')!.getBoundingClientRect();
    const out: Seen[] = [];
    for (const button of root.querySelectorAll<HTMLElement>('#rail .rtab')) {
      const svg = button.querySelector('svg');
      if (!svg || !button.checkVisibility()) continue;
      const r = svg.getBoundingClientRect();
      // a button scrolled out of the pill is clipped, not seen
      if (r.left < pill.left || r.right > pill.right || r.top < pill.top || r.bottom > pill.bottom) continue;
      out.push({
        text: `icon ${button.id}`,
        rect: {x: r.x, y: r.y, width: r.width, height: r.height},
        color: rgba(getComputedStyle(svg).color),
        large: true,
        where: `${button.id}${button.getAttribute('aria-selected') === 'true' ? ' (open)' : ''}`,
        inPane: false,
      });
    }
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
const shortfalls = (house: House, texts: Seen[], png: Buffer) =>
  house.page.evaluate(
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
        if (ratio < need) bad.push({text: t.text, where: t.where, ratio: Math.round(ratio * 100) / 100, need});
      }
      return bad;
    },
    [texts, png.toString('base64')] as const,
  );

for (const [wallpaper, picture] of Object.entries(PICTURES))
  for (const theme of THEMES)
    for (const blur of BLURS)
      test.describe(`over the ${wallpaper} wallpaper, in ${theme}, with ${blur} blur`, () => {
        test.use({houseOpts: {cfg: {...FULL_CFG, house_image: picture}, time: AFTERNOON, theme, frozen: true}});

        test('every pane holds 4.5:1 for text and 3:1 for a large figure', async ({house}) => {
          await house.page.evaluate(b => localStorage.setItem('home-panel-blur', b), blur);
          await house.page.reload();
          const app = house.root().locator('.app');
          await expect(app).toHaveAttribute('data-blur', blur);
          await expect(app).toHaveAttribute('data-house', '');
          if (blur === 'light') await expect(app).toHaveCSS('--hp-frost-img', /^url\("blob:/);
          const failing: Record<string, unknown> = {};
          await eachShownTab(house, async tab => {
            // the pane has drawn: its first text is there, and the shell has had a frame to settle
            await house.page.evaluate(
              () => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))),
            );
            const texts = await collect(house, tab);
            // the pane's own texts: the header's chip, the sheets and the navigation do not count for it (the dock's buttons are icons, their names clipped to nothing)
            expect(texts.filter(t => t.inPane).length, `the ${tab} pane shows some text`).toBeGreaterThanOrEqual(1);
            // the dock's icons are marks, not texts: 3:1 over what is behind them (WCAG 1.4.11), the pill's glass and the page it floats over
            const icons = await collectDockIcons(house);
            expect(icons.length, `the dock shows its icons over the ${tab} pane`).toBeGreaterThanOrEqual(3);
            const bad = await shortfalls(house, [...texts, ...icons], await withoutText(house));
            if (bad.length) failing[tab] = bad;
          });
          expect(failing, 'texts under their contrast, by pane').toEqual({});
        });
      });
