// A calendar day (a `YYYY-MM-DD` key) names the same day wherever the browser is: the forecast's day names and the
// weather records print the house's days, whichever zone the browser is in, in English and in French. The house is in
// Toronto; the browsers are in Toronto (the control), Tokyo and Auckland, a half day and more away. The clock is frozen at
// Saturday 7 November 12:00 in Toronto, which is already Sunday in Auckland.
import {test, expect, type House} from './fixtures';
import {FULL_CFG} from './houses';

// the hero's sheet holds the forecast and the season's records: a tablet's Weather tab, or a phone's under More
async function openWeather(house: House) {
  if (test.info().project.name === 'phone') {
    await house.root().locator('#moretab').click();
    await house.root().locator('#morelist hp-stat-tile[key="weather"] button').click();
  } else await house.tab('weather');
  await house.root().locator('#hdash-weather > [data-key="weather:hero"] button.tap').click();
  await expect(house.root().locator('hp-weather-forecast hp-sheet .sheet')).toBeVisible();
}

for (const tz of ['America/Toronto', 'Asia/Tokyo', 'Pacific/Auckland']) {
  test.describe(`a browser in ${tz}`, () => {
    test.use({timezoneId: tz});

    test.describe('in English', () => {
      test.use({houseOpts: {cfg: FULL_CFG, time: '2026-11-07T17:00:00Z', frozen: true, forecast: true}});

      test('the forecast names the house days', async ({house}) => {
        await openWeather(house);
        await expect(house.root().locator('hp-weather-forecast .drow .dn')).toHaveText([
          'Today',
          'Tomorrow',
          'Monday',
          'Tuesday',
          'Wednesday',
          'Thursday',
        ]);
      });

      test('the season records print the house days', async ({house}) => {
        await openWeather(house);
        const records = house.root().locator('#wrec .tile');
        await expect(records.nth(0)).toContainText('Warmest');
        await expect(records.nth(0)).toContainText('Sep 22');
        await expect(records.nth(1)).toContainText('Oct 11');
        await expect(house.root().locator('#wseasonp')).toContainText('since Sep 9,');
      });
    });

    test.describe('in French', () => {
      test.use({houseOpts: {cfg: FULL_CFG, time: '2026-11-07T17:00:00Z', frozen: true, forecast: true, lang: 'fr'}});

      test('the forecast names the house days', async ({house}) => {
        await openWeather(house);
        await expect(house.root().locator('hp-weather-forecast .drow .dn')).toHaveText([
          "Aujourd'hui",
          'Demain',
          'Lundi',
          'Mardi',
          'Mercredi',
          'Jeudi',
        ]);
      });
    });
  });
}
