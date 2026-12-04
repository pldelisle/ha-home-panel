// The door view (spec 32, ADR 0065): a paired door opens and the Home tab's Security card plays its camera live for the pairing's time, under the line that says why.
// The test house has a front door and no camera: `addPorchCamera` adds one as Home Assistant adds an entity. The harness has no Home Assistant player, so the stream
// is the MJPEG proxy's image, whose `src` the tests read (the harness never serves it). The page's clock moves with `fastForward`; the harness's `setState` keeps an
// entity's `last_changed`, so a door is opened with `setStateSince(…, 0)`, which stamps the change "now" as Home Assistant does.
import {test, expect, type House} from './fixtures';
import {FULL_CFG} from './houses';
import {addPorchCamera} from './room-camera';

const DOOR = 'binary_sensor.front_door';
const PAIRED = {...FULL_CFG, door_cameras: {door: DOOR, camera: 'camera.porch'}};
const TIME = '2026-11-10T12:00:00Z';

const card = (house: House) => house.root().locator('#hsec hp-security-card');
const view = (house: House) => card(house).locator('.dv');
const live = (house: House) => card(house).locator('.dvlive');
const thumb = (house: House) => card(house).locator('.hcam[data-id="camera.porch"]');

/** The paired door opens, or closes, now. */
const open = (house: House) => house.setStateSince(DOOR, {state: 'on'}, 0);
const close = (house: House) => house.setStateSince(DOOR, {state: 'off'}, 0);

/** The house with the porch camera, on Home, its card drawn with the camera's thumbnail. */
async function onHome(house: House) {
  await addPorchCamera(house, 'living_room');
  await house.tab('home');
  await expect(thumb(house)).toBeVisible();
}

test.describe('with a pairing', () => {
  test.use({houseOpts: {cfg: PAIRED, time: TIME}});

  test('the door opens and the card plays the camera live, then after 60 seconds shows its thumbnail again', async ({
    house,
  }) => {
    await onHome(house);
    await open(house);
    await expect(view(house)).toBeVisible();
    await expect(view(house).locator('.dvl')).toHaveText('Front door opened · Porch live');
    // the camera's own thumbnail is not drawn twice
    await expect(thumb(house)).toHaveCount(0);
    const image = live(house).locator('img');
    await expect(image).toHaveAttribute('src', /^\/api\/camera_proxy_stream\/camera\.porch\?token=tok$/);
    await expect(image).toHaveAttribute('alt', 'Porch live');
    // the door closing does not end it sooner
    await close(house);
    await house.clock.fastForward(59_000);
    await expect(view(house)).toBeVisible();
    await house.clock.fastForward(1_000);
    await expect(view(house)).toHaveCount(0);
    await expect(thumb(house)).toBeVisible();
  });

  test('the stream is destroyed with the view, not hidden', async ({house}) => {
    await onHome(house);
    await open(house);
    const image = live(house).locator('img');
    await expect(image).toHaveCount(1);
    const box = await live(house).elementHandle();
    await house.clock.fastForward(60_000);
    await expect(view(house)).toHaveCount(0);
    expect(await box.evaluate(el => el.querySelectorAll('img, ha-camera-stream').length)).toBe(0);
  });

  test('a door that opened before the camera existed shows nothing, and an offline camera only glows', async ({
    house,
  }) => {
    await house.tab('home');
    await expect(card(house).locator('.seccard')).toBeVisible();
    await open(house);
    await addPorchCamera(house, 'living_room');
    await expect(thumb(house)).toBeVisible();
    await expect(view(house)).toHaveCount(0);
    await close(house);
    await house.setState('camera.porch', {state: 'unavailable'});
    await open(house);
    await expect(card(house).locator('.seccard')).toHaveClass(/glow/);
    await expect(view(house)).toHaveCount(0);
  });

  test('the door opening again starts the time again', async ({house}) => {
    await onHome(house);
    await open(house);
    await close(house);
    await house.clock.fastForward(40_000);
    await open(house);
    await house.clock.fastForward(40_000);
    await expect(view(house)).toBeVisible();
    await house.clock.fastForward(20_000);
    await expect(view(house)).toHaveCount(0);
  });
});

test.describe('in French', () => {
  test.use({houseOpts: {cfg: PAIRED, time: TIME, lang: 'fr'}});

  test("the line says the door and the camera in the panel's language", async ({house}) => {
    await onHome(house);
    await open(house);
    await expect(view(house).locator('.dvl')).toHaveText(/ouverte · Porch en direct$/);
    await expect(live(house).locator('img')).toHaveAttribute('alt', 'Porch en direct');
  });
});

test.describe('without a pairing', () => {
  test.use({houseOpts: {cfg: FULL_CFG, time: TIME}});

  test('the door opening only glows, and no stream is made', async ({house}) => {
    await onHome(house);
    await open(house);
    await expect(card(house).locator('.seccard')).toHaveClass(/glow/);
    await expect(view(house)).toHaveCount(0);
    await expect(card(house).locator('img[src*="camera_proxy_stream"], ha-camera-stream')).toHaveCount(0);
  });
});
