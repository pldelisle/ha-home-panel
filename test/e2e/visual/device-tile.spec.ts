// The device tile's kit page (spec 30 ticket A4, ADR 0044): every size, tone, state and drawn object, in light and dark, under both designs, one
// baseline per section. The page is test/e2e/kit.mjs over the made-up house (`harness.html?kit=1`); the rules it shows are device-tile.spec.ts's.
// Baselines live in test/e2e/__screenshots__/visual/device-tile.spec.ts/ and are recorded only inside the Playwright image (Docker or `container`:
// npm run test:visual:update); this ticket was written under the owner's rule of 2026-11-17 (no baselines recorded or compared by the agent), so
// the first run in the image records them.
import {test, expect, fontsLoaded} from '../fixtures';
import {AFTERNOON, VIEWPORTS} from '../houses';
import {openKit} from '../device-tile';

const SECTIONS = ['sizes', 'tones', 'states', 'objects'] as const;

for (const design of ['apple', 'material'] as const)
  for (const theme of ['light', 'dark'] as const)
    test.describe(`${design}, ${theme}`, () => {
      test.use({
        viewport: VIEWPORTS.tablet,
        houseOpts: {house: 'bare', theme, design, time: AFTERNOON, frozen: true},
      });

      for (const section of SECTIONS)
        test(`the kit's ${section}`, async ({house}) => {
          const kit = await openKit(house);
          await fontsLoaded(house);
          // the pointer leaves for the corner, so no hover layer is in the shot
          await house.page.mouse.move(0, 0);
          await expect(kit.locator(`.row[data-kit="${section}"]`)).toHaveScreenshot(
            `device-tile-${section}-${design}-${theme}.png`,
          );
        });
    });
