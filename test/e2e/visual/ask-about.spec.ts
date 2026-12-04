// Ask about (spec 36, #603, #604), one screenshot each: the Ask sheet opened on a room, with its chip and its opening comparison, on the tablet and the phone, light and dark, in English and French;
// and Climate's room sheet with its Ask about button after the range tabs, light and dark, in English. The full test house has no `ask` block, so no other baseline draws a button.
// Baselines live in test/e2e/__screenshots__/visual/ask-about.spec.ts/ and are recorded only inside the Playwright image (Docker or `container`).
import {test, expect, fontsLoaded, type House} from '../fixtures';
import {AI_TASK, ASK_CFG, askSheet, chartDrawn, withAsk} from '../ask';
import {AFTERNOON, KEEP_ENGLISH_NAMES, VIEWPORTS} from '../houses';
import {settled} from './settle';

test.beforeEach(({house}) => fontsLoaded(house));

const climateSheets = (house: House) => house.root().locator('#pane-climate hp-climate-pane');

/** Opens the bedroom's sheet from its Climate tile. */
const openBedroom = async (house: House) => {
  await house.tab('climate');
  await house.root().locator('#pane-climate hp-dashboard-pane hp-device-tile[data-key="bedroom"] button.tap').click();
  await expect(climateSheets(house).locator('hp-sheet')).toHaveAttribute('open', '');
  await expect(climateSheets(house).locator('hp-sheet hp-ask-about button')).toBeVisible();
};

for (const viewport of ['tablet', 'phone'] as const) {
  test.describe(viewport, () => {
    test.use({viewport: VIEWPORTS[viewport]});

    for (const theme of ['light', 'dark'] as const) {
      for (const lang of ['en', 'fr'] as const) {
        test.describe(`${theme}, ${lang}`, () => {
          test.use({
            houseOpts: {
              cfg: {...ASK_CFG, ...(lang === 'fr' ? {names: KEEP_ENGLISH_NAMES} : {})},
              aiTask: AI_TASK,
              lang,
              theme,
              time: AFTERNOON,
              frozen: true,
              longRecorder: true,
            },
          });

          test('the Ask sheet opened on a room', async ({house}) => {
            await withAsk(house);
            await openBedroom(house);
            await climateSheets(house).locator('hp-sheet hp-ask-about button').click();
            await expect(askSheet(house).locator('#ask-scope')).toBeVisible();
            await expect(askSheet(house).locator('#ask-second')).toBeVisible();
            await chartDrawn(house);
            await settled(house);
            await expect(house.page).toHaveScreenshot(`ask-about-${viewport}-${theme}-${lang}.png`);
          });

          if (lang === 'en')
            test("Climate's room sheet with its button", async ({house}) => {
              await withAsk(house);
              await openBedroom(house);
              await expect(climateSheets(house).locator('hp-climate-detail hp-chart .apexcharts-canvas')).toBeVisible();
              await settled(house);
              await expect(house.page).toHaveScreenshot(`climate-ask-about-${viewport}-${theme}-en.png`);
            });
        });
      }
    }
  });
}
