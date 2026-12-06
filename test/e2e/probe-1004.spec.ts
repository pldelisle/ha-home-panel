// TEMPORARY probe for #1004. Removed before merge.
import AxeBuilder from '@axe-core/playwright';
import {test, fontsLoaded, panelSettled, type House} from './fixtures';

test.beforeEach(({house}) => fontsLoaded(house));
test.use({houseOpts: {design: 'material', theme: 'light'}});

const sample = (house: House) =>
  house.page.evaluate(() => {
    const deep = (sel: string, root: Document | ShadowRoot = document): Element | null => {
      const hit = root.querySelector(sel);
      if (hit) return hit;
      for (const el of root.querySelectorAll('*')) {
        if (el.shadowRoot) {
          const r = deep(sel, el.shadowRoot);
          if (r) return r;
        }
      }
      return null;
    };
    // the flat-tree parent: a slotted node's slot, a shadow root's host
    const up = (n: Node): Element | null => {
      if (n instanceof Element && n.assignedSlot) return n.assignedSlot;
      const p = n.parentNode;
      if (!p) return null;
      return p instanceof ShadowRoot ? p.host : p instanceof Element ? p : null;
    };
    const vis = (el: Element) => getComputedStyle(el).visibility;
    const culprit = (el: Element | null) => {
      for (let n: Element | null = el; n; n = up(n)) {
        const parent = up(n);
        if (vis(n) === 'hidden' && (!parent || vis(parent) !== 'hidden'))
          return `${n.localName}#${n.id}.${n.className}[${[...n.attributes].map(a => a.name).join(',')}]`;
      }
      return 'none';
    };
    return {
      t: Math.round(performance.now()),
      sec: culprit(deep('.seccard')),
      room: culprit(deep('button.hroom')),
      scene: culprit(deep('.scenetile')),
    };
  });

test('timeline', async ({house}) => {
  await house.page.evaluate(() => {
    const frame = document.querySelector('home-panel')!.shadowRoot!.querySelector('.app')!;
    const card = Object.assign(document.createElement('hp-room-card'), {
      areaId: 'living_room',
      name: 'Living room',
      icon: 'sofa',
      image: null,
      figures: ['21°'],
      capsules: [],
    });
    card.style.cssText = 'position:fixed;left:20px;top:20px;width:300px;height:180px;z-index:50';
    frame.append(card);
  });
  const lines: string[] = [];
  for (let i = 0; i < 60; i++) {
    const s = await sample(house);
    const r = await new AxeBuilder({page: house.page}).include('home-panel').withRules(['button-name']).analyze();
    lines.push(`${JSON.stringify(s)} axe=${r.violations.flatMap(v => v.nodes).length}`);
    if (i === 30) {
      await panelSettled(house);
      lines.push('-- panelSettled returned');
    }
    await house.page.waitForTimeout(30);
  }
  console.log('PROBE5\n' + lines.join('\n'));
});
