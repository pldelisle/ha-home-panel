// The phone's More page: what a person does with it. Spec: docs/specs/14-lit-shell.md, "The registry and the frame" (More) and acceptance
// criterion 9; ADR 0069 (More is a page, not a sheet); the page is `<hp-more-page>`, an element of the shell with its own shadow root (ADR 0019).
// The tablet's dock has its own More, which shows the same page (ADR 0074; dock.spec.ts): these are the phone's.
import {test, expect, phoneOnly, type House} from './fixtures';
import {FULL_CFG, VIEWPORTS} from './houses';

test.use({houseOpts: {cfg: FULL_CFG}});
test.beforeEach(() => phoneOnly());

const page = (house: House) => house.root().locator('#pane-more');
const moreTab = (house: House) => house.root().locator('#moretab');
const back = (house: House) => house.root().locator('#moreback');
const tiles = (house: House) => house.root().locator('#morelist hp-stat-tile');
const tile = (house: House, key: string) => house.root().locator(`#morelist hp-stat-tile[key="${key}"]`);

test('More is a page: the bar stays, More is the selected tab, and no sheet is drawn', async ({house}) => {
  await moreTab(house).click();
  await expect(page(house)).toBeVisible();
  await expect(page(house)).toHaveAttribute('role', 'tabpanel');
  await expect(moreTab(house)).toHaveAttribute('aria-selected', 'true');
  await expect(moreTab(house)).toHaveAttribute('aria-controls', 'pane-more');
  await expect(house.root().locator('#rail .rtab[aria-selected="true"]')).toHaveCount(1);
  await expect(house.root().locator('#rail')).toBeVisible();
  await expect(
    house.root().locator('hp-more-page .grab, hp-more-page .close, hp-more-page [role="dialog"]'),
  ).toHaveCount(0);
  await expect(house.root().locator('#pane-home')).toBeHidden();
});

test('it lists the eight sections the bar does not hold, with the word each has to say', async ({house}) => {
  await moreTab(house).click();
  await expect(tiles(house)).toHaveCount(8);
  expect(await tiles(house).evaluateAll(l => l.map(e => e.getAttribute('key')))).toEqual([
    'weather',
    'energy',
    'review',
    'air',
    'media',
    'cams',
    'network',
    'auto',
  ]);
  await expect(tile(house, 'energy').locator('small')).toHaveText(/kW/);
  await expect(house.root().locator('#morerooms .arow').first()).toBeVisible();
});

test('a page that is not shown draws no tiles', async ({house}) => {
  await expect(tiles(house)).toHaveCount(0);
  await moreTab(house).click();
  await expect(tiles(house)).toHaveCount(8);
  await house.root().locator('#tab-home').click();
  await expect(tiles(house)).toHaveCount(0);
  await expect(page(house)).toBeHidden();
  await expect(moreTab(house)).toHaveAttribute('aria-selected', 'false');
});

test('a section opens from it, More stays selected, and Back and the More tab both return to the list', async ({
  house,
}) => {
  await moreTab(house).click();
  await expect(back(house)).toHaveCount(0);
  await tile(house, 'weather').locator('button').click();
  await expect(house.root().locator('#pane-weather')).toBeVisible();
  await expect(page(house)).toBeHidden();
  await expect(moreTab(house)).toHaveText('More');
  await expect(moreTab(house)).toHaveAttribute('aria-selected', 'true');
  await expect(back(house)).toBeVisible();
  await expect(back(house)).toHaveText('More');
  await back(house).click();
  await expect(page(house)).toBeVisible();
  await expect(house.root().locator('#pane-weather')).toBeHidden();
  await expect(tile(house, 'weather').locator('button')).toHaveClass(/\bsel\b/);
  await expect(tile(house, 'energy').locator('button')).not.toHaveClass(/\bsel\b/);
  await expect(back(house)).toHaveCount(0);
  // the More tab again does the same
  await tile(house, 'auto').locator('button').click();
  await expect(house.root().locator('#pane-auto')).toBeVisible();
  await moreTab(house).click();
  await expect(page(house)).toBeVisible();
  await expect(moreTab(house)).toHaveAttribute('aria-selected', 'true');
});

test('a section of the bar has no Back, and a tab of the bar leaves More', async ({house}) => {
  await moreTab(house).click();
  await house.root().locator('#tab-lights').click();
  await expect(house.root().locator('#pane-lights')).toBeVisible();
  await expect(page(house)).toBeHidden();
  await expect(back(house)).toHaveCount(0);
  await expect(moreTab(house)).toHaveAttribute('aria-selected', 'false');
});

test('a tile takes keyboard focus and Enter opens its section; Back hands focus to the page', async ({house}) => {
  await moreTab(house).click();
  await tile(house, 'air').locator('button').focus();
  await house.page.keyboard.press('Enter');
  await expect(house.root().locator('#pane-air')).toBeVisible();
  await back(house).press('Enter');
  await expect(page(house)).toBeVisible();
  await expect(page(house)).toBeFocused();
});

test('a room row opens the room view from More', async ({house}) => {
  await moreTab(house).click();
  await house.root().locator('#morerooms .arow').first().click();
  await expect(house.root().locator('#pane-room')).toBeVisible();
  await expect(page(house)).toBeHidden();
});

test('when the shape leaves the phone the page stays, the tablet dock’s More selected (ADR 0074)', async ({house}) => {
  await moreTab(house).click();
  await expect(page(house)).toBeVisible();
  await house.page.setViewportSize(VIEWPORTS.tablet);
  await expect(page(house)).toBeVisible();
  await expect(moreTab(house)).toHaveAttribute('aria-selected', 'true');
  // every section after Home is listed now, as the tablet's page lists them
  await expect(tile(house, 'lights')).toHaveCount(1);
  await house.root().locator('#tab-home').click();
  await expect(page(house)).toBeHidden();
  await expect(house.root().locator('#pane-home')).toBeVisible();
});

test('a new language words the page again, and More is still shown', async ({house}) => {
  await moreTab(house).click();
  await expect(tile(house, 'cams').locator('b')).toHaveText('Security');
  await house.setLanguage('fr');
  await expect(tile(house, 'cams').locator('b')).toHaveText('Sécurité');
});

test.describe('in French', () => {
  test.use({houseOpts: {cfg: FULL_CFG, lang: 'fr'}});

  test('its title, its line, Back and the words under the sections are French', async ({house}) => {
    await moreTab(house).click();
    await expect(house.root().locator('hp-more-page').getByRole('heading', {name: 'Plus'})).toBeVisible();
    await expect(house.root().locator('hp-more-page').getByText('Toutes les sections')).toBeVisible();
    await expect(tile(house, 'cams').locator('b')).toHaveText('Sécurité');
    await expect(tile(house, 'cams').locator('small')).toHaveText('Fermées · mouv.');
    await tile(house, 'auto').locator('button').click();
    await expect(moreTab(house)).toHaveText('Plus');
    await expect(back(house)).toHaveText('Plus');
  });
});
