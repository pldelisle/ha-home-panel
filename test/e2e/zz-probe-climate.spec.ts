import {test, expect, tabletOnly, type House} from './fixtures';
import {FULL_CFG} from './houses';

test.use({houseOpts: {cfg: FULL_CFG}});
const page = (house: House) => house.root().locator('#pane-climate hp-dashboard-pane');
const pane = (house: House) => house.root().locator('#pane-climate hp-climate-pane');
const sheet = (house: House) => pane(house).locator('hp-sheet');

test('DEBUG-a4f2 climate timeline', async ({house}) => {
  tabletOnly();
  test.setTimeout(240_000);
  await house.tab('climate');
  const out: string[] = [];
  for (const [key, selector] of [
    ['climate:house', 'hp-chart-card button.tap'],
    ['climate:figure:warmest', 'button.tap'],
    ['climate:figure:coolest', 'button.tap'],
    ['climate:history', 'hp-chart-card button.tap'],
    ['climate:all', 'button.all-head'],
  ] as const) {
    const t = [Date.now()];
    const lap = () => t.push(Date.now());
    await page(house).locator(`hp-climate-item[data-key="${key}"] ${selector}`).click();
    lap();
    await expect(sheet(house)).toHaveAttribute('open', '');
    lap();
    await expect(sheet(house).locator('.inner').first().locator('hp-chart .apexcharts-canvas')).toBeVisible();
    lap();
    await sheet(house).locator('.close').click();
    lap();
    await expect(sheet(house)).toHaveCount(0);
    lap();
    out.push(`${key}: click ${t[1] - t[0]} open ${t[2] - t[1]} chart ${t[3] - t[2]} close-click ${t[4] - t[3]} gone ${t[5] - t[4]} ms`);
  }
  console.log('DEBUG-a4f2\n' + out.join('\n'));
});
