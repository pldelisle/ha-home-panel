// The Automations tab on a day when some runs did not run (spec 35, "Why didn't it run?"): the Today card's dots with a reason,
// the dashed mark of a missed run in its legend and the "Didn't run" list under it, on a tablet in both themes and languages and
// on a phone in light English. Baselines live in test/e2e/__screenshots__/visual/automations.spec.ts/ and are recorded only inside
// the Playwright image (Docker or `container`: npm run test:visual:update); a difference is either fixed or approved by updating
// them in the same pull request.
import {test, expect, fontsLoaded, type House} from '../fixtures';
import {AFTERNOON, FULL_CFG, KEEP_ENGLISH_NAMES, VIEWPORTS, WHY_AUTOMATIONS} from '../houses';
import {settled} from './settle';

test.beforeEach(({house}) => fontsLoaded(house));

const shoot = async (house: House, name: string, withFlow: boolean) => {
  await expect(house.root().locator('#pane-auto hp-run-timeline .aunot')).toBeVisible();
  // the Last completed card draws its flow once Mermaid's chunk has loaded: wait for every flow box to hold its drawing
  if (withFlow) {
    await expect(house.root().locator('#pane-auto .augraph svg').first()).toBeVisible({timeout: 10_000});
    await expect(house.root().locator('#pane-auto .augraph:not([data-drawn])')).toHaveCount(0);
  }
  await settled(house);
  await expect(house.page).toHaveScreenshot(name);
};

for (const theme of ['light', 'dark'] as const) {
  for (const lang of ['en', 'fr'] as const) {
    test.describe(`why it did not run, tablet, ${theme}, ${lang}`, () => {
      test.use({
        viewport: VIEWPORTS.tablet,
        houseOpts: {
          cfg: lang === 'fr' ? {...FULL_CFG, names: KEEP_ENGLISH_NAMES} : FULL_CFG,
          theme,
          lang,
          time: AFTERNOON,
          frozen: true,
          automations: WHY_AUTOMATIONS,
        },
      });
      test('the Today card with its "Didn’t run" list', async ({house}) => {
        await house.tab('auto');
        await shoot(house, `auto-why-tablet-${theme}-${lang}.png`, true);
      });
    });
  }
}

test.describe('why it did not run, phone, light, en', () => {
  test.use({
    viewport: VIEWPORTS.phone,
    houseOpts: {cfg: FULL_CFG, theme: 'light', time: AFTERNOON, frozen: true, automations: WHY_AUTOMATIONS},
  });
  test('the Today card with its "Didn’t run" list', async ({house}) => {
    await house.root().locator('#moretab').click();
    await house.root().locator('#morelist hp-stat-tile[key="auto"] button').click();
    await expect(house.root().locator('#pane-auto')).toBeVisible();
    await shoot(house, 'auto-why-phone-light-en.png', false);
  });
});
