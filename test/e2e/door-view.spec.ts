// The door view (spec 32, ADR 0065): a paired door opens and the Home tab's Security card plays its camera live for the pairing's time, under the line that says why.
// The test house has a front door and no camera: `addPorchCamera` adds one as Home Assistant adds an entity. The harness has no Home Assistant player, so the stream
// is the MJPEG proxy's image, whose `src` the tests read (the harness never serves it). The page's clock moves with `fastForward`; the harness's `setState` keeps an
// entity's `last_changed`, so a door is opened with `setStateSince(…, 0)`, which stamps the change "now" as Home Assistant does.
import AxeBuilder from '@axe-core/playwright';
import {test, expect, nestedInteractive, phoneOnly, tabletOnly, IDLE_AFTER_MS, type House} from './fixtures';
import {AFTERNOON, FULL_CFG} from './houses';
import {pressSleepNow} from './idle';
import {addPorchCamera} from './room-camera';
import {openSubmenu, popup, setTextSize} from './settings-controls';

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

// the element that has focus, through every shadow root, as its tag, its class and its data-id
const focused = (house: House) =>
  house.page.evaluate(() => {
    let el: Element | null = document.activeElement;
    while (el?.shadowRoot?.activeElement) el = el.shadowRoot.activeElement;
    return el ? `${el.localName}.${[...el.classList].join('.')}[${el.getAttribute('data-id') ?? ''}]` : '';
  });

const cameraSheet = (house: House) => house.root().locator('hp-camera-sheet');

test.describe('what a person can do with it', () => {
  test.use({houseOpts: {cfg: PAIRED, time: TIME}});

  test("a tap on the live view opens the camera's sheet and ends the view, so one stream plays", async ({house}) => {
    await onHome(house);
    await open(house);
    await card(house).getByRole('button', {name: 'Front door opened · Porch live'}).click();
    await expect(cameraSheet(house).locator('hp-sheet h2')).toHaveText('Porch');
    await expect(view(house)).toHaveCount(0);
    await expect(card(house).locator('img[src*="camera_proxy_stream"], ha-camera-stream')).toHaveCount(0);
    await house.page.keyboard.press('Escape');
    await expect(cameraSheet(house)).toHaveCount(0);
    await expect(thumb(house)).toBeVisible();
    await expect(view(house)).toHaveCount(0);
  });

  test("another camera's sheet opened during a view ends it too", async ({house}) => {
    await house.register('camera.driveway', {platform: 'unifiprotect', area_id: 'living_room'});
    await house.setState('camera.driveway', {
      state: 'idle',
      attributes: {friendly_name: 'Driveway', entity_picture: '/api/camera_proxy/camera.driveway?token=x'},
    });
    await onHome(house);
    await open(house);
    await expect(view(house)).toBeVisible();
    await card(house).locator('.hcam[data-id="camera.driveway"]').click();
    await expect(cameraSheet(house).locator('hp-sheet h2')).toHaveText('Driveway');
    await expect(view(house)).toHaveCount(0);
  });

  test("Hide ends the view at once and puts the focus on the camera's thumbnail", async ({house}) => {
    await onHome(house);
    await open(house);
    await card(house).getByRole('button', {name: 'Hide'}).click();
    await expect(view(house)).toHaveCount(0);
    await expect(thumb(house)).toBeVisible();
    await expect.poll(() => focused(house)).toBe('button.hcam[camera.porch]');
  });

  test('Tab reaches the live view, then Hide comes after the line, and neither holds another control', async ({
    house,
  }) => {
    await onHome(house);
    await open(house);
    await expect(view(house)).toBeVisible();
    expect(await nestedInteractive(house)).toEqual([]);
    await card(house).locator('.hh').focus();
    await house.page.keyboard.press('Tab');
    await expect.poll(() => focused(house)).toBe('button.dvh.btn-clear[]');
    await house.page.keyboard.press('Tab');
    await expect.poll(() => focused(house)).toBe('button.dvb[camera.porch]');
    // Enter on the live view opens the sheet, as a tap does
    await house.page.keyboard.press('Enter');
    await expect(cameraSheet(house).locator('hp-sheet h2')).toHaveText('Porch');
  });

  test('a view that ends by itself while the focus is on it leaves the focus on the thumbnail, not the page', async ({
    house,
  }) => {
    await onHome(house);
    await open(house);
    await card(house).locator('.dvb').focus();
    await house.clock.fastForward(60_000);
    await expect(view(house)).toHaveCount(0);
    await expect.poll(() => focused(house)).toBe('button.hcam[camera.porch]');
  });

  test('a screen reader hears one polite announcement when the view starts, and none after', async ({house}) => {
    await onHome(house);
    const polite = card(house).locator('[aria-live="polite"]');
    await expect(polite).toHaveText('');
    await open(house);
    await expect(polite).toHaveText('Front door opened. Porch live.');
    // the ten-second redraw of the snapshots says nothing again
    await house.clock.fastForward(10_000);
    await expect(polite).toHaveText('Front door opened. Porch live.');
    await house.clock.fastForward(50_000);
    await expect(polite).toHaveText('');
  });

  test('the stream plays only while Home is shown, and comes back for the time left', async ({house}) => {
    await onHome(house);
    await open(house);
    await expect(live(house).locator('img')).toHaveCount(1);
    await house.tab('lights');
    await expect(live(house).locator('img, ha-camera-stream')).toHaveCount(0);
    await house.clock.fastForward(20_000);
    await house.tab('home');
    await expect(live(house).locator('img')).toHaveCount(1);
    await house.clock.fastForward(40_000);
    await expect(view(house)).toHaveCount(0);
  });

  test('the card has no serious or critical accessibility finding during a view', async ({house}) => {
    await onHome(house);
    await open(house);
    await expect(view(house)).toBeVisible();
    const {violations} = await new AxeBuilder({page: house.page}).include('home-panel').analyze();
    expect(violations.filter(v => v.impact === 'serious' || v.impact === 'critical').map(v => v.id)).toEqual([]);
  });
});

test.describe('at the largest text size', () => {
  test.use({houseOpts: {cfg: PAIRED, time: TIME}});

  test('the line and Hide are whole', async ({house}) => {
    await onHome(house);
    await setTextSize(house, 'larger');
    // the popup is closed, as a person closes it, before Home is used
    await house.page.keyboard.press('Escape');
    await expect(house.root().locator('#setpop')).toBeHidden();
    await expect(thumb(house)).toBeVisible();
    await open(house);
    const hide = card(house).locator('.dvh');
    await expect(hide).toBeVisible();
    for (const el of [card(house).locator('.dvl'), hide])
      expect(await el.evaluate(e => e.scrollWidth <= e.clientWidth && e.scrollHeight <= e.clientHeight + 1)).toBe(true);
  });
});

// The idle clock (#568): an asleep screen wakes on Home for the door, through the idle timer's own touch; a screen in use is left alone
test.describe('an asleep screen', () => {
  test.use({houseOpts: {cfg: PAIRED, time: AFTERNOON}});
  const idle = (house: House) => house.root().locator('#idle');

  test('a tablet on its idle clock wakes on Home with the view, and sleeps again five minutes later', async ({
    house,
  }) => {
    tabletOnly();
    await addPorchCamera(house, 'living_room');
    await house.tab('climate');
    await house.clock.fastForward(IDLE_AFTER_MS + 1_000);
    await expect(idle(house)).toBeVisible();
    // the door is what wakes it: nothing is tapped first
    await open(house);
    await expect(idle(house)).toBeHidden();
    await expect(house.root().locator('#pane-home')).toBeVisible();
    await expect(house.root().locator('#pane-climate')).toBeHidden();
    await expect(view(house)).toBeVisible();
    await expect(live(house).locator('img')).toHaveCount(1);
    await house.clock.fastForward(IDLE_AFTER_MS + 1_000);
    await expect(idle(house)).toBeVisible();
  });

  test('a tablet in use on another tab stays there, awake, and the view waits on Home', async ({house}) => {
    tabletOnly();
    await addPorchCamera(house, 'living_room');
    await house.tab('climate');
    await open(house);
    await house.clock.fastForward(1_000);
    await expect(house.root().locator('#pane-climate')).toBeVisible();
    await expect(idle(house)).toBeHidden();
    await house.tab('home');
    await expect(view(house)).toBeVisible();
  });

  test('in the night window the door does not wake the screen; a touch shows the view', async ({house}) => {
    tabletOnly();
    await addPorchCamera(house, 'living_room');
    // the house is at 14:00 in its time zone: a window from 13:00 to 15:00 holds it
    await openSubmenu(house, 'screen');
    await popup(house).getByRole('switch', {name: 'Night'}).dispatchEvent('click');
    await popup(house).getByLabel('From', {exact: true}).fill('13:00');
    await popup(house).getByLabel('To', {exact: true}).fill('15:00');
    await house.page.keyboard.press('Escape');
    await house.page.keyboard.press('Escape');
    await expect(house.root().locator('#setpop')).toBeHidden();
    await house.clock.fastForward(IDLE_AFTER_MS + 1_000);
    await expect(idle(house)).toBeVisible();
    await open(house);
    await house.clock.fastForward(1_000);
    await expect(idle(house)).toBeVisible();
  });

  test('a phone put to sleep wakes on Home with the view', async ({house}) => {
    phoneOnly();
    await addPorchCamera(house, 'living_room');
    await house.tab('climate');
    await pressSleepNow(house);
    await expect(idle(house)).toBeVisible();
    await open(house);
    await expect(idle(house)).toBeHidden();
    await expect(house.root().locator('#pane-home')).toBeVisible();
    await expect(view(house)).toBeVisible();
  });
});

test.describe('in French', () => {
  test.use({houseOpts: {cfg: PAIRED, time: TIME, lang: 'fr'}});

  test("the line says the door and the camera in the panel's language", async ({house}) => {
    await onHome(house);
    await open(house);
    await expect(view(house).locator('.dvl')).toHaveText(/ouverte · Porch en direct$/);
    await expect(live(house).locator('img')).toHaveAttribute('alt', 'Porch en direct');
    await expect(card(house).getByRole('button', {name: 'Masquer'})).toBeVisible();
    await expect(card(house).locator('[aria-live="polite"]')).toHaveText(/ouverte\. Porch en direct\.$/);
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
