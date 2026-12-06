// TEMPORARY PROBE for #1001: removed before the pull request lands.
import {test, expect, tabletOnly, type House} from './fixtures';
import {FULL_CFG} from './houses';

const where = (house: House) =>
  house.page.evaluate(() => {
    const out: string[] = [];
    let el: Element | null = document.activeElement;
    while (el) {
      out.push(
        el.tagName.toLowerCase() +
          (el.id ? '#' + el.id : '') +
          (typeof el.className === 'string' && el.className ? '.' + el.className.split(' ').join('.') : ''),
      );
      el = el.shadowRoot ? el.shadowRoot.activeElement : null;
    }
    return out.join(' > ');
  });

const state = (house: House) =>
  house.page.evaluate(() => {
    const hp = document.querySelector('home-panel')!;
    const tile = hp.shadowRoot!.querySelector('hp-glance-tile');
    const dt = tile?.shadowRoot?.querySelector('hp-device-tile');
    const tap = dt?.shadowRoot?.querySelector('button.tap');
    const cs = tap ? getComputedStyle(tap) : null;
    const pane = hp.shadowRoot!.querySelector('#pane-home');
    const pcs = pane ? getComputedStyle(pane) : null;
    const anims = (document.getAnimations() as Animation[]).length;
    const fam = [...(document.fonts as unknown as Set<FontFace>)].map(f => `${f.family}:${f.status}`).join(',');
    return `tap vis=${cs?.visibility} op=${cs?.opacity} disp=${cs?.display} pane vis=${pcs?.visibility} op=${pcs?.opacity} cv=${pcs?.contentVisibility} anims=${anims} fonts=${fam}`;
  });

for (const delay of [0, 150, 400, 800, 1500]) {
  test.describe(`delay ${delay}`, () => {
    test.use({houseOpts: {cfg: FULL_CFG, design: 'material'}});
    test('walk', async ({house}) => {
      tabletOnly();
      await house.page.waitForTimeout(delay);
      console.log(`PROBE d${delay} state: ${await state(house)}`);
      await house.root().locator('#rail .rtab[tabindex="0"]').focus();
      await house.page.keyboard.press('Tab');
      const a = await where(house);
      await house.page.keyboard.press('Shift+Tab');
      const b = await where(house);
      console.log(`PROBE d${delay} Tab -> ${a} ; Shift+Tab -> ${b}`);
      console.log(`PROBE d${delay} state after: ${await state(house)}`);
      expect(1).toBe(1);
    });
  });
}
