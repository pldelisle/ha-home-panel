// The Morning brief (spec 34): the sheet with Today and While you slept on the Liquid Glass tablet, light and dark, in English and French; the sheet whose night could not be read;
// and the smart stack's Morning brief card on the Home tab. The clock is frozen at 7:10 on the test house's Saturday, so the night's lines are the same minutes on every run.
// The sheet is opened from the stack's card, as a person opens it again after the wake. Baselines live in test/e2e/__screenshots__/visual/brief.spec.ts/ and are recorded by CI's visual job.
import {test, expect, fontsLoaded, type House} from '../fixtures';
import {FULL_CFG, KEEP_ENGLISH_NAMES, VIEWPORTS} from '../houses';
import {settled} from './settle';

test.beforeEach(({house}) => fontsLoaded(house));

/** 7:10 on the test house's Saturday, Toronto time. */
const MORNING = '2026-11-07T07:10:00-05:00';

/** The Home card turned to the Morning brief's card. */
async function briefCard(house: House) {
  const card = house.root().locator('#hstk .sc');
  // the stack turns by the clock's twenty seconds, and the clock is frozen: it is moved on a turn at a time, the same turns on every run
  for (let i = 1; i < 7 && (await card.getAttribute('data-k')) !== 'brief'; i++) {
    await house.clock.setFixedTime(Date.parse(MORNING) + i * 20_000);
    await house.clock.runFor(20_000);
  }
  await expect(card).toHaveAttribute('data-k', 'brief');
  return card;
}

/** The brief opened from its card, its night read. */
async function openBrief(house: House) {
  await (await briefCard(house)).click();
  const sheet = house.root().locator('hp-brief-sheet hp-sheet .sheet');
  await expect(sheet).toBeVisible();
  await expect(house.root().locator('hp-brief-sheet [data-slept="loading"]')).toHaveCount(0);
  return sheet;
}

for (const theme of ['light', 'dark'] as const) {
  for (const lang of ['en', 'fr'] as const) {
    test.describe(`tablet, ${theme}, ${lang}`, () => {
      test.use({
        viewport: VIEWPORTS.tablet,
        houseOpts: {
          cfg: {...FULL_CFG, ...(lang === 'fr' ? {names: KEEP_ENGLISH_NAMES} : {})},
          theme,
          lang,
          time: MORNING,
          frozen: true,
        },
      });

      test('the Morning brief', async ({house}) => {
        await openBrief(house);
        await expect(house.root().locator('hp-brief-sheet li.arow[data-line^="doors:"]')).toHaveCount(3);
        await settled(house);
        await expect(house.page).toHaveScreenshot(`brief-today-tablet-${theme}-${lang}.png`);
      });
    });
  }
}

test.describe('tablet, light, en', () => {
  test.use({
    viewport: VIEWPORTS.tablet,
    houseOpts: {cfg: FULL_CFG, theme: 'light', lang: 'en', time: MORNING, frozen: true},
  });

  test('the night that could not be read', async ({house}) => {
    await house.page.evaluate(() => window.house.failHistory(true));
    await openBrief(house);
    await expect(house.root().locator('hp-brief-sheet [data-slept="unavailable"]')).toBeVisible();
    await settled(house);
    await expect(house.page).toHaveScreenshot('brief-unavailable-tablet-light-en.png');
  });

  test('the stack’s Morning brief card', async ({house}) => {
    const card = await briefCard(house);
    await settled(house);
    await expect(card).toHaveScreenshot('stack-brief-tablet-light-en.png');
  });
});
