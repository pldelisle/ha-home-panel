// The Network page with an issue each (spec 27, Network 9): the four health tiles with one Problem (the internet can't be reached) and one Warning (websites are slow to look up), on the tablet, light, in English and in French.
// Network 16 (#295) adds the access point's sheet (Hall AP: its state and devices, its airtime ring and its lines) and a Wi-Fi network's history (Family's day: the tabs, the chart and the three figures), over the page, the same way.
// The house is the made-up full house; what the tiles say is network.spec.ts's, what the sheets say network-ap-sheets.spec.ts's.
// Baselines live in test/e2e/__screenshots__/visual/network.spec.ts/ and are recorded only inside the Playwright image (Docker or `container`: npm run test:visual:update). None is committed with this
// ticket: they are recorded elsewhere, so the `visual` job reports them missing until then.
import {test, expect, fontsLoaded} from '../fixtures';
import {AFTERNOON, FULL_CFG, KEEP_ENGLISH_NAMES, VIEWPORTS} from '../houses';
import {settled} from './settle';

const row = (issue: string, scope: string, phase: string, age: string) => ({
  metric: {issue, scope, component: 'Gateway', phase},
  value: [1_700_000_000, age],
});

for (const lang of ['en', 'fr'] as const)
  test.describe(`tablet, light, ${lang}`, () => {
    test.use({
      viewport: VIEWPORTS.tablet,
      houseOpts: {
        cfg: lang === 'fr' ? {...FULL_CFG, names: KEEP_ENGLISH_NAMES} : FULL_CFG,
        theme: 'light',
        lang,
        time: AFTERNOON,
        frozen: true,
      },
    });

    test('one Problem and one Warning', async ({house}) => {
      await fontsLoaded(house);
      await house.tab('network');
      await house.setState('sensor.home_health_internet', {state: '4'});
      await house.setState('sensor.home_health_dns', {state: '2'});
      await house.setState('sensor.home_health_issues', {
        state: '2',
        attributes: {
          result: [row('internet_both', 'Internet', 'Problem', '240'), row('dns_slow', 'DNS', 'Warning', '120')],
        },
      });
      await expect(
        house.root().locator('#pane-network hp-network-item[data-key="network:health:dns"] .tx small'),
      ).toBeVisible();
      await settled(house);
      await expect(house.page).toHaveScreenshot(`network-issues-tablet-light-${lang}.png`);
    });

    test('the access point’s sheet', async ({house}) => {
      await fontsLoaded(house);
      await house.tab('network');
      await house
        .root()
        .locator('#pane-network hp-network-item[data-key="network:ap:u_ap1"] hp-stat-tile button')
        .click();
      await expect(house.root().locator('hp-ap-sheet [data-ring="airtime"] .fig')).toBeVisible();
      await settled(house);
      await expect(house.page).toHaveScreenshot(`network-ap-sheet-tablet-light-${lang}.png`);
    });

    test('a Wi-Fi network’s history', async ({house}) => {
      await fontsLoaded(house);
      await house.tab('network');
      await house
        .root()
        .locator(
          '#pane-network hp-network-item[data-key="network:wifi:sensor.wlan_family_clients"] hp-stat-tile button',
        )
        .click();
      const history = house.root().locator('hp-network-tile-history');
      await expect(history.locator('hp-chart .apexcharts-canvas')).toBeVisible();
      await expect(history.locator('.tile .v')).toHaveCount(3);
      await settled(house);
      await expect(house.page).toHaveScreenshot(`network-tile-history-tablet-light-${lang}.png`);
    });
  });
