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

const report = async (house: House, tag: string) => {
  const res = await new AxeBuilder({page: house.page}).include('home-panel').withRules(['button-name']).analyze();
  console.log(`PROBE ${tag} violations=${res.violations.length} incomplete=${res.incomplete.length}`);
  for (const v of [...res.violations, ...res.incomplete])
    for (const n of v.nodes)
      console.log(`PROBE ${tag} ${v.id} target=${JSON.stringify(n.target)} html=${n.html.slice(0, 400)} why=${n.any.map(a => a.message).join('|')}`);
  console.log(`PROBE ${tag} textless buttons: ${JSON.stringify(await buttons(house))}`);
};

for (const theme of ['light', 'dark'] as const)
  test.describe(theme, () => {
    test.use({houseOpts: {design: 'material', theme}});
    for (const image of [PICTURE, null]) {
      const tag = `${theme}/${image ? 'pic' : 'none'}`;
      test(`probe ${tag}`, async ({house}) => {
        await report(house, `${tag}/before-mount`);
        await mount(house, image);
        await report(house, `${tag}/just-mounted`);
        await house.page.waitForTimeout(1500);
        await report(house, `${tag}/after-1500ms`);
      });
    }
  });
