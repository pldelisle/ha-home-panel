// The Network page with an issue each (spec 27, Network 9): the four health tiles with one Problem (the internet can't be reached) and one Warning (websites are slow to look up), on the tablet, light, in English and in French.
// The Internet detail (Network 15): the sheet over the screen with its three charts on the day, on the tablet and on the phone, light, in English.
// The house is the made-up full house; what the tiles say is network.spec.ts's, what the sheet says network-sheets.spec.ts's.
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
  });

for (const viewport of ['tablet', 'phone'] as const)
  test.describe(`the Internet detail, ${viewport}, light, en`, () => {
    test.use({
      viewport: VIEWPORTS[viewport],
      houseOpts: {cfg: FULL_CFG, theme: 'light', time: AFTERNOON, frozen: true},
    });

    test('the day', async ({house}) => {
      await fontsLoaded(house);
      await house.tab('network');
      await house.root().locator('hp-internet-card[data-key="network:internet"] button.tap').click();
      await expect(house.root().locator('hp-internet-detail hp-chart .apexcharts-canvas')).toHaveCount(3);
      await settled(house);
      await expect(house.page).toHaveScreenshot(`network-internet-${viewport}-light-en.png`);
    });
  });
