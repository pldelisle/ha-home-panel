// The internet in the smart stack (spec 28, Home health 4): the red "Internet down" card beside the idle clock, and the amber "On the backup line" card on the Home card; Home health 5 adds the amber "Speed below plan" card.
// The house is the made-up full house at 11:30 pm; the bridge's sensors are set the way Home Assistant hands the panel a new state, with the time they changed counted on the page's clock.
// Baselines live in test/e2e/__screenshots__/visual/stack-internet.spec.ts/ and are recorded only inside the Playwright image (CI's visual job, or `npm run test:visual:update`); none is committed with this ticket.
import {test, expect, fontsLoaded, tabletOnly, type House} from '../fixtures';
import {FULL_CFG, VIEWPORTS} from '../houses';
import {NIGHT, goIdle} from '../idle';
import {settled} from './settle';

test.beforeEach(({house}) => fontsLoaded(house));

/** the internet has been out for four minutes: the scope at Problem since then, with the rules' issue */
async function internetDown(house: House) {
  await house.setState('sensor.home_health_issues', {
    state: '1',
    attributes: {
      result: [
        {
          metric: {issue: 'wan_down', scope: 'Internet', component: '', phase: 'Problem'},
          value: [Date.now() / 1000, '240'],
        },
      ],
    },
  });
  await house.setStateSince('sensor.home_health_internet', {state: '4'}, 4 * 60_000);
}

/** the main line down and the backup line up since 11:18 pm: the two line vectors the bridge reads */
async function onBackupLine(house: House) {
  const vector = (rows: [string, number][]) => ({
    result: rows.map(([group, value]) => ({metric: {wan_networkgroup: group}, value: [1_700_000_000, String(value)]})),
  });
  await house.setState('sensor.network_lines_priority', {
    attributes: vector([
      ['WAN', 1],
      ['WAN2', 2],
    ]),
  });
  await house.setStateSince(
    'sensor.network_lines',
    {
      state: '1',
      attributes: vector([
        ['WAN', 0],
        ['WAN2', 1],
      ]),
    },
    12 * 60_000,
  );
}

/** the last speed test gave 400 Mb/s two hours ago, under half of the plan's 1000: the amber card, set the way Home Assistant hands the panel a new state */
async function slowSpeedTest(house: House) {
  await house.setState('sensor.network_speedtest_download', {state: '400'});
}

for (const viewport of ['tablet', 'phone'] as const) {
  test.describe(viewport, () => {
    test.use({viewport: VIEWPORTS[viewport]});

    for (const theme of ['light', 'dark'] as const) {
      test.describe(theme, () => {
        test.use({houseOpts: {cfg: FULL_CFG, theme, time: NIGHT}});

        // pinned as states.spec.ts pins the idle clock: the clock stopped a minute on, the drift's seed fixed, so the time and the place are the same on every run
        test('idle clock with the red card', async ({house}) => {
          await house.page.evaluate(() => {
            Math.random = () => 0.5;
          });
          await house.clock.pauseAt(new Date(Date.parse(NIGHT) + 60_000));
          await internetDown(house);
          await goIdle(house);
          await expect(house.root().locator('#istk .sc')).toHaveAttribute('data-k', 'netdown');
          await settled(house, {paused: true});
          await expect(house.page).toHaveScreenshot(`idle-stack-internet-down-${viewport}-${theme}-en.png`);
        });

        // a phone's Home card has no stack
        if (viewport === 'tablet')
          test('Home card with the amber card', async ({house}) => {
            tabletOnly();
            await onBackupLine(house);
            const card = house.root().locator('#hstk .sc');
            // the stack turns by the clock's twenty seconds: moved on a turn at a time, the same turns on every run
            // (the Home sentence's tiles take their turns too, ADR 0076)
            for (let i = 1; i < 9 && (await card.getAttribute('data-k')) !== 'netbackup'; i++) {
              await house.clock.setFixedTime(Date.parse(NIGHT) + i * 20_000);
              await house.clock.runFor(20_000);
            }
            await expect(card).toHaveAttribute('data-k', 'netbackup');
            await settled(house);
            await expect(card).toHaveScreenshot(`home-stack-backup-${viewport}-${theme}-en.png`);
          });

        // a phone's Home card has no stack
        if (viewport === 'tablet')
          test('Home card with the speed below the plan', async ({house}) => {
            tabletOnly();
            await slowSpeedTest(house);
            const card = house.root().locator('#hstk .sc');
            // the amber cards go first in the rotation; the Status tile, amber too while a check needs attention, may go before it (ADR 0076)
            for (let i = 1; i < 9 && (await card.getAttribute('data-k')) !== 'netspeed'; i++) {
              await house.clock.setFixedTime(Date.parse(NIGHT) + i * 20_000);
              await house.clock.runFor(20_000);
            }
            await expect(card).toHaveAttribute('data-k', 'netspeed');
            await settled(house);
            await expect(card).toHaveScreenshot(`home-stack-speed-${viewport}-${theme}-en.png`);
          });
      });
    }
  });
}
