// The Media tab (spec 16): <hp-media-pane> on the tablet, its television box and speaker pods, what a tap sends and shows at once,
// and what the pane costs; on the phone its tiles, what their controls send, and the sheet a tile opens; the Home tab's scenes row.
// Test titles that start with a number are the checks of docs/specs/01-playwright-test.md.
import AxeBuilder from '@axe-core/playwright';
import {test, expect, expectCall, phoneOnly, tabletOnly, type House} from './fixtures';
import {AFTERNOON, FULL_CFG} from './houses';
import {setDesign} from './settings-controls';

test.use({houseOpts: {cfg: FULL_CFG}});

const TV = 'media_player.living_room_tv';
const SPEAKER = 'media_player.living_room_speaker';
const WAKE = 'button.wake_on_lan_living_room_tv';

const pane = (house: House) => house.root().locator('#pane-media hp-media-pane');
const pod = (house: House) => pane(house).locator('hp-speaker-pod');
const power = (house: House) => pane(house).getByRole('button', {name: /^Turn the TV (on|off)$/});
const slider = (house: House) => pod(house).getByRole('slider', {name: 'Living room volume'});
const calls = (house: House, prefix: string) => house.calls.filter(c => c.startsWith(prefix));

test('7 the TV mute and power buttons send their services', async ({house}) => {
  tabletOnly();
  await house.tab('media');
  await house.root().locator('#pane-media').getByRole('button', {name: 'Mute', exact: true}).click();
  await power(house).click();
  await expectCall(house, /^media_player\.volume_mute /);
  await expectCall(house, /^media_player\.turn_off /);
});

test.describe('the tablet', () => {
  test.beforeEach(() => tabletOnly());

  test("five quick taps on a speaker's + show each level at once and send one volume_set, at the last level", async ({
    house,
  }) => {
    await house.tab('media');
    const up = pod(house).getByRole('button', {name: 'Volume up'});
    for (let i = 0; i < 5; i++) await up.click();
    await expect(slider(house)).toHaveAttribute('aria-valuenow', '60');
    await expect(pod(house).locator('.vv')).toHaveText('60%');
    await expectCall(
      house,
      /^media_player\.volume_set \{"entity_id":"media_player\.living_room_speaker","volume_level":0\.6\}$/,
    );
    expect(calls(house, 'media_player.volume_set'), 'one call for the burst').toHaveLength(1);
  });

  // the slider's own box: the rail the pointer is read along, where a knob's centre is for a level (the rail keeps 14 px free at each end)
  const rail = async (house: House) => (await pod(house).locator('hp-slider .sl-rail').boundingBox())!;
  const atLevel = async (house: House, percent: number) => {
    const box = await rail(house);
    return {x: box.x + 14 + (percent / 100) * (box.width - 28), y: box.y + box.height / 2};
  };
  // a hand's drag, from where the knob is to a level, in a dozen moves
  const dragTo = async (house: House, from: number, to: number) => {
    const start = await atLevel(house, from);
    const end = await atLevel(house, to);
    await house.page.mouse.move(start.x, start.y);
    await house.page.mouse.down();
    await house.page.mouse.move(end.x, end.y, {steps: 12});
    await house.page.mouse.up();
  };
  const volumeCall = (level: string) =>
    new RegExp(
      `^media_player\\.volume_set \\{"entity_id":"media_player\\.living_room_speaker","volume_level":${level}\\}$`,
    );

  test("dragging a speaker's volume slider shows the level and sends one volume_set when the finger rests", async ({
    house,
  }) => {
    await house.tab('media');
    await expect(slider(house)).toHaveAttribute('aria-valuenow', '35');
    await dragTo(house, 35, 72);
    await expect(slider(house)).toHaveAttribute('aria-valuenow', '72');
    await expect(slider(house)).toHaveAttribute('aria-valuetext', '72%');
    await expect(pod(house).locator('.vv')).toHaveText('72%');
    await expectCall(house, volumeCall('0\\.72'));
    expect(calls(house, 'media_player.volume_set'), 'one call for the drag').toHaveLength(1);
  });

  test('a press on the rail moves the knob there and sends that level once', async ({house}) => {
    await house.tab('media');
    const to = await atLevel(house, 80);
    await house.page.mouse.click(to.x, to.y);
    await expect(slider(house)).toHaveAttribute('aria-valuenow', '80');
    await expect(pod(house).locator('.vv')).toHaveText('80%');
    await expectCall(house, volumeCall('0\\.8'));
    expect(calls(house, 'media_player.volume_set'), 'one call for the press').toHaveLength(1);
  });

  test('a press on the knob itself does not move it, and sends nothing', async ({house}) => {
    await house.tab('media');
    const knob = (await slider(house).boundingBox())!;
    // 8 px off the knob's centre, still on the knob
    await house.page.mouse.click(knob.x + knob.width / 2 + 8, knob.y + knob.height / 2);
    await expect(slider(house)).toHaveAttribute('aria-valuenow', '35');
    await house.page.waitForTimeout(600);
    expect(calls(house, 'media_player.volume_set'), 'nothing changed, nothing sent').toHaveLength(0);
  });

  test("the keys set a speaker's volume: a step, ten steps and the ends, each shown at once and one volume_set after", async ({
    house,
  }) => {
    await house.tab('media');
    await slider(house).focus();
    await house.page.keyboard.press('ArrowRight');
    await house.page.keyboard.press('ArrowRight');
    await house.page.keyboard.press('ArrowLeft');
    await expect(slider(house)).toHaveAttribute('aria-valuenow', '36');
    await house.page.keyboard.press('PageUp');
    await expect(slider(house)).toHaveAttribute('aria-valuenow', '46');
    await expect(pod(house).locator('.vv')).toHaveText('46%');
    await house.page.keyboard.press('End');
    await expect(slider(house)).toHaveAttribute('aria-valuenow', '100');
    await house.page.keyboard.press('Home');
    await expect(slider(house)).toHaveAttribute('aria-valuenow', '0');
    await house.page.keyboard.press('ArrowRight');
    await expectCall(house, volumeCall('0\\.01'));
    expect(calls(house, 'media_player.volume_set'), 'one call for the burst').toHaveLength(1);
  });

  test('a drag from 0 to 35% asks for three haptic ticks, one for each ten it crosses, and none per pointer move', async ({
    house,
  }) => {
    await house.tab('media');
    await slider(house).focus();
    await house.page.keyboard.press('Home');
    await expect(slider(house)).toHaveAttribute('aria-valuenow', '0');
    await expectCall(house, volumeCall('0'));
    await house.page.evaluate(() => {
      const seen: string[] = [];
      (window as unknown as {haptics: string[]}).haptics = seen;
      window.addEventListener('haptic', e => seen.push((e as CustomEvent<string>).detail));
    });
    await dragTo(house, 0, 35);
    await expect(slider(house)).toHaveAttribute('aria-valuenow', '35');
    const ticks = await house.page.evaluate(() => (window as unknown as {haptics: string[]}).haptics);
    expect(ticks, 'the tens 10, 20 and 30').toEqual(['selection', 'selection', 'selection']);
  });

  test('the slider is a named slider with its ends and the level as text, and axe finds nothing serious in the pod', async ({
    house,
  }) => {
    await house.tab('media');
    await expect(slider(house)).toHaveAttribute('aria-valuemin', '0');
    await expect(slider(house)).toHaveAttribute('aria-valuemax', '100');
    await expect(slider(house)).toHaveAttribute('aria-valuetext', '35%');
    const {violations} = await new AxeBuilder({page: house.page}).include('home-panel').analyze();
    const ours = violations
      .filter(v => v.impact === 'serious' || v.impact === 'critical')
      .flatMap(v => v.nodes.map(n => `${v.id}: ${JSON.stringify(n.target)}`));
    expect(ours).toEqual([]);
  });

  test('a range of two knobs names each one, and the keys keep the low knob a step below the high one', async ({
    house,
  }) => {
    // the element the pod draws, on its own as a range, beside the panel
    await house.tab('media');
    await house.page.evaluate(() => {
      const range = document.createElement('hp-slider') as HTMLElement & Record<string, unknown>;
      range.value = [20, 60];
      range.label = ['Lowest', 'Highest'];
      range.valueText = ['20 degrees', '60 degrees'];
      document.body.append(range);
    });
    const low = house.page.getByRole('slider', {name: 'Lowest', exact: true});
    const high = house.page.getByRole('slider', {name: 'Highest', exact: true});
    await expect(low).toHaveAttribute('aria-valuetext', '20 degrees');
    // outside the panel's frame the control tokens are not declared: the sizes fall back, so the knobs are still 28 px
    const box = (await low.boundingBox())!;
    expect([box.width, box.height]).toEqual([28, 28]);
    await expect(high).toHaveAttribute('aria-valuenow', '60');
    await low.press('End');
    await expect(low).toHaveAttribute('aria-valuenow', '59');
    await high.press('Home');
    await expect(high).toHaveAttribute('aria-valuenow', '60');
  });

  test('under Reduce Transparency the fill is the opaque tone, not a wash that fades over the well', async ({
    house,
  }) => {
    const cdp = await house.page.context().newCDPSession(house.page);
    await cdp.send('Emulation.setEmulatedMedia', {features: [{name: 'prefers-reduced-transparency', value: 'reduce'}]});
    await house.tab('media');
    const fill = pod(house).locator('hp-slider .sl-fill');
    await expect(fill).toHaveCSS('background-image', 'none');
    await expect(fill).toHaveCSS('background-color', /^rgb\(\d+, \d+, \d+\)$/);
    await cdp.detach();
  });

  test('the slider has the − and + buttons at its ends, and the TV card has no grey placeholder', async ({house}) => {
    await house.tab('media');
    const box = house.root().locator('#pane-media hp-tv-box');
    await expect(box.getByText('Now on Netflix', {exact: true})).toBeVisible();
    await expect(box.locator('.tvscreen')).toHaveCount(0);
    await expect(power(house)).toHaveAttribute('aria-pressed', 'true');
    // the test house's TV says only `on`, so its play button claims neither Play nor Pause; the card no longer explains a slider it does not have
    await expect(box.getByRole('button', {name: 'Play or pause', exact: true})).toBeVisible();
    await expect(pane(house).getByText(/no slider/)).toHaveCount(0);
    await pod(house).getByRole('button', {name: 'Volume down'}).click();
    await expect(slider(house)).toHaveAttribute('aria-valuenow', '30');
  });

  // spec 43, Controls 10: the television's keys are clear glass, its power and the speaker's play are tinted in the Media hue, the − and + are clear round buttons
  test('the keys are clear glass keys, the power and play tinted round buttons, and the − and + clear round ones, each keeping its name', async ({
    house,
  }) => {
    await house.tab('media');
    const box = house.root().locator('#pane-media hp-tv-box');
    const keys = box.locator('.tvkeys button');
    await expect(keys).toHaveCount(4);
    for (const key of await keys.all()) await expect(key).toHaveClass(/\bbtn-clear\b.*\bkey\b|\bkey\b.*\bbtn-clear\b/);
    await expect(box.getByRole('button', {name: 'Mute', exact: true})).toBeVisible();
    await expect(power(house)).toHaveClass(/\bbtn-tint\b/);
    await expect(power(house)).toHaveClass(/\bround\b/);
    const play = pod(house).getByRole('button', {name: 'Pause', exact: true});
    await expect(play).toHaveClass(/\bbtn-tint\b/);
    await expect(play).toHaveClass(/\bround\b/);
    for (const name of ['Volume down', 'Volume up']) {
      const step = pod(house).getByRole('button', {name});
      await expect(step).toHaveClass(/\bbtn-clear\b/);
      await expect(step).toHaveClass(/\bround\b/);
      expect((await step.boundingBox())!.width).toBe(44);
    }
    // the tint is the Media wash's hue at full strength while the set is on, and the same hue at 45 % once it is off
    const tone = () => power(house).evaluate(el => getComputedStyle(el).getPropertyValue('--btn-tone').trim());
    expect(await tone()).toMatch(/^#[0-9a-f]{6}$/i);
    await power(house).click();
    await expect(power(house)).toHaveAttribute('aria-pressed', 'false');
    expect(await tone()).toContain('45%');
  });

  test('a press dips a key and the power button to 0.97', async ({house}) => {
    await house.page.emulateMedia({reducedMotion: 'no-preference'});
    await house.tab('media');
    for (const target of [
      house.root().locator('#pane-media hp-tv-box .tvkeys button').nth(1),
      power(house),
      pod(house).getByRole('button', {name: 'Volume up'}),
    ]) {
      const at = (await target.boundingBox())!;
      await house.page.mouse.move(at.x + at.width / 2, at.y + at.height / 2);
      await house.page.mouse.down();
      await expect
        .poll(() => target.evaluate(el => getComputedStyle(el).transform))
        .toBe('matrix(0.97, 0, 0, 0.97, 0, 0)');
      await house.page.mouse.move(0, 0);
      await house.page.mouse.up();
    }
  });

  test('Material keeps its own remote keys and round buttons: 48 px keys, a rounded square play button', async ({
    house,
  }) => {
    await setDesign(house, 'material');
    await house.tab('media');
    const key = house.root().locator('#pane-media hp-tv-box .tvkeys button').first();
    expect((await key.boundingBox())!.height).toBe(48);
    const step = pod(house).getByRole('button', {name: 'Volume up'});
    expect(await step.evaluate(el => getComputedStyle(el).borderRadius)).not.toBe('50%');
  });

  test("the television's play button says Pause while it plays and Play while it is paused", async ({house}) => {
    await house.tab('media');
    const box = house.root().locator('#pane-media hp-tv-box');
    await house.setState(TV, {state: 'playing'});
    await expect(box.getByRole('button', {name: 'Pause', exact: true})).toBeVisible();
    await house.setState(TV, {state: 'paused'});
    await expect(box.getByRole('button', {name: 'Play', exact: true})).toBeVisible();
  });

  test('the room name has a line to itself, whole, with the volume on a row under it', async ({house}) => {
    await house.tab('media');
    const name = pod(house).getByRole('heading', {name: 'Living room'});
    const {height, clipped} = await name.evaluate(el => ({
      height: el.getBoundingClientRect().height,
      clipped: el.scrollHeight > el.clientHeight + 1 || el.scrollWidth > el.clientWidth, // a pixel of rounding is no clip
    }));
    expect(height, 'one line').toBeLessThan(24);
    expect(clipped, 'not clipped').toBe(false);
    const title = (await name.boundingBox())!;
    const volume = (await pod(house).getByRole('button', {name: 'Volume down'}).boundingBox())!;
    expect(volume.y, 'the volume sits under the name').toBeGreaterThanOrEqual(title.y + title.height);
  });

  // the pod cancels its waiting send in disconnectedCallback and releases the level it held, and its connectedCallback arms nothing:
  // a fresh tap starts a fresh wait
  test('a volume tap whose pod leaves the document within the wait sends nothing, even when the panel comes back', async ({
    house,
  }) => {
    await house.tab('media');
    await pod(house).getByRole('button', {name: 'Volume up'}).click();
    await house.page.evaluate(() => {
      const p = (window as unknown as {panel: HTMLElement}).panel;
      const next = p.nextSibling;
      p.remove();
      document.body.insertBefore(p, next);
    });
    await house.page.waitForTimeout(900);
    expect(calls(house, 'media_player.volume_set')).toEqual([]);
    await expect(slider(house), 'the level Home Assistant reports, not the one never sent').toHaveAttribute(
      'aria-valuenow',
      '35',
    );
  });

  test('play on a paused speaker shows the pause button at once and sends media_play', async ({house}) => {
    await house.setState(SPEAKER, {state: 'paused'});
    await house.tab('media');
    await pod(house).getByRole('button', {name: 'Play', exact: true}).click();
    // the harness never answers with a new state, so what shows is the value the tap holds
    await expect(pod(house).getByRole('button', {name: 'Pause', exact: true})).toBeEnabled();
    await expectCall(house, /^media_player\.media_play \{"entity_id":"media_player\.living_room_speaker"\}$/);
    await expect(house.root().locator('#toast')).toHaveText('Living room playing');
  });

  test.describe('a television that will not turn on', () => {
    test.beforeEach(async ({house}) => {
      await house.setState(TV, {state: 'off'});
    });

    test('is woken by its wake-on-LAN button when the house has one', async ({house}) => {
      await house.setState(WAKE, {state: 'unknown', attributes: {friendly_name: 'Wake on LAN TV'}});
      await house.tab('media');
      await house.failNext('media_player.turn_on');
      await power(house).click();
      await expectCall(house, /^button\.press \{"entity_id":"button\.wake_on_lan_living_room_tv"\}$/);
      await expect(house.root().locator('#toast')).toHaveText('Turning the TV on');
      await expect(power(house)).toHaveAttribute('aria-pressed', 'true');
    });

    test('says why in a toast that stays, and its power button returns to off, when the house has none', async ({
      house,
    }) => {
      await house.tab('media');
      await house.failNext('media_player.turn_on');
      await power(house).click();
      const toast = house.root().locator('#toast');
      await expect(toast).toContainText("Didn't work: the service call failed on purpose");
      await expect(toast).toHaveAttribute('role', 'alert');
      await expect(power(house)).toHaveAttribute('aria-pressed', 'false');
      expect(calls(house, 'button.')).toEqual([]);
    });
  });

  test.describe('a tap on the television', () => {
    test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON}});

    // the television's fifteen seconds (the other controls hold twenty), as the legacy panel's; Home Assistant never answers
    test('holds what it asked for fifteen seconds, then shows what Home Assistant says', async ({house}) => {
      await house.tab('media');
      // the page's clock stands still, so only fastForward moves it and an expectation's retries cannot outwait a hold
      await house.clock.pauseAt((await house.page.evaluate(() => Date.now())) + 1000);
      await power(house).click();
      await expect(power(house)).toHaveAttribute('aria-pressed', 'false');
      await house.clock.fastForward(14_000);
      await expect(power(house)).toHaveAttribute('aria-pressed', 'false');
      await house.clock.fastForward(2_000);
      await expect(power(house)).toHaveAttribute('aria-pressed', 'true');
    });
  });

  test.describe('what it costs', () => {
    // A tripwire: the speaker's state object is changed in place, which no store notices (it compares references), so the pane shows
    // it only if it draws again. A thermostat change must not make it draw: the pane listens to the Media ids alone.
    test('a thermostat change draws nothing in the pane, its box or its pods', async ({house}) => {
      await house.tab('media');
      await expect(slider(house)).toHaveAttribute('aria-valuenow', '35');
      await house.page.evaluate(id => {
        (window as unknown as {hass: {states: Record<string, {state: string}>}}).hass.states[id].state = 'idle';
      }, SPEAKER);
      await house.mutations.reset();
      await house.setState('climate.living_room', {attributes: {temperature: 23}});
      await house.page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
      expect(await house.mutations.count('hp-media-pane, hp-tv-box, hp-speaker-pod'), 'mutations').toBe(0);
      await expect(pane(house).getByText('1 speaker playing', {exact: true})).toBeVisible();
    });
  });
});

test.describe('the phone', () => {
  test.beforeEach(async ({house}) => {
    phoneOnly();
    await house.root().locator('#moretab').click();
    await house.root().locator('#morelist hp-stat-tile[key="media"] button').click();
  });

  const tile = (house: House, name: string) => pane(house).locator('hp-media-tile').filter({hasText: name});
  // the sheet's panel, by the name a screen reader gives it, and what the sheet holds: its card is slotted, so it is the
  // element's child and not the panel's
  const panel = (house: House, name: string) => house.root().getByRole('dialog', {name});
  const sheet = (house: House) => pane(house).locator('hp-sheet');

  test("a tap on the television's tile opens its box in a sheet, and Escape closes it and gives the tile its focus back", async ({
    house,
  }) => {
    await tile(house, 'Samsung TV').getByRole('button', {name: 'Samsung TV, On'}).click();
    await expect(panel(house, 'Samsung TV')).toBeVisible();
    await expect(sheet(house).getByRole('button', {name: 'Turn the TV off'})).toBeVisible();
    await house.page.keyboard.press('Escape');
    await expect(panel(house, 'Samsung TV')).toBeHidden();
    await expect(sheet(house).locator('hp-tv-box'), 'a closed sheet holds no box').toHaveCount(0);
    await expect(tile(house, 'Samsung TV').getByRole('button', {name: /Samsung TV/})).toBeFocused();
  });

  test("a speaker's tile opens the speakers' card, Enter as well as a tap", async ({house}) => {
    await tile(house, 'Living room')
      .getByRole('button', {name: /Living room/})
      .press('Enter');
    await expect(panel(house, 'Speakers')).toBeVisible();
    await expect(sheet(house).locator('hp-speaker-pod')).toHaveCount(1);
    await expect(sheet(house).getByText('1 speaker playing', {exact: true})).toBeVisible();
  });

  test("the tile's power and play buttons are the tinted round buttons of the Media hue, 44 px, and keep their names", async ({
    house,
  }) => {
    for (const button of [
      tile(house, 'Samsung TV').getByRole('button', {name: 'Turn the TV off'}),
      tile(house, 'Living room').getByRole('button', {name: 'Pause', exact: true}),
    ]) {
      await expect(button).toHaveClass(/\bbtn-tint\b/);
      await expect(button).toHaveClass(/\bround\b/);
      const box = (await button.boundingBox())!;
      expect([box.width, box.height]).toEqual([44, 44]);
    }
  });

  test("the power button on the television's tile turns it off at once, and opens nothing", async ({house}) => {
    const power = tile(house, 'Samsung TV').getByRole('button', {name: 'Turn the TV off'});
    await expect(power).toHaveAttribute('aria-pressed', 'true');
    await power.click();
    await expect(tile(house, 'Samsung TV').getByRole('button', {name: 'Turn the TV on'})).toHaveAttribute(
      'aria-pressed',
      'false',
    );
    await expectCall(house, /^media_player\.turn_off \{"entity_id":"media_player\.living_room_tv"\}$/);
    await expect(house.root().getByRole('dialog')).toHaveCount(0);
  });

  test("the play button on a speaker's tile pauses it at once, and opens nothing", async ({house}) => {
    await tile(house, 'Living room').getByRole('button', {name: 'Pause', exact: true}).click();
    await expect(tile(house, 'Living room').getByRole('button', {name: 'Play', exact: true})).toBeEnabled();
    await expectCall(house, /^media_player\.media_pause \{"entity_id":"media_player\.living_room_speaker"\}$/);
    await expect(house.root().getByRole('dialog')).toHaveCount(0);
    // the toast names the room the card shows, not the entity's own name
    await expect(house.root().locator('#toast')).toHaveText('Living room paused');
  });

  // a tile is the kit's device tile (spec 30 A12): its words and its fill are the tile's, and a speaker's volume is the level its slide or its keys set
  test('draws each player as a device tile: the television is On with its drawing, the speaker Playing with its volume as the fill', async ({
    house,
  }) => {
    const tv = tile(house, 'Samsung TV').locator('hp-device-tile');
    await expect(tv.locator('.state .now')).toHaveText('On');
    await expect(tv.locator('.kind')).toHaveText('Television · Netflix');
    await expect(tv).toHaveAttribute('tone', 'media');
    await expect(tv).toHaveAttribute('active', '');
    const speaker = tile(house, 'Living room').locator('hp-device-tile');
    await expect(speaker.locator('.state .now')).toHaveText('Playing');
    await expect(speaker.locator('.kind')).toHaveText('Speaker · Test tone · Nobody');
    await expect(speaker.locator('.wash.fill')).toHaveCSS('width', /^\d/);
    await expect(tile(house, 'Living room').getByRole('slider', {name: 'Living room volume'})).toHaveAttribute(
      'aria-valuenow',
      '35',
    );
    // a speaker that pauses is still a tile with its level, and no longer lit
    await house.setState(SPEAKER, {state: 'paused'});
    await expect(speaker.locator('.state .now')).toHaveText('Paused');
    await expect(speaker).not.toHaveAttribute('active', '');
  });

  test("the arrow keys set a speaker's volume: each step shows at once, one volume_set goes when the keys stop, and nothing opens", async ({
    house,
  }) => {
    const slider = tile(house, 'Living room').getByRole('slider', {name: 'Living room volume'});
    await slider.press('ArrowUp');
    await slider.press('ArrowUp');
    await expect(slider).toHaveAttribute('aria-valuenow', '45');
    await expectCall(
      house,
      /^media_player\.volume_set \{"entity_id":"media_player\.living_room_speaker","volume_level":0\.45\}$/,
    );
    expect(calls(house, 'media_player.volume_set'), 'one call for the burst').toHaveLength(1);
    await expect(house.root().getByRole('dialog'), 'a key on the volume opens nothing').toHaveCount(0);
  });

  test("a slide across a paused speaker's tile draws its fill, so the hand has something to move", async ({house}) => {
    await house.setState(SPEAKER, {state: 'paused'});
    const speaker = tile(house, 'Living room').locator('hp-device-tile');
    await expect(speaker.locator('.state .now')).toHaveText('Paused');
    // not lit, and still its volume as a fill in the media colour (not transparent)
    const fill = speaker.locator('.wash.fill');
    await expect(fill).toBeVisible();
    await expect(fill).not.toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
    const box = (await speaker.boundingBox())!;
    const before = (await fill.boundingBox())!.width;
    expect(before).toBeGreaterThan(0);
    const y = box.y + box.height * 0.6;
    await house.page.mouse.move(box.x + box.width * 0.3, y);
    await house.page.mouse.down();
    await house.page.mouse.move(box.x + box.width * 0.9, y, {steps: 8});
    // under the finger the fill follows it, before the hand lets go
    await expect.poll(async () => (await fill.boundingBox())!.width).toBeGreaterThan(before + 20);
    await house.page.mouse.up();
    await expectCall(house, /^media_player\.volume_set /);
    await expect(house.root().getByRole('dialog')).toHaveCount(0);
  });

  test('the slider is named for the volume, and the tap says it opens the controls', async ({house}) => {
    const speaker = tile(house, 'Living room').locator('hp-device-tile');
    await expect(speaker.getByRole('slider')).toHaveAccessibleName('Living room volume');
    await expect(speaker.getByRole('button', {name: 'Living room, Playing'})).toHaveAccessibleDescription(
      /Opens the controls/,
    );
  });

  test("a slide across a speaker's tile sets its volume, and a slide is no tap: the sheet stays shut", async ({
    house,
  }) => {
    const box = (await tile(house, 'Living room').locator('hp-device-tile').boundingBox())!;
    const y = box.y + box.height * 0.6;
    await house.page.mouse.move(box.x + box.width * 0.3, y);
    await house.page.mouse.down();
    await house.page.mouse.move(box.x + box.width * 0.5, y, {steps: 6});
    await house.page.mouse.move(box.x + box.width * 0.8, y, {steps: 6});
    await house.page.mouse.up();
    await expectCall(
      house,
      /^media_player\.volume_set \{"entity_id":"media_player\.living_room_speaker","volume_level":0\.[5-9]\d*\}$/,
    );
    expect(calls(house, 'media_player.volume_set'), 'one call for the slide').toHaveLength(1);
    await expect(house.root().getByRole('dialog')).toHaveCount(0);
  });

  test('draws a tile per player, and leaves the box and the pods to the sheets', async ({house}) => {
    await expect(pane(house).locator('hp-media-tile')).toHaveCount(2);
    await expect(pane(house).locator('hp-tv-box, hp-speaker-pod')).toHaveCount(0);
  });

  // the speakers' sheet holds <hp-slider>; a finger on it sends real touch events (CDP, as a device sends them), which the browser may take as a pan
  test.describe('with a finger on the sheet’s volume slider', () => {
    test.use({hasTouch: true});

    const sheetSlider = (house: House) => sheet(house).getByRole('slider', {name: 'Living room volume'});
    const touchDrag = async (house: House, x: number, y: number, dx: number, dy: number) => {
      const cdp = await house.page.context().newCDPSession(house.page);
      const send = (type: string, px?: number, py?: number) =>
        cdp.send('Input.dispatchTouchEvent', {type, touchPoints: px === undefined ? [] : [{x: px, y: py!}]});
      await send('touchStart', x, y);
      for (let i = 1; i <= 12; i++) await send('touchMove', x + (dx * i) / 12, y + (dy * i) / 12);
      await send('touchEnd');
      await cdp.detach();
    };

    test.beforeEach(async ({house}) => {
      await tile(house, 'Living room')
        .getByRole('button', {name: /Living room/})
        .press('Enter');
      await expect(sheetSlider(house)).toHaveAttribute('aria-valuenow', '35');
      // a sheet taller than the screen, so a vertical move has somewhere to scroll
      await sheet(house).evaluate(el => {
        const tall = document.createElement('div');
        tall.style.height = '1200px';
        el.append(tall);
      });
    });

    test('a vertical move that starts on the rail scrolls the sheet, and the volume stays where it was', async ({
      house,
    }) => {
      const scroller = sheet(house).locator('.panel');
      expect(await scroller.evaluate(el => el.scrollTop)).toBe(0);
      const rail = (await sheet(house).locator('hp-slider .sl-rail').boundingBox())!;
      // a finger that goes up 200 px, with a few pixels of drift to the side
      await touchDrag(house, rail.x + rail.width * 0.8, rail.y + rail.height / 2, 6, -200);
      await expect.poll(() => scroller.evaluate(el => el.scrollTop)).toBeGreaterThan(50);
      await expect(sheetSlider(house)).toHaveAttribute('aria-valuenow', '35');
      await house.page.waitForTimeout(600);
      expect(calls(house, 'media_player.volume_set'), 'a scroll sets nothing').toHaveLength(0);
    });

    test('a sideways move on the rail slides the knob and sends one volume_set', async ({house}) => {
      const rail = (await sheet(house).locator('hp-slider .sl-rail').boundingBox())!;
      const y = rail.y + rail.height / 2;
      await touchDrag(house, rail.x + 14 + 0.35 * (rail.width - 28), y, 0.4 * (rail.width - 28), 0);
      await expect(sheetSlider(house)).toHaveAttribute('aria-valuenow', '75');
      expect(
        await sheet(house)
          .locator('.panel')
          .evaluate(el => el.scrollTop),
        'no scroll',
      ).toBe(0);
      await expectCall(
        house,
        /^media_player\.volume_set \{"entity_id":"media_player\.living_room_speaker","volume_level":0\.75\}$/,
      );
      expect(calls(house, 'media_player.volume_set'), 'one call for the slide').toHaveLength(1);
    });
  });
});

// The Home tab's scenes row, <hp-scene-tiles>, which the guest places by its tag (ADR 0024); Home Assistant never answers here, so
// what a tile shows after a tap is what the tap holds
test.describe('the Home scenes row', () => {
  test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON}});

  const row = (house: House) => house.root().locator('#hscenes hp-scene-tiles');
  const tile = (house: House, name: string) => row(house).getByRole('button').filter({hasText: name});
  const line = (house: House, name: string) => tile(house, name).locator('small');

  test('a scene says Done for four seconds after a tap, and scene.turn_on is sent', async ({house}) => {
    // the page's clock stands still, so only fastForward moves it and an expectation's retries cannot outwait the four seconds
    await house.clock.pauseAt((await house.page.evaluate(() => Date.now())) + 1000);
    await tile(house, 'Movie night').click();
    await expect(line(house, 'Movie night')).toHaveText('Done');
    await expectCall(house, /^scene\.turn_on \{"entity_id":"scene\.movie_night"\}$/);
    await expect(house.root().locator('#toast')).toHaveText('Movie night on');
    await house.clock.fastForward(3_900);
    await expect(line(house, 'Movie night')).toHaveText('Done');
    await house.clock.fastForward(200);
    await expect(line(house, 'Movie night')).toHaveText('Never run');
  });

  test('a mode turns on at once and sends input_boolean.turn_on', async ({house}) => {
    await tile(house, 'Kids bedtime').click();
    await expect(tile(house, 'Kids bedtime')).toHaveAttribute('aria-pressed', 'true');
    await expect(line(house, 'Kids bedtime')).toHaveText('On');
    await expectCall(house, /^input_boolean\.turn_on \{"entity_id":"input_boolean\.kids_bedtime"\}$/);
    await expect(house.root().locator('#toast')).toHaveText('Kids bedtime on');
  });

  test('a scene that fails says why and lets go of its own Done alone: the mode turned on before stays on', async ({
    house,
  }) => {
    await tile(house, 'Kids bedtime').click();
    await expect(tile(house, 'Kids bedtime')).toHaveAttribute('aria-pressed', 'true');
    await house.failNext('scene.turn_on');
    await tile(house, 'Movie night').click();
    const toast = house.root().locator('#toast');
    await expect(toast).toContainText("Didn't work: the service call failed on purpose");
    await expect(toast).toHaveAttribute('role', 'alert');
    await expect(line(house, 'Movie night')).toHaveText('Never run');
    await expect(tile(house, 'Kids bedtime')).toHaveAttribute('aria-pressed', 'true');
  });

  // nothing in the house changes, so only the row's own minute redraw can move the line on
  test('a "Last … ago" line keeps time: a minute later it says one minute more', async ({house}) => {
    await house.clock.pauseAt((await house.page.evaluate(() => Date.now())) + 1000);
    const ran = await house.page.evaluate(() => new Date(Date.now() - 5 * 60_000).toISOString());
    await house.setState('scene.movie_night', {state: ran});
    await expect(line(house, 'Movie night')).toHaveText('Last 5 min ago');
    await house.clock.fastForward(60_000);
    await expect(line(house, 'Movie night')).toHaveText('Last 6 min ago');
  });

  // The tripwire of the pane's test: the mode's state object is changed in place, which no store notices, so the row shows it only if
  // it draws again. A thermostat change must not make it draw: the row listens to the Media ids alone.
  test('a thermostat change draws nothing in the row', async ({house}) => {
    await expect(line(house, 'Kids bedtime')).toHaveText('Off');
    await house.page.evaluate(id => {
      (window as unknown as {hass: {states: Record<string, {state: string}>}}).hass.states[id].state = 'on';
    }, 'input_boolean.kids_bedtime');
    await house.mutations.reset();
    await house.setState('climate.living_room', {attributes: {temperature: 23}});
    await house.page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
    expect(await house.mutations.count('hp-scene-tiles'), 'mutations').toBe(0);
    await expect(line(house, 'Kids bedtime')).toHaveText('Off');
  });
});

// The row's container is the guest's: it shows and hides on the element's hp-empty, as the legacy panel showed and hid it
test.describe('the Home scenes row, in a house with no scene and no mode', () => {
  test.use({houseOpts: {house: 'bare'}});

  // what Home Assistant does to the scene's registry entry: a new entity registry in a new hass object, which every element hears
  const register = (house: House, entry: object) =>
    house.page.evaluate(entry => {
      const w = window as unknown as {panel: {hass: unknown}; hass: {entities: object}};
      w.panel.hass = {
        ...w.hass,
        entities: {...w.hass.entities, 'scene.reading': {entity_id: 'scene.reading', ...entry}},
      };
    }, entry);

  test('is hidden, shows when a scene is created, and hides again when the scene is hidden', async ({house}) => {
    const row = house.root().locator('#hscenes');
    await expect(row).toBeHidden();
    await house.setState('scene.reading', {state: 'unknown', attributes: {friendly_name: 'Reading'}});
    await register(house, {});
    await expect(row.getByRole('button', {name: /Reading/})).toBeVisible();
    await register(house, {hidden: true});
    await expect(row).toBeHidden();
  });
});

test.describe('the phone, in a house with no player', () => {
  test.use({houseOpts: {house: 'bare'}});

  test('says so where the tiles would be', async ({house}) => {
    phoneOnly();
    await house.root().locator('#moretab').click();
    await house.root().locator('#morelist hp-stat-tile[key="media"] button').click();
    await expect(pane(house).getByText('No TV or speakers found.', {exact: true})).toBeVisible();
  });
});
