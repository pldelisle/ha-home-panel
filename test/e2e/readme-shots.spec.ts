// The README's three pictures (docs/tablet-home.png, docs/phone-home.png, docs/tablet-climate-dark.png), taken from the made-up house: the full house, the house's own picture as the
// wallpaper, the fixed Saturday afternoon, at the size of the project they are taken in. They are written only when `README_SHOTS=1`, so the suite never rewrites a file of the docs;
// `npm run readme:shots` takes them inside the Playwright image the baselines use, which is what makes the fonts and the edges the same from one release to the next (README_SHOTS_DIR
// names another folder, for a trial run). Not a test of anything: it checks only that the page it photographs has drawn.
import {test, expect, fontsLoaded, isPhone, tabletOnly, type House} from './fixtures';
import {AFTERNOON, FULL_CFG} from './houses';

test.skip(!process.env.README_SHOTS, 'run with README_SHOTS=1 (npm run readme:shots)');

const DIR = process.env.README_SHOTS_DIR ?? 'docs';
const CFG = {...FULL_CFG, house_image: {day: '/wallpapers/house-day.svg', night: '/wallpapers/house-night.svg'}};

/** waits until the wallpaper and the fonts are drawn, then writes the picture */
async function shoot(house: House, name: string) {
  await fontsLoaded(house);
  await expect(house.root().locator('.app')).toHaveAttribute('data-house', '');
  await house.page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
  await house.page.screenshot({path: `${DIR}/${name}.png`, animations: 'disabled'});
}

test.describe('light', () => {
  test.use({houseOpts: {cfg: CFG, time: AFTERNOON, theme: 'light', frozen: true}});

  test('Home, on the project’s screen', async ({house}) => {
    await house.tab('home');
    await expect(house.root().locator('#pane-home #hwx')).toBeVisible();
    await shoot(house, isPhone(house) ? 'phone-home' : 'tablet-home');
  });
});

test.describe('dark', () => {
  test.use({houseOpts: {cfg: CFG, time: AFTERNOON, theme: 'dark', frozen: true}});

  test('Climate, on a tablet', async ({house}) => {
    tabletOnly();
    await house.tab('climate');
    await shoot(house, 'tablet-climate-dark');
  });
});
