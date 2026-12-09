// The connection map on a tablet (spec 54, ticket 3 of 6, issue #1126): the Whole house sheet over the Network page, in the connection test house (test/houses/connections.mjs: a UniFi network and a device of every link type), the Kitchen bulb chosen so
// that its path is lit and the strip under the map says it, in English, light and dark, as the approved render shows it, and in Québec French, light (ticket 6, issue #1129). And on a phone (ticket 5, issue #1128): the outline, the Thread group open and the Kitchen bulb tapped so that its path card is under it.
// Baselines live in test/e2e/__screenshots__/visual/connections.spec.ts/ and are recorded only inside the Playwright image (Docker or `container`: npm run test:visual:update). None is committed with this ticket: they are recorded from CI's artifact,
// so the first visual run reports them missing by design.
import {test, expect, fontsLoaded} from '../fixtures';
import {AFTERNOON, VIEWPORTS} from '../houses';
import {settled} from './settle';

for (const theme of ['light', 'dark'] as const)
  test.describe(`tablet, ${theme}, en`, () => {
    test.use({
      viewport: VIEWPORTS.tablet,
      houseOpts: {house: 'connections', theme, time: AFTERNOON, frozen: true},
    });

    test('the connection map, the Kitchen bulb chosen', async ({house}) => {
      await fontsLoaded(house);
      await house.tab('network');
      await house.root().locator('#pane-network hp-network-map button.whole').click();
      const sheet = house.root().locator('hp-connection-map');
      await expect(sheet.locator('hp-connection-drawing g.node').first()).toBeVisible();
      await sheet.locator('g.node[data-id="t_bulb"]').click();
      await expect(sheet.locator('section.strip h3')).toContainText('Kitchen bulb');
      await settled(house);
      await expect(house.page).toHaveScreenshot(`connections-tablet-${theme}-en.png`);
    });
  });

for (const theme of ['light', 'dark'] as const)
  test.describe(`phone, ${theme}, en`, () => {
    test.use({
      viewport: VIEWPORTS.phone,
      houseOpts: {house: 'connections', theme, time: AFTERNOON, frozen: true},
    });

    test('the connection map outline, the Kitchen bulb chosen', async ({house}) => {
      await fontsLoaded(house);
      await house.tab('network');
      await house.root().locator('#pane-network hp-network-map button.whole').click();
      const sheet = house.root().locator('hp-connection-map');
      await sheet.locator('button.ol-head[data-group="thread"]').click();
      await sheet.locator('button.ol-row[data-id="t_bulb"]').click();
      await expect(sheet.locator('section.ol-card')).toBeVisible();
      await settled(house);
      await expect(house.page).toHaveScreenshot(`connections-phone-${theme}-en.png`);
    });
  });

// Québec French (ticket 6): the same two views on a French panel, light, where the words are longer (a box ends a name in an ellipsis rather than overflow)
test.describe('tablet, light, fr', () => {
  test.use({
    viewport: VIEWPORTS.tablet,
    houseOpts: {house: 'connections', theme: 'light', time: AFTERNOON, frozen: true, lang: 'fr'},
  });

  test('the connection map, the Kitchen bulb chosen', async ({house}) => {
    await fontsLoaded(house);
    await house.tab('network');
    await house.root().locator('#pane-network hp-network-map button.whole').click();
    const sheet = house.root().locator('hp-connection-map');
    await expect(sheet.locator('hp-connection-drawing g.node').first()).toBeVisible();
    await sheet.locator('g.node[data-id="t_bulb"]').click();
    await expect(sheet.locator('section.strip h3')).toContainText('Kitchen bulb');
    await settled(house);
    await expect(house.page).toHaveScreenshot('connections-tablet-light-fr.png');
  });
});

test.describe('phone, light, fr', () => {
  test.use({
    viewport: VIEWPORTS.phone,
    houseOpts: {house: 'connections', theme: 'light', time: AFTERNOON, frozen: true, lang: 'fr'},
  });

  test('the connection map outline, the Kitchen bulb chosen', async ({house}) => {
    await fontsLoaded(house);
    await house.tab('network');
    await house.root().locator('#pane-network hp-network-map button.whole').click();
    const sheet = house.root().locator('hp-connection-map');
    await sheet.locator('button.ol-head[data-group="thread"]').click();
    await sheet.locator('button.ol-row[data-id="t_bulb"]').click();
    await expect(sheet.locator('section.ol-card')).toBeVisible();
    await settled(house);
    await expect(house.page).toHaveScreenshot('connections-phone-light-fr.png');
  });
});
