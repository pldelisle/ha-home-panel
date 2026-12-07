// A dock button's menu (spec 50, ADR 0071), open: the Lights button's All off and scenes over the bottom dock (tablet, light and dark), beside the named side dock (tablet, light, French), under Material's rail (tablet, light) and
// above the phone's bar (light). The menu is opened by a right click, which needs no clock; every other baseline stays as it is, since nothing changes until a hold.
// Baselines live in test/e2e/__screenshots__/visual/dock-hold.spec.ts/ and are recorded only inside the Playwright image (Docker or `container`: npm run test:visual:update -- -g "dock hold"); this pull request records none, CI's runner does.
import {test, expect, fontsLoaded, panelSettled, type House} from '../fixtures';
import {AFTERNOON, FULL_CFG, KEEP_ENGLISH_NAMES, VIEWPORTS} from '../houses';
import {settled} from './settle';

test.beforeEach(({house}) => fontsLoaded(house));

const openMenu = async (house: House, name: string | RegExp) => {
  await panelSettled(house);
  await house.root().locator('#tab-lights').click({button: 'right'});
  await expect(house.root().getByRole('menu', {name})).toBeVisible();
  await settled(house);
};

test.describe('dock hold, tablet, bottom dock', () => {
  test.use({viewport: VIEWPORTS.tablet});
  for (const theme of ['light', 'dark'] as const) {
    test.describe(theme, () => {
      test.use({houseOpts: {cfg: FULL_CFG, theme, time: AFTERNOON, frozen: true}});
      test('the Lights menu open', async ({house}) => {
        await openMenu(house, 'Lights quick actions');
        await expect(house.page).toHaveScreenshot(`dock-hold-tablet-${theme}-en.png`);
      });
    });
  }
});

test.describe('dock hold, tablet, named side dock, French', () => {
  test.use({
    viewport: VIEWPORTS.tablet,
    houseOpts: {
      cfg: {...FULL_CFG, names: KEEP_ENGLISH_NAMES},
      time: AFTERNOON,
      frozen: true,
      dock: 'side-labels',
      lang: 'fr',
    },
  });
  test('the Lights menu open', async ({house}) => {
    await openMenu(house, /^Actions rapides/);
    await expect(house.page).toHaveScreenshot('dock-hold-side-labels-tablet-light-fr.png');
  });
});

test.describe('dock hold, Material, tablet rail', () => {
  test.use({
    viewport: VIEWPORTS.tablet,
    houseOpts: {cfg: FULL_CFG, time: AFTERNOON, frozen: true, design: 'material'},
  });
  test('the Lights menu open', async ({house}) => {
    await openMenu(house, 'Lights quick actions');
    await expect(house.page).toHaveScreenshot('dock-hold-material-tablet-light-en.png');
  });
});

test.describe('dock hold, phone bar', () => {
  test.use({viewport: VIEWPORTS.phone, houseOpts: {cfg: FULL_CFG, time: AFTERNOON, frozen: true}});
  test('the Lights menu open', async ({house}) => {
    await openMenu(house, 'Lights quick actions');
    await expect(house.page).toHaveScreenshot('dock-hold-phone-light-en.png');
  });
});
