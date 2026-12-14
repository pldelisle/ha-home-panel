// The Thread signal (spec 56): the Thread card on the Network page, the Thread sheet (by router) and the device sheet of the Garage door sensor with its two directions and its 24-hour chart, in the Thread test house (test/houses/thread.mjs),
// on a tablet and a phone, light and dark, in English, and in Québec French, light. The clock is frozen so that "read 1 min ago" and the chart's axis are the same pixels on every run.
// Baselines live in test/e2e/__screenshots__/visual/thread.spec.ts/ and are recorded only inside the Playwright image (Docker or `container`: npm run test:visual:update). None is committed with this change: they are recorded from CI's artifact,
// so the first visual run reports them missing by design.
import {test, expect, fontsLoaded, type House} from '../fixtures';
import {AFTERNOON, VIEWPORTS} from '../houses';
import {settled} from './settle';

const card = (house: House) => house.root().locator('#pane-network hp-thread-card');
const sheet = (house: House) => house.root().locator('hp-thread-sheet');
const device = (house: House) => house.root().locator('hp-thread-device');

/** The card, scrolled into the page and at rest. */
const showCard = async (house: House) => {
  await fontsLoaded(house);
  await house.tab('network');
  await expect(card(house).locator('button.th-row').first()).toBeVisible();
  await card(house).scrollIntoViewIfNeeded();
  await settled(house);
};

/** The sheet over the page, by router, with its first group drawn. */
const showSheet = async (house: House) => {
  await fontsLoaded(house);
  await house.tab('network');
  await card(house)
    .getByRole('button', {name: /^(See all|Voir les) 10/})
    .click();
  await expect(sheet(house).locator('section.th-group').first()).toBeVisible();
  await settled(house);
};

/** The Garage door sensor's sheet, with its chart drawn. */
const showDevice = async (house: House) => {
  await showSheet(house);
  await sheet(house).locator('button.th-row[data-key="n_garage_door_sensor"]').click();
  await expect(device(house).locator('hp-chart .apexcharts-canvas')).toBeVisible();
  await settled(house);
};

const VIEWS = [
  ['tablet', VIEWPORTS.tablet],
  ['phone', VIEWPORTS.phone],
] as const;

for (const [name, viewport] of VIEWS)
  for (const theme of ['light', 'dark'] as const)
    test.describe(`${name}, ${theme}, en`, () => {
      test.use({viewport, houseOpts: {house: 'thread', theme, time: AFTERNOON, frozen: true}});

      test('the Thread card', async ({house}) => {
        await showCard(house);
        await expect(card(house)).toHaveScreenshot(`thread-card-${name}-${theme}-en.png`);
      });

      test('the Thread sheet, by router', async ({house}) => {
        await showSheet(house);
        await expect(house.page).toHaveScreenshot(`thread-sheet-${name}-${theme}-en.png`);
      });

      test('the device sheet of the Garage door sensor', async ({house}) => {
        await showDevice(house);
        await expect(house.page).toHaveScreenshot(`thread-device-${name}-${theme}-en.png`);
      });
    });

// Québec French: the words are longer (a name ends in an ellipsis rather than overflow)
for (const [name, viewport] of VIEWS)
  test.describe(`${name}, light, fr`, () => {
    test.use({viewport, houseOpts: {house: 'thread', theme: 'light', time: AFTERNOON, frozen: true, lang: 'fr'}});

    test('the Thread card', async ({house}) => {
      await showCard(house);
      await expect(card(house)).toHaveScreenshot(`thread-card-${name}-light-fr.png`);
    });

    test('the Thread sheet, by router', async ({house}) => {
      await showSheet(house);
      await expect(house.page).toHaveScreenshot(`thread-sheet-${name}-light-fr.png`);
    });

    test('the device sheet of the Garage door sensor', async ({house}) => {
      await showDevice(house);
      await expect(house.page).toHaveScreenshot(`thread-device-${name}-light-fr.png`);
    });
  });
