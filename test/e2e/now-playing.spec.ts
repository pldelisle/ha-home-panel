// Now Playing on the idle screen (spec 47, ADR 0064). What a person sees: with This screen's "Now Playing on the idle clock" on and a speaker
// playing, the idle screen shows the cover, the title, the artist and the room, with the time beside them; when the music stops the clock's scene
// comes back with its stack; a tap wakes the panel. With the switch off, or the television the only thing playing, the idle clock is as it always was.
// The full test house at night: its living-room speaker plays "Test tone" by "Nobody". Runs on both projects; a phone is put to sleep.
import {test, expect, isPhone, IDLE_AFTER_MS, type House} from './fixtures';
import {FULL_CFG} from './houses';
import {NIGHT, pressSleepNow} from './idle';

const SPEAKER = 'media_player.living_room_speaker';
const TV = 'media_player.living_room_tv';
const STACK_TURN_MS = 20_000;
/** a cover as a `data:` image: nothing is fetched */
const COVER =
  'data:image/svg+xml,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"><rect width="8" height="8" fill="#3a6"/></svg>',
  );

const root = (house: House) => house.root();
const scene = (house: House) => root(house).locator('#inp');
const stackCard = (house: House) => root(house).locator('#istk .sc');
const popup = (house: House) => root(house).locator('hp-settings-popup');
const nowPlayingSwitch = (house: House) => popup(house).getByRole('switch', {name: 'Now Playing on the idle clock'});

/** five minutes on the page's clock: a tablet goes idle by itself, a phone is put to sleep. Not `goIdle`, which waits for the stack card. */
async function sleep(house: House) {
  await house.clock.fastForward(IDLE_AFTER_MS + 1_000);
  if (isPhone(house)) await pressSleepNow(house);
  await expect(root(house).locator('#idle')).toBeVisible();
}

/** a tap in a corner: the centre could land on a card */
async function wake(house: House) {
  await root(house)
    .locator('#idle')
    .click({position: {x: 10, y: 10}});
  await expect(root(house).locator('#idle')).toBeHidden();
}

test.describe('with Now Playing on', () => {
  test.use({houseOpts: {cfg: FULL_CFG, time: NIGHT, nowPlaying: true}});

  test('idle shows the title, the artist and the room, with the brief clock; the stack waits', async ({house}) => {
    await sleep(house);
    await expect(scene(house)).toBeVisible();
    await expect(scene(house).getByText('Test tone')).toBeVisible();
    await expect(scene(house).getByText('Nobody')).toBeVisible();
    await expect(scene(house).getByText('Living room')).toBeVisible();
    await expect(root(house).locator('hp-clock[brief] .iclock')).toBeVisible();
    await expect(root(house).locator('hp-clock .iclk2 .wxi'), 'the brief clock has no weather icon').toHaveCount(0);
    await expect(stackCard(house)).toBeHidden();
    // white on the dark veil, in the light theme too, and hidden from assistive technology as the idle screen always is
    await expect(root(house).locator('hp-now-playing .nptitle')).toHaveCSS('color', 'rgb(255, 255, 255)');
    await expect(root(house).locator('#idle')).toHaveAttribute('aria-hidden', 'true');
    // a source with no cover: the speaker symbol, and nothing to tap
    await expect(root(house).locator('hp-now-playing .npart.none svg')).toBeVisible();
    await expect(root(house).locator('hp-now-playing').locator('button, a, [role="button"]')).toHaveCount(0);
  });

  test('the cover is the speaker’s picture, from Home Assistant as given', async ({house}) => {
    await house.setState(SPEAKER, {attributes: {entity_picture: COVER}});
    await sleep(house);
    await expect(root(house).locator('hp-now-playing .npart img')).toHaveAttribute('src', COVER);
  });

  test('the music stops: the clock’s scene comes back with its stack card', async ({house}) => {
    await sleep(house);
    await expect(scene(house)).toBeVisible();
    await house.setState(SPEAKER, {state: 'off'});
    await expect(scene(house)).toBeHidden();
    await expect(stackCard(house)).toBeVisible();
    await expect(root(house).locator('hp-clock[brief]')).toHaveCount(0);
  });

  test('a tap wakes the panel', async ({house}) => {
    await sleep(house);
    await expect(scene(house)).toBeVisible();
    await wake(house);
  });

  test('the television playing alone never shows the scene', async ({house}) => {
    await house.setState(SPEAKER, {state: 'off'});
    await house.setState(TV, {state: 'playing', attributes: {media_title: 'A film'}});
    await sleep(house);
    await expect(stackCard(house)).toBeVisible();
    await expect(scene(house)).toBeHidden();
  });

  test('while the panel is active the scene listens to nothing', async ({house}) => {
    await expect(root(house).locator('#idle')).toBeHidden();
    await house.mutations.reset();
    await house.setState(SPEAKER, {attributes: {media_title: 'Another tone'}});
    expect(await house.mutations.count('hp-now-playing')).toBe(0);
  });
});

test.describe('the backdrop and the cross-fade', () => {
  test.use({houseOpts: {cfg: FULL_CFG, time: NIGHT, nowPlaying: true}});
  const backdropImage = (house: House) => root(house).locator('hp-now-playing-backdrop .npback img');

  test('the cover is blurred behind the scene, from outside the drifting block', async ({house}) => {
    await house.setState(SPEAKER, {attributes: {entity_picture: COVER}});
    await sleep(house);
    await expect(backdropImage(house)).toHaveAttribute('src', COVER);
    await expect(root(house).locator('#iwrap hp-now-playing-backdrop')).toHaveCount(0);
    // a fixed layer over the whole screen
    const box = await root(house).locator('hp-now-playing-backdrop .npback').boundingBox();
    const view = house.page.viewportSize()!;
    expect(box).toMatchObject({x: 0, y: 0, width: view.width, height: view.height});
  });

  test('a new track replaces the old title', async ({house}) => {
    await sleep(house);
    await expect(scene(house).getByText('Test tone')).toBeVisible();
    await house.setState(SPEAKER, {attributes: {media_title: 'Second tone'}});
    await expect(scene(house).getByText('Second tone')).toBeVisible();
    await expect(scene(house).getByText('Test tone')).toHaveCount(0);
  });

  test('a cover that does not load leaves the speaker symbol and the plain veil', async ({house}) => {
    await house.page.route('**/no-such-cover.png', r => r.fulfill({status: 404}));
    await house.setState(SPEAKER, {attributes: {entity_picture: '/no-such-cover.png'}});
    await sleep(house);
    await expect(root(house).locator('hp-now-playing .npart.none svg')).toBeVisible();
    await expect(root(house).locator('hp-now-playing .npart img')).toHaveCount(0);
    await expect(backdropImage(house)).toHaveCount(0);
    await expect(root(house).locator('hp-now-playing-backdrop .npback.none')).toBeAttached();
  });

  test('with Reduce Motion nothing fades', async ({house}) => {
    await house.page.emulateMedia({reducedMotion: 'reduce'});
    await house.setState(SPEAKER, {attributes: {entity_picture: COVER}});
    await sleep(house);
    await expect(root(house).locator('hp-now-playing .npin')).toHaveCSS('animation-name', 'none');
    await expect(backdropImage(house)).toHaveCSS('animation-name', 'none');
    await expect(root(house).locator('#iss')).toHaveCSS('animation-name', 'none');
  });
});

test.describe('attention beside the music', () => {
  test.use({houseOpts: {cfg: FULL_CFG, time: NIGHT, nowPlaying: true}});

  test('a door left open shows its card under the brief clock; the car’s card waits; a tap opens the door’s history', async ({
    house,
  }) => {
    await house.setStateSince('binary_sensor.front_door', {state: 'on'}, 10 * 60_000);
    await sleep(house);
    await expect(scene(house)).toBeVisible();
    await expect(root(house).locator('#istk .sc[data-k="door"]')).toBeVisible();
    for (let i = 0; i < 3; i++) {
      await house.clock.runFor(STACK_TURN_MS);
      expect(await stackCard(house).getAttribute('data-k'), 'only the door takes turns').toBe('door');
    }
    // the card sits under the clock on a tablet, under the cover on a phone: in the scene's column either way
    const [card, clock] = await Promise.all([
      stackCard(house).boundingBox(),
      root(house).locator('#iclk').boundingBox(),
    ]);
    expect(card!.y).toBeGreaterThanOrEqual(clock!.y + clock!.height - 1);
    await stackCard(house).click();
    await expect(root(house).locator('#idle')).toBeHidden();
    await expect(root(house).locator('hp-sensor-history hp-sheet h2')).toHaveText('Front door');
  });

  test('Night mode on: the red clock’s scene shows, with its whole stack, while the music plays', async ({house}) => {
    await house.setState('input_boolean.night_mode', {state: 'on'});
    await sleep(house);
    await expect(stackCard(house)).toBeVisible();
    await expect(scene(house)).toBeHidden();
    await expect(root(house).locator('hp-clock .iclock')).toBeVisible();
    await expect(root(house).locator('hp-clock[brief]')).toHaveCount(0);
    await expect(root(house).locator('#idle')).toHaveClass(/\bidle-dark\b/);
    // the car's card and the music card take their turns again
    const seen = new Set<string | null>();
    for (let i = 0; i < 4; i++) {
      seen.add(await stackCard(house).getAttribute('data-k'));
      await house.clock.runFor(STACK_TURN_MS);
    }
    expect([...seen]).toEqual(expect.arrayContaining(['car', 'music']));
  });
});

test.describe('the hold and the words', () => {
  test.use({houseOpts: {cfg: FULL_CFG, time: NIGHT, nowPlaying: true}});

  test('a pause keeps the scene fifteen seconds, then the clock’s scene comes back by itself', async ({house}) => {
    await sleep(house);
    await expect(scene(house)).toBeVisible();
    await house.setStateSince(SPEAKER, {state: 'paused'}, 0);
    await house.clock.runFor(10_000);
    await expect(scene(house)).toBeVisible();
    await house.clock.runFor(6_000);
    await expect(scene(house)).toBeHidden();
    await expect(stackCard(house)).toBeVisible();
  });

  test('the next track within the hold never shows the clock', async ({house}) => {
    await sleep(house);
    await expect(scene(house)).toBeVisible();
    await house.setStateSince(SPEAKER, {state: 'paused'}, 0);
    for (let i = 0; i < 4; i++) {
      await house.clock.runFor(2_000);
      await expect(scene(house)).toBeVisible();
    }
    await house.setStateSince(SPEAKER, {state: 'playing', attributes: {media_title: 'Next tone'}}, 0);
    await expect(scene(house).getByText('Next tone')).toBeVisible();
    await house.clock.runFor(20_000);
    await expect(scene(house)).toBeVisible();
  });

  test('a long title wraps to two lines and nothing leaves the screen', async ({house}) => {
    await house.setState(SPEAKER, {
      attributes: {
        media_title: 'A very long title '.repeat(7).trim(),
        media_artist: 'An artist with a long name '.repeat(4).trim(),
      },
    });
    await sleep(house);
    const title = root(house).locator('hp-now-playing .nptitle');
    await expect(title).toBeVisible();
    const {height, line} = await title.evaluate(e => ({
      height: e.clientHeight,
      line: parseFloat(getComputedStyle(e).lineHeight),
    }));
    expect(height).toBeLessThanOrEqual(2.2 * line);
    const view = house.page.viewportSize()!;
    for (const part of ['#iwrap', 'hp-now-playing .npwords', 'hp-now-playing .npartist']) {
      const box = await root(house).locator(part).boundingBox();
      expect(box!.x, part).toBeGreaterThanOrEqual(0);
      expect(box!.x + box!.width, part).toBeLessThanOrEqual(view.width);
    }
  });
});

test.describe('in French', () => {
  test.use({houseOpts: {cfg: FULL_CFG, time: NIGHT, nowPlaying: true, lang: 'fr'}});

  test('a source with no title says “En lecture”, and the time is French', async ({house}) => {
    await house.setState(SPEAKER, {attributes: {media_title: null}});
    await sleep(house);
    await expect(scene(house).getByText('En lecture')).toBeVisible();
    await expect(root(house).locator('hp-clock[brief] .iclock')).not.toContainText('pm');
  });
});

test.describe('the switch in the settings', () => {
  test.use({houseOpts: {cfg: FULL_CFG, time: NIGHT}});

  /** the gear, then This screen on a tablet; a phone has the switch on its main view */
  async function openSwitch(house: House) {
    await root(house).locator('#gear').click();
    if (!isPhone(house)) await popup(house).locator('[data-open="screen"]').click();
    await expect(nowPlayingSwitch(house)).toBeVisible();
  }

  test('it is off; turned on it is kept on this device, and Sleep now shows the scene; turned off, the clock is back', async ({
    house,
  }) => {
    await openSwitch(house);
    await expect(nowPlayingSwitch(house)).toHaveAttribute('aria-checked', 'false');
    await nowPlayingSwitch(house).click();
    await expect(nowPlayingSwitch(house)).toHaveAttribute('aria-checked', 'true');
    expect(await house.page.evaluate(() => localStorage.getItem('home-panel-now-playing'))).toBe('on');
    await popup(house).locator('[data-sleep]').click();
    await expect(scene(house)).toBeVisible();
    await expect(scene(house).getByText('Test tone')).toBeVisible();

    await wake(house);
    await openSwitch(house);
    await nowPlayingSwitch(house).click();
    await expect(nowPlayingSwitch(house)).toHaveAttribute('aria-checked', 'false');
    expect(await house.page.evaluate(() => localStorage.getItem('home-panel-now-playing'))).toBe('off');
    await popup(house).locator('[data-sleep]').click();
    await expect(stackCard(house)).toBeVisible();
    await expect(scene(house)).toBeHidden();
  });
});
