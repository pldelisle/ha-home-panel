// Text on glass is readable against what is behind it (Apple HIG audit 2026-12-06, finding 1, #1016). The DOM cannot say what a tinted, blurred tile
// shows behind its words (the wallpaper, the tone's wash, the blur), so this reads the screenshot's own pixels: it lists the text runs on a glass surface,
// takes a screenshot with every glyph made transparent (the ground exactly as painted, with no antialiased edge of the letters to confuse it), and for each
// run takes the quarter of the ground's pixels nearest the text colour in luminance (the worst part of an uneven ground) and scores its WCAG contrast
// with the text's computed colour. Under 4.5:1 fails; 3:1 from 24 px, or 18.66 px bold (the audit's px.py, in TypeScript).
// The image is decoded in the page (`createImageBitmap` over the screenshot's bytes), so no PNG library is needed. Only text with a solid colour
// (no alpha, no fade) that no picture or icon overlaps is sampled, and not a decorative glyph (`aria-hidden`). Home, Lights and Climate, on the tablet and
// the phone, and Security (the `cams` tab, where the door tiles are) on the tablet, in light and dark. `GLASS_TEXT_LOG=1` prints the lowest ratios.
import {test, expect, isPhone, type House} from './fixtures';
import {FULL_CFG, AFTERNOON} from './houses';

interface Run {
  i: number;
  text: string;
  sel: string;
  fg: [number, number, number];
  size: number;
  need: number;
  rect: [number, number, number, number];
}
interface Scored extends Run {
  ratio: number;
}

// runs in the page: lists the text runs on glass that can be sampled, and tags their elements `window.__glassRuns` so they can be scrolled to.
// A run's `i` belongs to its element for the whole test, not to its place in the list: a scroll can add or drop a run (a figure that fades as the page moves),
// and a place in the list would then hand one run's score to another
const LIST = () => {
  const host = document.querySelector('home-panel')!;
  const els: Element[] = [];
  const walk = (r: ShadowRoot | Element) => {
    for (const e of r.querySelectorAll('*')) {
      els.push(e);
      if (e.shadowRoot) walk(e.shadowRoot);
    }
  };
  walk(host.shadowRoot!);
  const parentOf = (e: Element): Element | null => e.parentElement ?? (e.getRootNode() as ShadowRoot).host ?? null;
  const up = (e: Element, fn: (u: Element) => boolean) => {
    for (let u: Element | null = e; u; u = parentOf(u)) {
      if (fn(u)) return true;
      if (u === host) break;
    }
    return false;
  };
  const pictures = els
    .filter(e => e.localName === 'svg' || e.localName === 'img' || e.localName === 'canvas' || e.localName === 'video')
    .map(e => e.getBoundingClientRect())
    .filter(r => r.width > 0 && r.height > 0);
  const runs: Run[] = [];
  const w = window as unknown as {__glassIds?: WeakMap<Element, number>; __glassRuns?: Map<number, Element>};
  const ids = (w.__glassIds ??= new WeakMap());
  const list = (w.__glassRuns ??= new Map());
  for (const n of els) {
    if (n.closest('svg') || n.localName === 'style' || n.localName === 'script') continue;
    // a drawn mark is no text to read (a tile's words are inside an aria-hidden face, its button names it), except a tile's chevron `›`: the one mark that says
    // the tile opens something, so it is scored as a graphic, at 3:1 (WCAG 1.4.11; #1025, audit 2026-12-06 item 7)
    const chevron =
      n.classList.contains('chev') && (n.getRootNode() as ShadowRoot).host?.localName === 'hp-device-tile';
    if (n.getAttribute('aria-hidden') === 'true' && !chevron) continue;
    const nodes = [...n.childNodes].filter(c => c.nodeType === 3 && c.textContent!.trim());
    if (!nodes.length) continue;
    // on glass: some surface above it blurs what is behind, or is the recipe's (`hp-glass`: opaque, and still the tile, under Increase Contrast)
    if (!up(n, u => (getComputedStyle(u).backdropFilter || 'none') !== 'none' || u.classList.contains('hp-glass')))
      continue;
    // visible, and not faded
    let faded = false;
    if (
      up(n, u => {
        const cs = getComputedStyle(u);
        if ((u as HTMLElement).hidden || u.hasAttribute('inert') || cs.display === 'none' || cs.visibility === 'hidden')
          return true;
        if (parseFloat(cs.opacity) < 1) faded = true;
        return false;
      })
    )
      continue;
    if (faded) continue;
    const m = getComputedStyle(n).color.match(/rgba?\(([^)]+)\)/);
    if (!m) continue;
    const p = m[1]
      .split(/[ ,/]+/)
      .filter(Boolean)
      .map(parseFloat);
    if (p.length > 3 && p[3] < 1) continue;
    const range = document.createRange();
    range.selectNodeContents(n);
    const r = range.getBoundingClientRect();
    if (r.width < 4 || r.height < 4) continue;
    // a picture or an icon over the text: its pixels are not the glass's
    if (pictures.some(q => q.left < r.right && q.right > r.left && q.top < r.bottom && q.bottom > r.top)) continue;
    const cs = getComputedStyle(n);
    const size = parseFloat(cs.fontSize);
    const weight = parseInt(cs.fontWeight) || 400;
    const tag = (e: Element) => e.localName + (e.classList.length ? '.' + [...e.classList].slice(0, 2).join('.') : '');
    let id = ids.get(n);
    if (id === undefined) {
      id = list.size;
      ids.set(n, id);
      list.set(id, n);
    }
    runs.push({
      i: id,
      text: nodes
        .map(c => c.textContent!.trim())
        .join(' ')
        .slice(0, 40),
      sel: `${tag(parentOf(n) ?? n)} > ${tag(n)}`,
      fg: [p[0], p[1], p[2]],
      size,
      need: chevron || size >= 24 || (size >= 18.66 && weight >= 700) ? 3 : 4.5,
      rect: [r.left, r.top, r.width, r.height],
    });
  }
  return runs;
};

// runs in the page: scores each run against the pixels of the screenshot (device pixels = CSS pixels: the config's scale factor is 1)
const SCORE = async ({png, runs}: {png: string; runs: Run[]}) => {
  const bytes = Uint8Array.from(atob(png), c => c.charCodeAt(0));
  const bmp = await createImageBitmap(new Blob([bytes], {type: 'image/png'}));
  const cv = new OffscreenCanvas(bmp.width, bmp.height);
  const ctx = cv.getContext('2d', {willReadFrequently: true})!;
  ctx.drawImage(bmp, 0, 0);
  const lin = (v: number) => {
    v /= 255;
    return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  };
  const lum = (c: number[]) => 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]);
  const out: {i: number; ratio: number}[] = [];
  for (const run of runs) {
    const [x, y, w, h] = run.rect.map(Math.round);
    if (x < 0 || y < 0 || x + w > bmp.width || y + h > bmp.height || w < 2 || h < 2) continue;
    const d = ctx.getImageData(x, y, w, h).data;
    const lf = lum(run.fg);
    const ground: number[] = [];
    for (let k = 0; k < d.length; k += 4) ground.push(lum([d[k], d[k + 1], d[k + 2]]));
    // the quarter of the ground nearest the text in luminance: the worst part of an uneven ground
    ground.sort((a, b) => Math.abs(a - lf) - Math.abs(b - lf));
    const lg = ground[Math.floor(ground.length / 4)];
    out.push({i: run.i, ratio: (Math.max(lf, lg) + 0.05) / (Math.min(lf, lg) + 0.05)});
  }
  return out;
};

// a screenshot with every glyph transparent: the ground behind the words as painted, blur, wash and wallpaper included
async function groundShot(house: House): Promise<Buffer> {
  const page = house.page;
  await page.evaluate(() => {
    const css =
      '*, *::before, *::after { color: transparent !important; -webkit-text-fill-color: transparent !important; text-shadow: none !important; transition: none !important; }';
    const roots: ShadowRoot[] = [];
    const walk = (r: ShadowRoot | Element) => {
      for (const e of r.querySelectorAll('*'))
        if (e.shadowRoot) {
          roots.push(e.shadowRoot);
          walk(e.shadowRoot);
        }
    };
    const host = document.querySelector('home-panel')!;
    roots.push(host.shadowRoot!);
    walk(host.shadowRoot!);
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(css);
    const w = window as unknown as {__glassHidden: [ShadowRoot, CSSStyleSheet[]][]};
    w.__glassHidden = roots.map(r => [r, [...r.adoptedStyleSheets]]);
    for (const r of roots) r.adoptedStyleSheets = [...r.adoptedStyleSheets, sheet];
  });
  await page.waitForTimeout(60);
  const png = await page.screenshot();
  await page.evaluate(() => {
    const w = window as unknown as {__glassHidden: [ShadowRoot, CSSStyleSheet[]][]};
    for (const [r, sheets] of w.__glassHidden) r.adoptedStyleSheets = sheets;
  });
  return png;
}

// scores every sampleable run of the open page, scrolling each one that is off screen into view first
async function measure(house: House): Promise<Scored[]> {
  const page = house.page;
  const all = await page.evaluate(LIST);
  const done = new Map<number, number>();
  const rest = new Set(all.map(r => r.i));
  for (let pass = 0; pass < 8 && rest.size; pass++) {
    const runs = await page.evaluate(LIST).then(rs => rs.filter(r => rest.has(r.i)));
    if (!runs.length) break;
    // a run keeps its `i` from pass to pass (LIST), so a run a scroll adds or drops moves no other's score
    const png = (await groundShot(house)).toString('base64');
    const scored = await page.evaluate(SCORE, {png, runs});
    for (const s of scored) {
      done.set(s.i, s.ratio);
      rest.delete(s.i);
    }
    const next = [...rest][0];
    if (next === undefined) break;
    await page.evaluate(i => {
      (window as unknown as {__glassRuns: Map<number, Element>}).__glassRuns.get(i)!.scrollIntoView({block: 'center'});
    }, next);
    await page.waitForTimeout(150);
    // an element that cannot reach the screen is not sampled
    const before = rest.size;
    if (pass > 0 && before === rest.size && scored.length === 0) rest.delete(next);
  }
  return all.filter(r => done.has(r.i)).map(r => ({...r, ratio: done.get(r.i)!}));
}

for (const theme of ['light', 'dark'] as const) {
  // Increase Contrast is the preference Playwright can emulate; it turns the glass fill opaque as Reduce Transparency does (glass.css), and the words must hold there too
  for (const contrast of [false, true]) {
    test.describe(`text on glass, ${theme}${contrast ? ', Increase Contrast' : ''}`, () => {
      test.use({houseOpts: {cfg: FULL_CFG, theme, time: AFTERNOON, frozen: true}});

      for (const tab of contrast ? ['lights', 'climate'] : ['home', 'lights', 'climate', 'cams']) {
        test(`${tab} reads against what is behind it`, async ({house}) => {
          // the phone's tab bar has four tabs; Security is under More there, and its door row is on Home
          test.skip(tab === 'cams' && isPhone(house), 'Security is a tab of the tablet');
          if (contrast) await house.page.emulateMedia({contrast: 'more'});
          await house.tab(tab);
          await house.page.waitForTimeout(800);
          const scored = await measure(house);
          // a page with glass text and none of it sampled would pass for nothing
          expect(scored.length, 'text runs sampled').toBeGreaterThan(5);
          if (process.env.GLASS_TEXT_LOG) {
            for (const s of [...scored].sort((a, b) => a.ratio - b.ratio).slice(0, 12)) {
              console.log(
                `GLASS ${theme} ${contrast ? 'more ' : ''}${tab} ${s.ratio.toFixed(2)}/${s.need} ${s.size}px ${s.sel} "${s.text}"`,
              );
            }
          }
          const low = scored.filter(s => s.ratio < s.need);
          expect(
            low.map(
              s => `${s.ratio.toFixed(2)} < ${s.need}: ${s.sel} "${s.text}" (${s.size}px, rgb(${s.fg.join(' ')}))`,
            ),
            'text on glass under its contrast',
          ).toEqual([]);
        });
      }
    });
  }
}
