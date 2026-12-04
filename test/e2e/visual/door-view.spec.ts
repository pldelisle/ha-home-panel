// The Home tab with a door view (spec 32): the paired front door has opened and the Security card plays the porch camera above its thumbnails, under the line that says why;
// on the Liquid Glass tablet light and dark, the phone light, and the tablet light in French. The house is the made-up full house with a porch camera added.
// Baselines live in test/e2e/__screenshots__/visual/door-view.spec.ts/ and are recorded by CI's visual job; the stream's box is masked, as a camera's picture is wherever
// one is on screen (the harness never serves Home Assistant's proxy).
import {test, expect, fontsLoaded} from '../fixtures';
import {AFTERNOON, FULL_CFG, VIEWPORTS} from '../houses';
import {addPorchCamera} from '../room-camera';
import {settled} from './settle';

test.beforeEach(({house}) => fontsLoaded(house));

const CFG = {...FULL_CFG, door_cameras: {door: 'binary_sensor.front_door', camera: 'camera.porch'}};

for (const [viewport, theme, lang] of [
  ['tablet', 'light', 'en'],
  ['tablet', 'dark', 'en'],
  ['phone', 'light', 'en'],
  ['tablet', 'light', 'fr'],
] as const) {
  test.describe(`${viewport}, ${theme}, ${lang}`, () => {
    test.use({viewport: VIEWPORTS[viewport], houseOpts: {cfg: CFG, theme, lang, time: AFTERNOON, frozen: true}});

    test('the Home tab with a door view', async ({house}) => {
      await addPorchCamera(house, 'living_room');
      await house.tab('home');
      const card = house.root().locator('#hsec hp-security-card');
      await expect(card.locator('.hcam[data-id="camera.porch"]')).toBeVisible();
      await house.setStateSince('binary_sensor.front_door', {state: 'on'}, 0);
      await expect(card.locator('.dv .dvlive img')).toHaveCount(1);
      // the glow's 2.8 seconds pass, so the card is at rest around its view
      await house.clock.fastForward(3_000);
      await expect(card.locator('.seccard')).not.toHaveClass(/glow/);
      await card.locator('.dv').scrollIntoViewIfNeeded();
      await settled(house);
      await expect(house.page).toHaveScreenshot(`door-view-${viewport}-${theme}-${lang}.png`, {
        mask: [card.locator('.dvlive'), card.locator('.hcam img')],
      });
    });
  });
}
