// Home with a lock, a camera and a sensor added from the library (spec 40, ticket C10): each is its subject's own tile filling its cell, at the end of the page, on a tablet and a phone.
// Baselines live in test/e2e/__screenshots__/visual/home-items.spec.ts/ and are recorded only inside the Playwright image (Docker or `container`: npm run test:visual:update); the pull request that added this
// spec records none (the visual job stays red until 3.0.0 records them all, spec 40).
import {test, expect, fontsLoaded, type House} from '../fixtures';
import {AFTERNOON, FULL_CFG, VIEWPORTS} from '../houses';
import {addPorchCamera} from '../room-camera';

test.beforeEach(({house}) => fontsLoaded(house));

const KEYS = ['device:lock.front_door', 'camera:camera.porch', 'sensor:sensor.house_energy'];

/** edit mode, then each key added from the library (the long groups are opened, or searched), then back to the page */
async function addThree(house: House) {
  const sheet = house.root().locator('hp-library-sheet');
  await house.tab('home');
  await house.root().locator('#gear').click();
  await house.root().locator('[data-edit]').click();
  await expect(house.root().locator('hp-home-pane')).toHaveAttribute('editing');
  await house.root().locator('.editadd').click();
  await expect(sheet.getByRole('dialog')).toBeVisible();
  await sheet.locator('button.fold[data-group="devices"]').click();
  for (const key of KEYS) {
    if (key.startsWith('sensor:')) await sheet.getByRole('searchbox').fill('house energy');
    await sheet.locator(`.arow[data-key="${key}"]`).click();
    await expect(sheet.locator(`.arow[data-key="${key}"]`)).toHaveJSProperty('tagName', 'DIV');
  }
  await sheet.getByRole('dialog').getByRole('button', {name: 'Close'}).click();
  await house.root().getByRole('button', {name: 'Done'}).click();
  await expect(house.root().locator(`#hhome > [data-key="${KEYS[2]}"]`)).toBeVisible();
}

for (const viewport of ['tablet', 'phone'] as const) {
  test.describe(`${viewport}, apple, light`, () => {
    test.use({
      viewport: VIEWPORTS[viewport],
      houseOpts: {cfg: FULL_CFG, design: 'apple', theme: 'light', time: AFTERNOON, frozen: true},
    });

    test('Home with a lock, a camera and a sensor', async ({house}) => {
      await addPorchCamera(house, 'living_room');
      await addThree(house);
      await house.root().locator(`#hhome > [data-key="${KEYS[2]}"]`).scrollIntoViewIfNeeded();
      await house.page.mouse.move(0, 0);
      await expect(house.page).toHaveScreenshot(`home-items-${viewport}-apple-light-en.png`);
    });
  });
}
