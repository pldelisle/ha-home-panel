// TEMPORARY probe for #1003: what WebKit reports for the charger tile's amps. Removed in the next commit.
import {test, expect, phoneOnly} from './fixtures';
import {FULL_CFG} from './houses';

const keptClass = {
  items: ['car:hero', 'car:charger'].map(key => ({key, size: key === 'car:hero' ? 'l' : 'w'})),
  hidden: [],
};
test.use({houseOpts: {cfg: FULL_CFG, sysdata: {home_panel: {layouts: {car: {tablet: keptClass, phone: keptClass}}}}}});

test('probe: the charger tile amps in WebKit', async ({house}) => {
  phoneOnly();
  await house.tab('car');
  const tile = house.root().locator('#pane-car hp-dashboard-pane hp-car-item[data-key="car:charger"]');
  await expect(tile.getByRole('radio', {includeHidden: true})).toHaveCount(4);
  const info = await tile.evaluate(el => {
    const dt = el.shadowRoot!.querySelector('hp-device-tile') as HTMLElement;
    const ctl = el.shadowRoot!.querySelector('.ctl') as HTMLElement;
    const wrapper = dt.shadowRoot!.querySelector('.controls') as HTMLElement;
    const r = (e: Element) => {
      const b = e.getBoundingClientRect();
      return `${b.width}x${b.height}`;
    };
    return {
      tileBox: r(dt),
      controlsWrapperDisplay: getComputedStyle(wrapper).display,
      controlsWrapperBox: r(wrapper),
      ctlBox: r(ctl),
      ctlDisplay: getComputedStyle(ctl).display,
      ctlCheckVisibility: typeof ctl.checkVisibility === 'function' ? ctl.checkVisibility() : 'n/a',
      ua: navigator.userAgent,
    };
  });
  console.log('PROBE1003 ' + JSON.stringify(info));
  const visibleByRole = await tile.getByRole('radio').count();
  console.log('PROBE1003 getByRole(radio) count (hidden excluded) = ' + visibleByRole);
  await house.page.screenshot({path: 'test-results/probe-1003.png'});
});
