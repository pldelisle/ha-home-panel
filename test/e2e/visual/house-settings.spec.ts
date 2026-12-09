// House settings on its People section (spec 42, Install 9), under each of the three sources (the YAML block, the saved options, nothing set), on the tablet and the phone, light and dark, under both
// designs: one screenshot each. The house is the made-up full house; what the sheet does is house-settings.spec.ts's.
// Baselines live in test/e2e/__screenshots__/visual/house-settings.spec.ts/ and are recorded only inside the Playwright image (Docker or `container`: npm run test:visual:update). None is committed with this
// ticket: they are recorded at the 3.1.0 re-record, so the `visual` job reports them missing until then.
import {test, expect, fontsLoaded} from '../fixtures';
import {AFTERNOON, FULL_CFG, VIEWPORTS} from '../houses';
import {settled} from './settle';

const SOURCES = {
  yaml: {cfg: FULL_CFG},
  saved: {cfg: {}, sysdata: {home_panel_config: {version: 1, config: FULL_CFG}}},
  none: {cfg: {}},
} as const;

for (const viewport of ['tablet', 'phone'] as const)
  for (const design of ['apple', 'material'] as const)
    for (const theme of ['light', 'dark'] as const)
      test.describe(`${viewport}, ${design}, ${theme}`, () => {
        test.use({viewport: VIEWPORTS[viewport]});

        for (const [source, opts] of Object.entries(SOURCES))
          test.describe(source, () => {
            test.use({houseOpts: {...opts, theme, design, time: AFTERNOON, frozen: true}});

            test(`House settings on People, ${source}`, async ({house}) => {
              await fontsLoaded(house);
              await house.root().locator('#gear').click();
              await house.root().locator('#setpop [data-house-settings]').click();
              await house.root().locator('hp-house-settings .sec[data-section="people"]').click();
              await expect(house.root().locator('hp-house-settings hp-people-field')).toBeVisible();
              await settled(house);
              await expect(house.page).toHaveScreenshot(
                `house-settings-people-${source}-${viewport}-${design}-${theme}.png`,
              );
            });
          });
      });
