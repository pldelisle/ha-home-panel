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
    const vis = (el: Element | null) => (el ? getComputedStyle(el).visibility : 'none');
    const sec = deep('.seccard');
    const host = sec?.getRootNode() instanceof ShadowRoot ? (sec.getRootNode() as ShadowRoot).host : null;
    const room = deep('button.hroom');
    const scene = deep('.scenetile');
    const hhome = deep('#hhome');
    return {
      t: Math.round(performance.now()),
      hhomeUnsettled: hhome?.hasAttribute('data-unsettled'),
      held: !!deep('[data-config-held]'),
      sec: vis(sec),
      host: vis(host),
      secCV: sec ? (sec as HTMLElement).checkVisibility({visibilityProperty: true}) : null,
      room: vis(room),
      scene: vis(scene),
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
  for (let i = 0; i < 24; i++) {
    const s = await sample(house);
    const r = await new AxeBuilder({page: house.page}).include('home-panel').withRules(['button-name']).analyze();
    lines.push(`${JSON.stringify(s)} axe=${r.violations.flatMap(v => v.nodes).length}`);
    if (i === 4) {
      await panelSettled(house);
      lines.push('-- panelSettled returned');
    }
    await house.page.waitForTimeout(100);
  }
  console.log('PROBE5\n' + lines.join('\n'));
});
