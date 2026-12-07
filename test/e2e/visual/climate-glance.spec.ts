// Spec 48's Climate at a glance, one screenshot each: the bar's opening pill with the front door open 12 minutes while the living room heats (tablet light in English, phone dark in French).
// The clock is frozen so the pill's minutes are the same on every run; the door is opened 12 minutes before it.
// Baselines live in test/e2e/__screenshots__/visual/climate-glance.spec.ts/ and are recorded only inside the Playwright image (Docker or `container`).
import {test, expect, fontsLoaded} from '../fixtures';
import {AFTERNOON, FULL_CFG, KEEP_ENGLISH_NAMES, VIEWPORTS} from '../houses';
import {settled} from './settle';

for (const [viewport, theme, lang] of [
  ['tablet', 'light', 'en'],
  ['phone', 'dark', 'fr'],
] as const)
  test.describe(`Climate, an opening, ${viewport}, ${theme}, ${lang}`, () => {
    test.use({
      viewport: VIEWPORTS[viewport],
      houseOpts: {
        cfg: {...FULL_CFG, ...(lang === 'fr' ? {names: KEEP_ENGLISH_NAMES} : {})},
        lang,
        theme,
        time: AFTERNOON,
        frozen: true,
      },
    });

    test('the front door open while the heat runs', async ({house}) => {
      await fontsLoaded(house);
      await house.tab('climate');
      await house.setStateSince('binary_sensor.front_door', {state: 'on'}, 12 * 60_000);
      await expect(house.root().locator('#pane-climate hp-climate-opening .chip')).toBeVisible();
      await settled(house);
      await expect(house.page).toHaveScreenshot(`climate-opening-${viewport}-${theme}-${lang}.png`);
    });
  });
