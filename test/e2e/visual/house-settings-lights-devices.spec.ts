// House settings on its Scenes and modes, Lights and Devices sections (spec 42, Install 12), with saved options, on the tablet, light and dark, under both designs: one screenshot each. The house is the
// made-up full house with its light links; what the sections do is house-settings-lights-devices.spec.ts's.
// Baselines live in test/e2e/__screenshots__/visual/house-settings-lights-devices.spec.ts/ and are recorded only inside the Playwright image (Docker or `container`: npm run test:visual:update). None is
// committed with this ticket: they are recorded at the 3.1.0 re-record, so the `visual` job reports them missing until then.
import {test, expect, fontsLoaded} from '../fixtures';
import {AFTERNOON, LINK_CFG, VIEWPORTS} from '../houses';
import {settled} from './settle';

/** each section, and the element that says it has drawn */
const SECTIONS = {
  scenes: 'hp-field',
  lights: 'hp-light-links-field',
  devices: 'hp-device-list-field',
} as const;

for (const design of ['apple', 'material'] as const)
  for (const theme of ['light', 'dark'] as const)
    test.describe(`tablet, ${design}, ${theme}`, () => {
      test.use({
        viewport: VIEWPORTS.tablet,
        houseOpts: {
          cfg: {},
          sysdata: {home_panel_config: {version: 1, config: LINK_CFG}},
          theme,
          design,
          time: AFTERNOON,
          frozen: true,
        },
      });

      for (const [section, drawn] of Object.entries(SECTIONS))
        test(`House settings on ${section}`, async ({house}) => {
          await fontsLoaded(house);
          await house.root().locator('#gear').click();
          await house.root().locator('#setpop [data-house-settings]').click();
          await house.root().locator(`hp-house-settings .sec[data-section="${section}"]`).click();
          await expect(house.root().locator(`hp-house-settings ${drawn}`).first()).toBeVisible();
          await settled(house);
          await expect(house.page).toHaveScreenshot(`house-settings-${section}-tablet-${design}-${theme}.png`);
        });
    });
