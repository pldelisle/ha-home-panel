// TEMPORARY probe for #1004: prints the nodes axe's button-name finds in WebKit. Removed before merge.
import AxeBuilder from '@axe-core/playwright';
import {test, fontsLoaded, type House} from './fixtures';

test.beforeEach(({house}) => fontsLoaded(house));

const PICTURE = `data:image/svg+xml;utf8,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="640" height="400"><rect width="640" height="400" fill="#e8d9b8"/></svg>',
)}`;

const mount = (house: House, image: string | null) =>
  house.page.evaluate(image => {
    const frame = document.querySelector('home-panel')!.shadowRoot!.querySelector('.app')!;
    const card = Object.assign(document.createElement('hp-room-card'), {
      areaId: 'living_room',
      name: 'Living room',
      icon: 'sofa',
      image,
      figures: ['21°'],
      capsules: [{icon: 'bulb', label: '2 lights on'}],
    });
    card.id = 'probe-room';
    card.style.cssText = 'position:fixed;left:20px;top:20px;width:300px;height:180px;z-index:50';
    frame.append(card);
  }, image);

// every button in every shadow root: its name sources and what axe's text check would see
const buttons = (house: House) =>
  house.page.evaluate(() => {
    const out: unknown[] = [];
    const walk = (root: Document | ShadowRoot | Element) => {
      root.querySelectorAll('*').forEach(el => {
        if (el instanceof HTMLButtonElement || el.getAttribute('role') === 'button') {
          const r = el.getBoundingClientRect();
          const s = getComputedStyle(el);
          const label = el.getAttribute('aria-label');
          const lb = el.getAttribute('aria-labelledby');
          const text = (el.textContent ?? '').trim();
          if (!label && !lb && !el.getAttribute('title') && !text)
            out.push({html: el.outerHTML.slice(0, 300), w: r.width, h: r.height, vis: s.visibility, disp: s.display, text});
        }
        if (el.shadowRoot) walk(el.shadowRoot);
      });
    };
    walk(document);
    return out;
  });

const diag = (house: House) =>
  house.page.evaluate(() => {
    const flat = (n: Node): Element | null =>
      n instanceof ShadowRoot ? n.host : (n.parentNode as Node | null) instanceof ShadowRoot ? (n.parentNode as ShadowRoot).host : (n.parentElement ?? null);
    const found: Element[] = [];
    const walk = (root: Document | ShadowRoot) => {
      root.querySelectorAll('*').forEach(el => {
        if (el.matches('button.hsen, button.hroom, button.scenetile, .hh')) found.push(el);
        if (el.shadowRoot) walk(el.shadowRoot);
      });
    };
    walk(document);
    const describe = (el: Element) => {
      const r = el.getBoundingClientRect();
      const s = getComputedStyle(el);
      return `${el.localName}.${el.className}[${r.width.toFixed(0)}x${r.height.toFixed(0)}@${r.left.toFixed(0)},${r.top.toFixed(0)}] disp=${s.display} vis=${s.visibility} op=${s.opacity} ov=${s.overflow} cv=${s.contentVisibility} ah=${el.getAttribute('aria-hidden')} inert=${el.hasAttribute('inert')} pos=${s.position}`;
    };
    return found.slice(0, 4).map(el => {
      const chain: string[] = [];
      for (let n: Element | null = el, k = 0; n && k < 14; n = flat(n), k++) chain.push(describe(n));
      const kids = [...el.querySelectorAll('*')].slice(0, 6).map(describe);
      return {chain, kids, text: (el.textContent ?? '').trim().slice(0, 40), fonts: [...document.fonts].filter(f => f.status !== 'loaded').length};
    });
  });

const axeButtons = async (house: House) => {
  const res = await new AxeBuilder({page: house.page}).include('home-panel').withRules(['button-name']).analyze();
  return res.violations.flatMap(v => v.nodes.map(n => JSON.stringify(n.target)));
};

const settled = (house: House) =>
  house.page.evaluate(() =>
    Promise.all(
      document
        .getAnimations()
        .filter(a => a.effect?.getComputedTiming().iterations !== Infinity)
        .map(a => a.finished.catch(() => undefined)),
    ),
  );

for (const theme of ['light', 'dark'] as const)
  test.describe(theme, () => {
    test.use({houseOpts: {design: 'material', theme}});
    for (const image of [PICTURE, null]) {
      const tag = `${theme}/${image ? 'pic' : 'none'}`;
      test(`probe ${tag}`, async ({house}) => {
        await mount(house, image);
        const d = await diag(house);
        const found = await axeButtons(house);
        console.log(`PROBE2 ${tag} raw: found=${found.length} ${found.length ? JSON.stringify(found) : ''} diag=${found.length ? JSON.stringify(d) : ''}`);
      });
      test(`settled ${tag}`, async ({house}) => {
        await mount(house, image);
        await settled(house);
        const found = await axeButtons(house);
        console.log(`PROBE2 ${tag} settled: found=${found.length} ${found.join(' ')}`);
      });
    }
  });
