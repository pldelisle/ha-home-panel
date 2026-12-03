// House settings on its Sensors and devices section and on The house (spec 42, Install 10), with the full house's options saved, on the tablet and the phone: one screenshot each.
// The house is the made-up full house with a house picture; what the sections do is house-settings-entities.spec.ts's.
// Baselines live in test/e2e/__screenshots__/visual/house-settings-sections.spec.ts/ and are recorded only inside the Playwright image (Docker or `container`: npm run test:visual:update). None is committed with this
// ticket: they are recorded at the 3.1.0 re-record, so the `visual` job reports them missing until then.
import {test, expect, fontsLoaded} from '../fixtures';
import {AFTERNOON, FULL_CFG, VIEWPORTS} from '../houses';
import {settled} from './settle';

const CONFIG = {...FULL_CFG, house_image: {day: '/wallpapers/house-day.svg', night: '/wallpapers/house-night.svg'}};

for (const viewport of ['tablet', 'phone'] as const)
  test.describe(viewport, () => {
    test.use({
      viewport: VIEWPORTS[viewport],
      houseOpts: {cfg: {}, sysdata: {home_panel_config: {version: 1, config: CONFIG}}, time: AFTERNOON, frozen: true},
    });

    for (const [section, ready] of [
      ['entities', 'hp-config-form hp-entity-picker'],
      ['house', 'hp-house-image-field'],
    ] as const)
      test(`House settings on ${section}`, async ({house}) => {
        await fontsLoaded(house);
        await house.root().locator('#gear').click();
        await house.root().locator('#setpop [data-house-settings]').click();
        const settings = house.root().locator('hp-house-settings');
        if (viewport === 'phone') await settings.locator('select.secselect').selectOption(section);
        else await settings.locator(`.sec[data-section="${section}"]`).click();
        await expect(settings.locator(ready).first()).toBeVisible();
        await settled(house);
        await expect(house.page).toHaveScreenshot(`house-settings-${section}-${viewport}.png`);
      });
  });
