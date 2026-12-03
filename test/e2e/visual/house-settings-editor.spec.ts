// House settings complete (spec 42, Install 13): the smart stack's reminders editor, the Names section and the banner's menu open, on the tablet and the phone, light and dark: one screenshot each.
// The house is the made-up full house with a reminder and a name of each language; what the sections do is house-settings-editor.spec.ts's.
// Baselines live in test/e2e/__screenshots__/visual/house-settings-editor.spec.ts/ and are recorded only inside the Playwright image (Docker or `container`: npm run test:visual:update). None is committed with this
// ticket: they are recorded at the 3.1.0 re-record, so the `visual` job reports them missing until then.
import {test, expect, fontsLoaded, type House} from '../fixtures';
import {AFTERNOON, FULL_CFG, VIEWPORTS} from '../houses';
import {settled} from './settle';

const CONFIG = {
  ...FULL_CFG,
  idle_stack: {
    reminders: [
      {at: '20:00', title: 'Bedtime', text: 'The lamp goes to night mode', lead: 30},
      {at: '07:15', title: 'Bins', lead: 15},
    ],
  },
  names: {'light.kitchen_island': {en: 'Island', fr: 'Îlot'}, office: {en: 'Study'}},
};

const openSection = async (house: House, viewport: 'tablet' | 'phone', id: string) => {
  await house.root().locator('#gear').click();
  await house.root().locator('#setpop [data-house-settings]').click();
  if (viewport === 'phone') await house.root().locator('hp-house-settings select.secselect').selectOption(id);
  else await house.root().locator(`hp-house-settings .sec[data-section="${id}"]`).click();
};

for (const viewport of ['tablet', 'phone'] as const)
  for (const theme of ['light', 'dark'] as const)
    test.describe(`${viewport}, ${theme}`, () => {
      test.use({
        viewport: VIEWPORTS[viewport],
        houseOpts: {
          cfg: {},
          sysdata: {home_panel_config: {version: 1, config: CONFIG}},
          theme,
          time: AFTERNOON,
          frozen: true,
        },
      });

      test('House settings on the smart stack', async ({house}) => {
        await fontsLoaded(house);
        await openSection(house, viewport, 'stack');
        await expect(house.root().locator('hp-house-settings hp-reminders-editor .reminder').first()).toBeVisible();
        await settled(house);
        await expect(house.page).toHaveScreenshot(`house-settings-stack-${viewport}-${theme}.png`);
      });

      test('House settings on Names', async ({house}) => {
        await fontsLoaded(house);
        await openSection(house, viewport, 'names');
        await expect(house.root().locator('hp-house-settings hp-names-editor .row').first()).toBeVisible();
        await settled(house);
        await expect(house.page).toHaveScreenshot(`house-settings-names-${viewport}-${theme}.png`);
      });

      test('House settings with the banner’s menu open', async ({house}) => {
        await fontsLoaded(house);
        await openSection(house, viewport, 'people');
        await house.root().locator('hp-house-settings #hs-more').click();
        await expect(house.root().locator('hp-house-settings #hs-menu')).toBeVisible();
        await settled(house);
        await expect(house.page).toHaveScreenshot(`house-settings-menu-${viewport}-${theme}.png`);
      });
    });
