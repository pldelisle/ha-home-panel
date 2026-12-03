// House settings on its Rooms section (spec 42, Install 11), the rooms arranged with an icon and a picture, on the tablet and the phone, light and dark: one screenshot each. The house is the made-up full house;
// what the section does is house-settings-rooms.spec.ts's.
// Baselines live in test/e2e/__screenshots__/visual/house-settings-rooms.spec.ts/ and are recorded only inside the Playwright image (Docker or `container`: npm run test:visual:update). None is committed with this
// ticket: they are recorded at the 3.1.0 re-record, so the `visual` job reports them missing until then.
import {test, expect, fontsLoaded} from '../fixtures';
import {AFTERNOON, FULL_CFG, VIEWPORTS} from '../houses';
import {settled} from './settle';

const ROOMS = {
  ...FULL_CFG,
  rooms: [{climate: 'climate.office', icon: 'desk'}, 'climate.living_room', 'climate.bedroom'],
};

for (const viewport of ['tablet', 'phone'] as const)
  for (const theme of ['light', 'dark'] as const)
    test.describe(`${viewport}, ${theme}`, () => {
      test.use({
        viewport: VIEWPORTS[viewport],
        houseOpts: {
          cfg: {},
          sysdata: {home_panel_config: {version: 1, config: ROOMS}},
          theme,
          time: AFTERNOON,
          frozen: true,
        },
      });

      test('House settings on Rooms', async ({house}) => {
        await fontsLoaded(house);
        await house.root().locator('#gear').click();
        await house.root().locator('#setpop [data-house-settings]').click();
        if (viewport === 'phone')
          await house.root().locator('hp-house-settings select.secselect').selectOption('rooms');
        else await house.root().locator('hp-house-settings .sec[data-section="rooms"]').click();
        await expect(house.root().locator('hp-house-settings hp-rooms-editor .room').first()).toBeVisible();
        await settled(house);
        await expect(house.page).toHaveScreenshot(`house-settings-rooms-${viewport}-${theme}.png`);
      });
    });
