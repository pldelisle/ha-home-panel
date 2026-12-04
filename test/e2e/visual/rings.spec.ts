// Spec 38's energy rings, one screenshot each: the rings' sheet on a phone (light in English, dark in French), the tablet's Energy dashboard with today's heating past its typical day, the second lap drawn, with its
// sheet open (light and dark in English), and the page with the recorder empty, every ring its track alone (light in French).
// The lap bends today's daily statistics of the four rooms' power sensors (`bend`, spec 37's hook) at four times their curve, in the morning (the recorder's last daily row is then today's); the clock is frozen.
// Baselines live in test/e2e/__screenshots__/visual/rings.spec.ts/ and are recorded only on the CI's Mac runner (the `visual (mac)` job's artifact).
import {test, expect, fontsLoaded, type House} from '../fixtures';
import {AFTERNOON, FULL_CFG, KEEP_ENGLISH_NAMES, VIEWPORTS} from '../houses';
import {settled} from './settle';

// before noon: the test house's recorder writes each daily row from the instant it is asked, so a clock before noon puts the last row on today
const MORNING = '2026-11-07T08:00:00-05:00';
const ROOM_POWERS = ['living_room', 'office', 'bedroom', 'garage'].map(room => `sensor.${room}_power`);
const tile = (house: House) => house.root().locator('hp-energy-item[data-key="energy:rings"]');
const sheetRows = (house: House) =>
  house.root().locator('hp-energy-pane hp-sheet[data-key="rings"] hp-energy-rings li');

// Energy is under More on a phone
const openEnergy = async (house: House, phone: boolean) => {
  if (!phone) return house.tab('energy');
  await house.root().locator('#moretab').click();
  await house.root().locator('#morelist hp-stat-tile[key="energy"] button').click();
};

for (const [theme, lang] of [
  ['light', 'en'],
  ['dark', 'fr'],
] as const)
  test.describe(`the rings' sheet, phone, ${theme}, ${lang}`, () => {
    test.use({
      viewport: VIEWPORTS.phone,
      houseOpts: {
        cfg: {...FULL_CFG, ...(lang === 'fr' ? {names: KEEP_ENGLISH_NAMES} : {})},
        lang,
        theme,
        time: AFTERNOON,
        frozen: true,
      },
    });

    test('the rings and their three rows in a sheet', async ({house}) => {
      await fontsLoaded(house);
      await openEnergy(house, true);
      await expect(tile(house).locator('hp-energy-rings li')).toHaveCount(3);
      await tile(house).locator('button.tap').click();
      await expect(sheetRows(house)).toHaveCount(3);
      await settled(house);
      await expect(house.page).toHaveScreenshot(`energy-rings-sheet-phone-${theme}-${lang}.png`);
    });
  });

for (const theme of ['light', 'dark'] as const)
  test.describe(`heating past its typical day, tablet, ${theme}`, () => {
    test.use({
      viewport: VIEWPORTS.tablet,
      houseOpts: {
        cfg: FULL_CFG,
        theme,
        time: MORNING,
        frozen: true,
        bend: ROOM_POWERS.map(id => ({id, daysAgo: 0, factor: 4})),
      },
    });

    test('the heating ring laps itself, and the sheet says the percentage', async ({house}) => {
      await fontsLoaded(house);
      await openEnergy(house, false);
      await expect(tile(house).locator('g[data-key="heat"] circle.lap.second')).toHaveCount(1);
      await tile(house).locator('button.tap').click();
      await expect(sheetRows(house)).toHaveCount(3);
      await settled(house);
      await expect(house.page).toHaveScreenshot(`energy-rings-lap-tablet-${theme}-en.png`);
    });
  });

test.describe('the recorder empty, tablet, light, fr', () => {
  test.use({
    viewport: VIEWPORTS.tablet,
    houseOpts: {cfg: {...FULL_CFG, names: KEEP_ENGLISH_NAMES}, lang: 'fr', time: AFTERNOON, frozen: true},
  });

  test('every ring is its track, and the rows say when a typical day is known', async ({house}) => {
    await house.page.evaluate(() => window.house.emptyStatistics(true));
    await fontsLoaded(house);
    await openEnergy(house, false);
    await expect(tile(house).locator('hp-energy-rings li')).toHaveCount(3);
    await expect(tile(house).locator('circle.lap')).toHaveCount(0);
    await settled(house);
    await expect(house.page).toHaveScreenshot('energy-rings-learning-tablet-light-fr.png');
  });
});
