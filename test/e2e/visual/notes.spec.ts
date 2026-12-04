// Spec 37's anomaly notes, one screenshot each: Energy's load tiles with the water heater's and the room heating's notes (tablet, light in English and dark in French), and Climate's
// thermostat tiles with a room's (tablet light in English, phone dark in French).
// The test house's smooth curves give no note, so the harness bends yesterday's daily statistics of the sensors (`bend`); the clock is frozen before noon, when the recorder's last
// daily row is today's and the one before it yesterday's.
// Baselines live in test/e2e/__screenshots__/visual/notes.spec.ts/ and are recorded only inside the Playwright image (Docker or `container`).
import {test, expect, fontsLoaded} from '../fixtures';
import {FULL_CFG, KEEP_ENGLISH_NAMES, VIEWPORTS} from '../houses';
import {settled} from './settle';

const MORNING = '2026-11-07T08:00:00-05:00';
const yesterday = (id: string, factor = 4) => ({id, daysAgo: 1, factor});
const ENERGY_BEND = [
  yesterday('sensor.water_heater_power'),
  ...['living_room', 'office', 'bedroom', 'garage'].map(room => yesterday(`sensor.${room}_power`)),
];

for (const [theme, lang] of [
  ['light', 'en'],
  ['dark', 'fr'],
] as const)
  test.describe(`Energy, tablet, ${theme}, ${lang}`, () => {
    test.use({
      viewport: VIEWPORTS.tablet,
      houseOpts: {
        cfg: {...FULL_CFG, ...(lang === 'fr' ? {names: KEEP_ENGLISH_NAMES} : {})},
        lang,
        theme,
        time: MORNING,
        frozen: true,
        bend: ENERGY_BEND,
      },
    });

    test('the load tiles with their notes', async ({house}) => {
      await fontsLoaded(house);
      await house.tab('energy');
      const heat = house.root().locator('hp-energy-item[data-key="energy:load:heat"]');
      await expect(heat.locator('hp-device-tile .tnote')).toBeVisible();
      await expect(
        house.root().locator('hp-energy-item[data-key="energy:load:wh"] hp-device-tile .tnote'),
      ).toBeVisible();
      await heat.scrollIntoViewIfNeeded();
      await settled(house);
      await expect(house.page).toHaveScreenshot(`energy-notes-tablet-${theme}-${lang}.png`);
    });
  });

// Climate: the office's thermostat tile with its note, yesterday about 5° warmer than usual (tablet light in English, the phone's tiles dark in French)
for (const [viewport, theme, lang] of [
  ['tablet', 'light', 'en'],
  ['phone', 'dark', 'fr'],
] as const)
  test.describe(`Climate, ${viewport}, ${theme}, ${lang}`, () => {
    test.use({
      viewport: VIEWPORTS[viewport],
      houseOpts: {
        cfg: {...FULL_CFG, ...(lang === 'fr' ? {names: KEEP_ENGLISH_NAMES} : {})},
        lang,
        theme,
        time: MORNING,
        frozen: true,
        bend: yesterday('sensor.office_temperature', 1.25),
      },
    });

    test('the thermostat tiles with a room’s note', async ({house}) => {
      await fontsLoaded(house);
      await house.tab('climate');
      const office = house.root().locator('#pane-climate hp-climate-item[data-key="thermostat:office"]');
      await expect(office.locator('hp-device-tile .tnote')).toBeVisible();
      // in the middle of the screen, clear of the dock (a tile half under it counts as in view)
      await office.evaluate(el => el.scrollIntoView({block: 'center'}));
      await settled(house);
      await expect(house.page).toHaveScreenshot(`climate-notes-${viewport}-${theme}-${lang}.png`);
    });
  });
