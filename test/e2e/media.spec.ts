// The Media dashboard (spec 44, Dashboards 8; spec 16 for the controls): a bar (`<hp-header-bar>`, the page's one h1) with its chips, then the page grid: an `<hp-media-item>` card for each speaker (`l` for the one that plays), the
// television's card and the shell's Scenes row (`card:scenes`, the one Home draws). A tap on a speaker's or the television's tile or card opens its sheet, which `<hp-media-pane>` draws: the controls alone (spec 53), a speaker's player or the television's remote. What a control sends and shows at
// once, and what the page costs, are tested here with them; the Home tab's scenes row is at the end.
// Test titles that start with a number are the checks of docs/specs/01-playwright-test.md.
import AxeBuilder from '@axe-core/playwright';
import {test, expect, expectCall, chromiumOnly, phoneOnly, tabletOnly, type House} from './fixtures';
import {AFTERNOON, FULL_CFG} from './houses';
import {setDesign} from './settings-controls';

test.use({houseOpts: {cfg: FULL_CFG}});

const TV = 'media_player.living_room_tv';
const SPEAKER = 'media_player.living_room_speaker';
const WAKE = 'button.wake_on_lan_living_room_tv';
const SPEAKER_KEY = `speaker:${SPEAKER}`;
const SCENES_KEY = 'card:scenes';
const ORDER = [SPEAKER_KEY, 'media:tv', SCENES_KEY];

// the page: the bar over the grid of items; the sheets are `<hp-media-pane>`'s, beside it
const page = (house: House) => house.root().locator('#pane-media hp-dashboard-pane');
const bar = (house: House) => page(house).locator('hp-header-bar');
const pane = (house: House) => house.root().locator('#pane-media hp-media-pane');
const GRID = '#hdash-media';
const itemKeys = (house: House) =>
  house
    .root()
    .locator(`${GRID} > [data-key]`)
    .evaluateAll(els => els.map(el => el.getAttribute('data-key')));
const itemOf = (house: House, key: string) => page(house).locator(`${GRID} > [data-key="${key}"]`);
const sheet = (house: House) => pane(house).locator('hp-sheet');
// the speaker's card on the page, and the television's: the controls on them are the page's, and the sheet's are the pane's
const card = (house: House) => itemOf(house, SPEAKER_KEY).locator('hp-media-card');
const tvCard = (house: House) => itemOf(house, 'media:tv');
const power = (house: House) => tvCard(house).getByRole('button', {name: /^Turn the TV (on|off)$/});
const slider = (house: House) => card(house).getByRole('slider', {name: 'Living room volume'});
const calls = (house: House, prefix: string) => house.calls.filter(c => c.startsWith(prefix));
// the Media page: a tablet's tab, or a phone's More list
const goToMedia = async (house: House) => {
  if (test.info().project.name.startsWith('phone')) {
    await house.root().locator('#moretab').click();
    await house.root().locator('#morelist hp-stat-tile[key="media"] button').click();
  } else await house.tab('media');
};
const openMedia = async (house: House) => {
  await goToMedia(house);
  await expect(itemOf(house, SPEAKER_KEY)).toBeVisible();
};

test('7 the TV mute and power buttons send their services', async ({house}) => {
  tabletOnly();
  await openMedia(house);
  await tvCard(house).getByRole('button', {name: 'Mute', exact: true}).click();
  await power(house).click();
  await expectCall(house, /^media_player\.volume_mute /);
  await expectCall(house, /^media_player\.turn_off /);
});

test.describe('the tablet', () => {
  test.beforeEach(() => tabletOnly());

  test('the bar, with its chips, and the items in the default order: the speaker that plays large, then the television and the scenes', async ({
    house,
  }) => {
    await openMedia(house);
    await expect(bar(house).getByRole('heading', {level: 1, name: 'Media'})).toBeVisible();
    await expect(house.root().getByRole('heading', {level: 1})).toHaveCount(1);
    await expect(bar(house).locator('.chip').filter({hasText: 'TV'})).toHaveText('TV on');
    await expect(bar(house).locator('.chip').filter({hasText: 'playing'})).toHaveText('1 playing');
    await expect(bar(house).locator('hp-range-tabs')).toHaveCount(0);
    expect(await itemKeys(house)).toEqual(ORDER);
    await expect(itemOf(house, SPEAKER_KEY)).toHaveAttribute('data-size', 'l');
    await expect(itemOf(house, 'media:tv')).toHaveAttribute('data-size', 'w');
    await expect(itemOf(house, SCENES_KEY)).toHaveAttribute('data-size', 'row');
    // the list of players and the box and pods in a column are the sheets' now
    await expect(page(house).locator('hp-tv-box')).toHaveCount(1);
    await expect(page(house).locator('hp-speaker-pod, hp-media-tile')).toHaveCount(0);
    await expect(sheet(house)).toHaveCount(0);
  });

  test('the speaker card says the room, the track and who asked, and the television card its status', async ({
    house,
  }) => {
    await openMedia(house);
    await expect(card(house).locator('.room')).toHaveText('Living room');
    await expect(card(house).locator('.title')).toHaveText('Test tone');
    await expect(card(house).locator('.sub')).toContainText('Nobody');
    await expect(card(house).locator('button.tap')).toHaveAccessibleName('Living room, Playing');
    await expect(card(house).locator('button.tap')).toHaveAccessibleDescription('Opens the controls');
    await expect(tvCard(house).locator('button.tap')).toHaveAccessibleName(/^Samsung TV, /);
  });

  test('the bar says what is playing and follows the house: a speaker that pauses, a television that goes off', async ({
    house,
  }) => {
    await openMedia(house);
    await house.setState(SPEAKER, {state: 'paused'});
    await expect(bar(house).locator('.chip').filter({hasText: 'playing'})).toHaveText('Nothing playing');
    await house.setState(TV, {state: 'off'});
    await expect(bar(house).locator('.chip').filter({hasText: 'TV'})).toHaveText('TV off');
  });

  // every tap on a speaker or the television opens its controls alone (spec 53): a speaker's player, the television's remote, and no history
  test('a tap on each kind of tile opens its controls, with no chart and no range tabs', async ({house}) => {
    await openMedia(house);
    for (const [key, title, controls] of [
      [SPEAKER_KEY, 'Living room', 'hp-player'],
      ['media:tv', 'Samsung TV', 'hp-tv-remote'],
    ] as const) {
      await itemOf(house, key).locator('button.tap').click();
      await expect(sheet(house)).toHaveAttribute('open', '');
      await expect(sheet(house).getByRole('heading', {name: title})).toBeVisible();
      await expect(sheet(house).locator(controls)).toHaveCount(1);
      await expect(sheet(house).locator('hp-chart, hp-range-tabs')).toHaveCount(0);
      await sheet(house).locator('.close').click();
      await expect(sheet(house)).not.toHaveAttribute('open', '');
      await expect(sheet(house).locator('hp-player, hp-tv-remote'), 'a closed sheet holds nothing').toHaveCount(0);
    }
  });

  test("the player's transport: shuffle, previous, pause, next and repeat each send their service", async ({house}) => {
    await openMedia(house);
    await itemOf(house, SPEAKER_KEY).locator('button.tap').click();
    const player = sheet(house).locator('hp-player');
    await player.getByRole('button', {name: 'Shuffle'}).click();
    await expectCall(
      house,
      /^media_player\.shuffle_set \{"entity_id":"media_player\.living_room_speaker","shuffle":true\}$/,
    );
    await expect(player.getByRole('button', {name: 'Shuffle'})).toHaveAttribute('aria-pressed', 'true');
    await player.getByRole('button', {name: 'Previous track'}).click();
    await expectCall(house, /^media_player\.media_previous_track /);
    await player.getByRole('button', {name: 'Next track'}).click();
    await expectCall(house, /^media_player\.media_next_track /);
    await player.getByRole('button', {name: 'Repeat', exact: true}).click();
    await expectCall(
      house,
      /^media_player\.repeat_set \{"entity_id":"media_player\.living_room_speaker","repeat":"all"\}$/,
    );
    await player.getByRole('button', {name: 'Pause', exact: true}).click();
    await expectCall(house, /^media_player\.media_pause /);
    await expect(player.getByRole('button', {name: 'Play', exact: true})).toBeVisible();
    // a speaker that cannot group, alone in the house: no Group button, no switch, no Ungroup
    await expect(player.getByRole('button', {name: /Group speakers|Switch to another speaker|Ungroup/})).toHaveCount(0);
  });

  test('a second speaker that can group: the switch opens its player, and the group menu joins it, then Ungroup takes it out', async ({
    house,
  }) => {
    const GROUPING = 524288;
    await house.register('media_player.office_speaker', {platform: 'cast', area_id: 'office'});
    await house.setState('media_player.office_speaker', {
      state: 'paused',
      attributes: {friendly_name: 'Office speaker', volume_level: 0.55, supported_features: 1 | 4 | 16384 | GROUPING},
    });
    await house.setState(SPEAKER, {
      attributes: {
        friendly_name: 'Living room speaker',
        media_title: 'Test tone',
        media_artist: 'Nobody',
        volume_level: 0.35,
        supported_features: 16 | 32 | 4 | 1 | 16384 | GROUPING,
      },
    });
    await openMedia(house);
    await itemOf(house, SPEAKER_KEY).locator('button.tap').click();
    const player = sheet(house).locator('hp-player');
    await player.getByRole('button', {name: 'Group speakers'}).click();
    await player.getByRole('menuitemcheckbox', {name: 'Office'}).click();
    await expectCall(
      house,
      /^media_player\.join \{"entity_id":"media_player\.living_room_speaker","group_members":\["media_player\.office_speaker"\]\}$/,
    );
    // the group shows at once: the chip, the group's volume and Ungroup
    await expect(player.locator('.chip')).toHaveText('Office');
    await expect(player.getByRole('slider', {name: 'Group volume'})).toHaveAttribute('aria-valuenow', '45');
    await player.getByRole('button', {name: 'Each speaker’s volume'}).click();
    await expect(player.getByRole('slider', {name: 'Office volume'})).toBeVisible();
    await player.getByRole('button', {name: 'Ungroup'}).click();
    await expectCall(house, /^media_player\.unjoin \{"entity_id":\["media_player\.office_speaker"\]\}$/);
    await expect(player.locator('.chip')).toHaveCount(0);
    // the switch: the office speaker's player, in the same sheet
    await player.getByRole('button', {name: 'Switch to another speaker'}).click();
    await player.getByRole('menuitem', {name: 'Office'}).click();
    await expect(sheet(house).getByRole('heading', {name: 'Office'})).toBeVisible();
    await expect(sheet(house).getByRole('slider', {name: 'Office volume'})).toHaveAttribute('aria-valuenow', '55');
  });

  test("the remote: an app, an input, the pad's arrows, OK, Back and Home, and the volume's − and +", async ({
    house,
  }) => {
    await openMedia(house);
    await itemOf(house, 'media:tv').locator('button.tap').click();
    const remote = sheet(house).locator('hp-tv-remote');
    await expect(remote.getByRole('button', {name: 'Netflix'})).toHaveAttribute('aria-pressed', 'true');
    await remote.getByRole('button', {name: 'YouTube'}).click();
    await expectCall(
      house,
      /^media_player\.select_source \{"entity_id":"media_player\.living_room_tv","source":"YouTube"\}$/,
    );
    await expect(remote.getByRole('button', {name: 'YouTube'})).toHaveAttribute('aria-pressed', 'true');
    await remote.getByRole('radio', {name: 'HDMI'}).click();
    await expectCall(
      house,
      /^media_player\.select_source \{"entity_id":"media_player\.living_room_tv","source":"HDMI"\}$/,
    );
    for (const [name, key] of [
      ['Up', 'KEY_UP'],
      ['Down', 'KEY_DOWN'],
      ['Left', 'KEY_LEFT'],
      ['Right', 'KEY_RIGHT'],
      ['OK', 'KEY_ENTER'],
      ['Back', 'KEY_RETURN'],
      ['Home', 'KEY_HOME'],
    ] as const) {
      await remote.getByRole('button', {name, exact: true}).click();
      await expectCall(
        house,
        new RegExp(`^remote\\.send_command \\{"entity_id":"remote\\.living_room_tv","command":"${key}"\\}$`),
      );
    }
    await remote.getByRole('button', {name: 'Volume up'}).click();
    await expectCall(house, /^media_player\.volume_up /);
    await remote.getByRole('button', {name: 'Volume down'}).click();
    await expectCall(house, /^media_player\.volume_down /);
    await remote.getByRole('button', {name: 'Mute', exact: true}).click();
    await expectCall(house, /^media_player\.volume_mute /);
  });

  test('the remote of a television that is off: only the power is a control', async ({house}) => {
    await house.setState(TV, {state: 'off'});
    await openMedia(house);
    await itemOf(house, 'media:tv').locator('button.tap').click();
    const remote = sheet(house).locator('hp-tv-remote');
    await expect(remote.getByRole('button', {name: 'Turn the TV on'})).toBeVisible();
    // the rest is drawn, so nothing moves when it turns on, but inert: no tap, no focus, nothing a screen reader offers
    for (const rest of await remote.locator('.rest').all()) await expect(rest).toHaveAttribute('inert', '');
  });

  test("a quick action on a tile stays on the tile: the television's power and the speaker's play open no sheet", async ({
    house,
  }) => {
    await openMedia(house);
    await card(house).getByRole('button', {name: 'Pause', exact: true}).click();
    await expectCall(house, /^media_player\.media_pause \{"entity_id":"media_player\.living_room_speaker"\}$/);
    await tvCard(house).getByRole('button', {name: 'Mute', exact: true}).click();
    await expectCall(house, /^media_player\.volume_mute /);
    await expect(sheet(house)).toHaveCount(0);
  });

  test('has no serious or critical accessibility finding: the bar, the cards, and the sheet over them', async ({
    house,
  }) => {
    await openMedia(house);
    const serious = async () => {
      const {violations} = await new AxeBuilder({page: house.page}).include('home-panel').analyze();
      return violations.filter(v => v.impact === 'serious' || v.impact === 'critical').map(v => v.id);
    };
    expect(await serious()).toEqual([]);
    await itemOf(house, SPEAKER_KEY).locator('button.tap').click();
    await expect(sheet(house).locator('hp-player')).toBeVisible();
    expect(await serious()).toEqual([]);
    await sheet(house).locator('.close').click();
    await itemOf(house, 'media:tv').locator('button.tap').click();
    await expect(sheet(house).locator('hp-tv-remote')).toBeVisible();
    expect(await serious()).toEqual([]);
  });

  test.describe('a burst of taps', () => {
    test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON}});

    // The control waits 450 ms after the last tap. Five clicks on the real clock are five actionability checks, which a busy machine can space more than 450 ms apart, so the wait
    // would end mid-burst and send twice: the page's clock stands still instead, so the burst is one burst however slow the clicks are, and only fastForward ends the wait.
    test("five quick taps on a speaker's + show each level at once and send one volume_set, at the last level", async ({
      house,
    }) => {
      await openMedia(house);
      await house.clock.pauseAt((await house.page.evaluate(() => Date.now())) + 1000);
      const up = card(house).getByRole('button', {name: 'Volume up'});
      for (let i = 0; i < 5; i++) await up.click();
      await expect(slider(house)).toHaveAttribute('aria-valuenow', '60');
      await expect(card(house).locator('.vv')).toHaveText('60%');
      expect(calls(house, 'media_player.volume_set'), 'nothing sent while the taps may go on').toHaveLength(0);
      await house.clock.fastForward(450);
      await expectCall(
        house,
        /^media_player\.volume_set \{"entity_id":"media_player\.living_room_speaker","volume_level":0\.6\}$/,
      );
      expect(calls(house, 'media_player.volume_set'), 'one call for the burst').toHaveLength(1);
    });
  });

  // the slider's own box: the rail the pointer is read along, where a knob's centre is for a level (the rail keeps 14 px free at each end)
  const rail = async (house: House) => (await card(house).locator('hp-slider .sl-rail').boundingBox())!;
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
    await openMedia(house);
    await expect(slider(house)).toHaveAttribute('aria-valuenow', '35');
    await dragTo(house, 35, 72);
    await expect(slider(house)).toHaveAttribute('aria-valuenow', '72');
    await expect(slider(house)).toHaveAttribute('aria-valuetext', '72%');
    await expect(card(house).locator('.vv')).toHaveText('72%');
    await expectCall(house, volumeCall('0\\.72'));
    expect(calls(house, 'media_player.volume_set'), 'one call for the drag').toHaveLength(1);
  });

  test('a press on the rail moves the knob there and sends that level once', async ({house}) => {
    await openMedia(house);
    const to = await atLevel(house, 80);
    await house.page.mouse.click(to.x, to.y);
    await expect(slider(house)).toHaveAttribute('aria-valuenow', '80');
    await expect(card(house).locator('.vv')).toHaveText('80%');
    await expectCall(house, volumeCall('0\\.8'));
    expect(calls(house, 'media_player.volume_set'), 'one call for the press').toHaveLength(1);
  });

  test('a press on the knob itself does not move it, and sends nothing', async ({house}) => {
    await openMedia(house);
    const knob = (await slider(house).boundingBox())!;
    // 8 px off the knob's centre, still on the knob
    await house.page.mouse.click(knob.x + knob.width / 2 + 8, knob.y + knob.height / 2);
    await expect(slider(house)).toHaveAttribute('aria-valuenow', '35');
    await house.page.waitForTimeout(600);
    expect(calls(house, 'media_player.volume_set'), 'nothing changed, nothing sent').toHaveLength(0);
  });

  // #1020: the knob is 28 px, but a finger lands on the rail, whose invisible ::before is 44 tall (HIG, Buttons): so the knob is no control of its own to enlarge
  test("a finger 21 px above or below the knob's centre is on the rail, which takes the touch", async ({house}) => {
    await openMedia(house);
    const probes = await slider(house).evaluate(k => {
      const r = k.getBoundingClientRect();
      const root = k.getRootNode() as ShadowRoot;
      return [-21, 21].map(
        dy => !!root.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2 + dy)?.closest('.sl-rail'),
      );
    });
    expect(probes).toEqual([true, true]);
  });

  test("the keys set a speaker's volume: a step, ten steps and the ends, each shown at once and one volume_set after", async ({
    house,
  }) => {
    await openMedia(house);
    await slider(house).focus();
    await house.page.keyboard.press('ArrowRight');
    await house.page.keyboard.press('ArrowRight');
    await house.page.keyboard.press('ArrowLeft');
    await expect(slider(house)).toHaveAttribute('aria-valuenow', '36');
    await house.page.keyboard.press('PageUp');
    await expect(slider(house)).toHaveAttribute('aria-valuenow', '46');
    await expect(card(house).locator('.vv')).toHaveText('46%');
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
    await openMedia(house);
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

  test('the slider is a named slider with its ends and the level as text, and axe finds nothing serious on the page', async ({
    house,
  }) => {
    await openMedia(house);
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
    // the element the card draws, on its own as a range, beside the panel
    await openMedia(house);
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
    chromiumOnly('Playwright has no reduced transparency in any engine, so the test asks Chromium through CDP');
    const cdp = await house.page.context().newCDPSession(house.page);
    await cdp.send('Emulation.setEmulatedMedia', {features: [{name: 'prefers-reduced-transparency', value: 'reduce'}]});
    await openMedia(house);
    const fill = card(house).locator('hp-slider .sl-fill');
    await expect(fill).toHaveCSS('background-image', 'none');
    await expect(fill).toHaveCSS('background-color', /^rgb\(\d+, \d+, \d+\)$/);
    await cdp.detach();
  });

  test('the slider has the − and + buttons at its ends, and the TV card has no grey placeholder', async ({house}) => {
    await openMedia(house);
    const box = tvCard(house).locator('hp-tv-box');
    await expect(box.getByText('Now on Netflix', {exact: true})).toBeVisible();
    await expect(box.locator('.tvscreen')).toHaveCount(0);
    await expect(power(house)).toHaveAttribute('aria-pressed', 'true');
    // the test house's TV says only `on`, so its play button claims neither Play nor Pause; the card no longer explains a slider it does not have
    await expect(box.getByRole('button', {name: 'Play or pause', exact: true})).toBeVisible();
    await expect(page(house).getByText(/no slider/)).toHaveCount(0);
    await card(house).getByRole('button', {name: 'Volume down'}).click();
    await expect(slider(house)).toHaveAttribute('aria-valuenow', '30');
  });

  // spec 43, Controls 10: the television's keys are clear glass, its power and the speaker's play are tinted in the Media hue, the − and + are clear round buttons
  test('the keys are clear glass keys, the power and play tinted round buttons, and the − and + clear round ones, each keeping its name', async ({
    house,
  }) => {
    await openMedia(house);
    const box = tvCard(house).locator('hp-tv-box');
    const keys = box.locator('.tvkeys button');
    await expect(keys).toHaveCount(4);
    for (const key of await keys.all()) await expect(key).toHaveClass(/\bbtn-clear\b.*\bkey\b|\bkey\b.*\bbtn-clear\b/);
    await expect(box.getByRole('button', {name: 'Mute', exact: true})).toBeVisible();
    await expect(power(house)).toHaveClass(/\bbtn-tint\b/);
    await expect(power(house)).toHaveClass(/\bround\b/);
    const play = card(house).getByRole('button', {name: 'Pause', exact: true});
    await expect(play).toHaveClass(/\bbtn-tint\b/);
    await expect(play).toHaveClass(/\bround\b/);
    for (const name of ['Volume down', 'Volume up']) {
      const step = card(house).getByRole('button', {name});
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

  // a press that is held 800 ms starts the page's edit mode (its arranging wobble), so each target has a page of its own and is pressed once
  for (const [name, find] of [
    ['a remote key', (house: House) => tvCard(house).locator('hp-tv-box .tvkeys button').nth(1)],
    ['the power button', (house: House) => power(house)],
    ["a speaker's volume step", (house: House) => card(house).getByRole('button', {name: 'Volume up'})],
  ] as const)
    test(`a press dips ${name} to 0.97`, async ({house}) => {
      await house.page.emulateMedia({reducedMotion: 'no-preference'});
      await openMedia(house);
      const target = find(house);
      // the cards settle into the grid as the page opens, over a second or two: press where the target has come to rest (four reads in a row at the same place)
      let rest = 0;
      let last = '';
      await expect
        .poll(
          async () => {
            const now = JSON.stringify(await target.boundingBox());
            rest = now === last ? rest + 1 : 0;
            last = now;
            return rest;
          },
          {intervals: [150], timeout: 15_000},
        )
        .toBeGreaterThanOrEqual(4);
      const at = (await target.boundingBox())!;
      await house.page.mouse.move(at.x + at.width / 2, at.y + at.height / 2);
      await house.page.mouse.down();
      // read the dip inside the page, a frame at a time
      const dipped = await target.evaluate(
        el =>
          new Promise<string>(resolve => {
            const start = performance.now();
            const look = () => {
              const transform = getComputedStyle(el).transform;
              if (transform === 'matrix(0.97, 0, 0, 0.97, 0, 0)' || performance.now() - start > 600) resolve(transform);
              else requestAnimationFrame(look);
            };
            look();
          }),
      );
      expect(dipped).toBe('matrix(0.97, 0, 0, 0.97, 0, 0)');
      // the hand lifts on the button: a release outside the page is not heard
      await house.page.mouse.up();
    });

  test('Material keeps its own remote keys and round buttons: 48 px keys, a rounded square play button', async ({
    house,
  }) => {
    await setDesign(house, 'material');
    await openMedia(house);
    const key = tvCard(house).locator('hp-tv-box .tvkeys button').first();
    expect((await key.boundingBox())!.height).toBe(48);
    const step = card(house).getByRole('button', {name: 'Volume up'});
    expect(await step.evaluate(el => getComputedStyle(el).borderRadius)).not.toBe('50%');
  });

  test("the television's play button says Pause while it plays and Play while it is paused", async ({house}) => {
    await openMedia(house);
    const box = tvCard(house).locator('hp-tv-box');
    await house.setState(TV, {state: 'playing'});
    await expect(box.getByRole('button', {name: 'Pause', exact: true})).toBeVisible();
    await house.setState(TV, {state: 'paused'});
    await expect(box.getByRole('button', {name: 'Play', exact: true})).toBeVisible();
  });

  test('the card says the room and the track, whole, with the volume under them', async ({house}) => {
    await openMedia(house);
    const room = card(house).locator('.room');
    await expect(room).toHaveText('Living room');
    const {clipped} = await room.evaluate(el => ({clipped: el.scrollWidth > el.clientWidth}));
    expect(clipped, 'not clipped').toBe(false);
    await expect(card(house).locator('.title')).toHaveText('Test tone');
    const name = (await room.boundingBox())!;
    const volume = (await card(house).getByRole('button', {name: 'Volume down'}).boundingBox())!;
    expect(volume.y, 'the volume sits under the name').toBeGreaterThanOrEqual(name.y + name.height);
  });

  // the volume control cancels its waiting send in disconnectedCallback and releases the level it held, and its connectedCallback arms nothing:
  // a fresh tap starts a fresh wait
  test('a volume tap whose card leaves the document within the wait sends nothing, even when the panel comes back', async ({
    house,
  }) => {
    await openMedia(house);
    await card(house).getByRole('button', {name: 'Volume up'}).click();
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
    await openMedia(house);
    await card(house).getByRole('button', {name: 'Play', exact: true}).click();
    // the harness never answers with a new state, so what shows is the value the tap holds
    await expect(card(house).getByRole('button', {name: 'Pause', exact: true})).toBeEnabled();
    await expectCall(house, /^media_player\.media_play \{"entity_id":"media_player\.living_room_speaker"\}$/);
    await expect(house.root().locator('#toast')).toHaveText('Living room playing');
  });

  test.describe('a television that will not turn on', () => {
    test.beforeEach(async ({house}) => {
      await house.setState(TV, {state: 'off'});
    });

    test('is woken by its wake-on-LAN button when the house has one', async ({house}) => {
      await house.setState(WAKE, {state: 'unknown', attributes: {friendly_name: 'Wake on LAN TV'}});
      await openMedia(house);
      await house.failNext('media_player.turn_on');
      await power(house).click();
      await expectCall(house, /^button\.press \{"entity_id":"button\.wake_on_lan_living_room_tv"\}$/);
      await expect(house.root().locator('#toast')).toHaveText('Turning the TV on');
      await expect(power(house)).toHaveAttribute('aria-pressed', 'true');
    });

    test('says why in a toast that stays, and its power button returns to off, when the house has none', async ({
      house,
    }) => {
      await openMedia(house);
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
      await openMedia(house);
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
    // A tripwire: the speaker's volume is changed in its state object in place, which no store notices (it compares references), so a card shows
    // it only if it draws again. A thermostat change must not make it draw: an item listens to the Media ids alone, and a page that draws
    // again for the shell's own reasons hands each item what it already had.
    test('a thermostat change draws nothing in the items, the box or the cards', async ({house}) => {
      await openMedia(house);
      await expect(slider(house)).toHaveAttribute('aria-valuenow', '35');
      await house.page.evaluate(id => {
        const states = (window as unknown as {hass: {states: Record<string, {attributes: Record<string, unknown>}>}})
          .hass.states;
        states[id].attributes.volume_level = 0.9;
      }, SPEAKER);
      await house.mutations.reset();
      await house.setState('climate.living_room', {attributes: {temperature: 23}});
      await house.page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
      expect(await house.mutations.count('hp-media-item, hp-media-card, hp-tv-box, hp-media-pane'), 'mutations').toBe(
        0,
      );
      await expect(slider(house)).toHaveAttribute('aria-valuenow', '35');
    });
  });
});

// the page is the shell's: an admin arranges it as Home, and the order is saved under `media`
test.describe('arranging the page', () => {
  const saves = (house: House) => house.ws.filter(m => m.type === 'frontend/set_system_data');
  const saved = (house: House) =>
    (
      saves(house).at(-1)!.value as {layouts: Record<string, Record<string, {items: Array<{key: string}>}>>}
    ).layouts.media[test.info().project.name.startsWith('phone') ? 'phone' : 'tablet'].items.map(i => i.key);

  test('an admin moves the television a place earlier, and the layout is saved under media', async ({house}) => {
    await openMedia(house);
    await house.root().locator('#gear').click();
    await house.root().locator('[data-edit]').click();
    await expect(page(house)).toHaveAttribute('editing');
    const box = house.root().locator('hp-item-controls .box[data-key="media:tv"]');
    await box.locator('.menu-btn').click();
    await box.getByRole('menu').getByRole('menuitem', {name: 'Move earlier'}).click();
    await expect.poll(() => saves(house).length).toBeGreaterThan(0);
    expect(saves(house)[0].key).toBe('home_panel');
    expect(saved(house)).toEqual(['media:tv', SPEAKER_KEY, SCENES_KEY]);
    await house.root().getByRole('button', {name: 'Done'}).click();
    expect(await itemKeys(house)).toEqual(saved(house));
  });
});

test.describe('the phone', () => {
  test.beforeEach(async ({house}) => {
    phoneOnly();
    await openMedia(house);
  });

  // a panel by the name a screen reader gives it; what the sheet holds is slotted, so it is the element's child and not the panel's
  const panel = (house: House, name: string) => house.root().getByRole('dialog', {name});

  test('the bar and the items, in the default order, as cards', async ({house}) => {
    await expect(bar(house).getByRole('heading', {level: 1, name: 'Media'})).toBeVisible();
    await expect(bar(house).locator('.chip').filter({hasText: 'playing'})).toHaveText('1 playing');
    expect(await itemKeys(house)).toEqual(ORDER);
    await expect(card(house)).toBeVisible();
    await expect(tvCard(house).locator('hp-tv-box')).toBeVisible();
    await expect(itemOf(house, SCENES_KEY).getByRole('button', {name: /Movie night/})).toBeVisible();
    await expect(page(house).locator('hp-speaker-pod, hp-media-tile')).toHaveCount(0);
  });

  test("a tap on the television's card opens its remote, and Escape closes it and gives the card its focus back", async ({
    house,
  }) => {
    await tvCard(house).locator('button.tap').click();
    await expect(panel(house, 'Samsung TV')).toBeVisible();
    await expect(sheet(house).locator('hp-tv-remote')).toBeVisible();
    await expect(sheet(house).getByRole('button', {name: 'Turn the TV off'})).toBeVisible();
    await house.page.keyboard.press('Escape');
    await expect(panel(house, 'Samsung TV')).toBeHidden();
    await expect(sheet(house).locator('hp-tv-remote'), 'a closed sheet holds no remote').toHaveCount(0);
    await expect(tvCard(house).locator('button.tap')).toBeFocused();
  });

  test("a speaker's card opens its player, Enter as well as a tap", async ({house}) => {
    await card(house).locator('button.tap').press('Enter');
    await expect(panel(house, 'Living room')).toBeVisible();
    await expect(sheet(house).locator('hp-player')).toHaveCount(1);
  });

  test("the card's play button and the television's power button are the tinted round buttons of the Media hue, 44 px or more, and keep their names", async ({
    house,
  }) => {
    for (const button of [
      tvCard(house).getByRole('button', {name: 'Turn the TV off'}),
      card(house).getByRole('button', {name: 'Pause', exact: true}),
    ]) {
      await expect(button).toHaveClass(/\bbtn-tint\b/);
      await expect(button).toHaveClass(/\bround\b/);
      const box = (await button.boundingBox())!;
      expect(box.width).toBeGreaterThanOrEqual(44);
      expect(box.height).toBeGreaterThanOrEqual(44);
    }
  });

  test("the power button on the television's card turns it off at once, and opens nothing", async ({house}) => {
    await expect(power(house)).toHaveAttribute('aria-pressed', 'true');
    await power(house).click();
    await expect(tvCard(house).getByRole('button', {name: 'Turn the TV on'})).toHaveAttribute('aria-pressed', 'false');
    await expectCall(house, /^media_player\.turn_off \{"entity_id":"media_player\.living_room_tv"\}$/);
    await expect(house.root().getByRole('dialog')).toHaveCount(0);
  });

  test("the play button on a speaker's card pauses it at once, and opens nothing", async ({house}) => {
    await card(house).getByRole('button', {name: 'Pause', exact: true}).click();
    await expect(card(house).getByRole('button', {name: 'Play', exact: true})).toBeEnabled();
    await expectCall(house, /^media_player\.media_pause \{"entity_id":"media_player\.living_room_speaker"\}$/);
    await expect(house.root().getByRole('dialog')).toHaveCount(0);
    // the toast names the room the card shows, not the entity's own name
    await expect(house.root().locator('#toast')).toHaveText('Living room paused');
  });

  test("the arrow keys set a speaker's volume: each step shows at once, one volume_set goes when the keys stop, and nothing opens", async ({
    house,
  }) => {
    await slider(house).press('ArrowUp');
    await slider(house).press('ArrowUp');
    await expect(slider(house)).toHaveAttribute('aria-valuenow', '37');
    await expectCall(
      house,
      /^media_player\.volume_set \{"entity_id":"media_player\.living_room_speaker","volume_level":0\.37\}$/,
    );
    expect(calls(house, 'media_player.volume_set'), 'one call for the burst').toHaveLength(1);
    await expect(house.root().getByRole('dialog'), 'a key on the volume opens nothing').toHaveCount(0);
  });

  test('the slider is named for the volume, and the tap says it opens the controls', async ({house}) => {
    await expect(slider(house)).toHaveAccessibleName('Living room volume');
    await expect(card(house).getByRole('button', {name: 'Living room, Playing'})).toHaveAccessibleDescription(
      'Opens the controls',
    );
  });

  test('the sheet over the cards has no serious or critical accessibility finding', async ({house}) => {
    await card(house).locator('button.tap').click();
    await expect(sheet(house).locator('hp-player')).toBeVisible();
    const {violations} = await new AxeBuilder({page: house.page}).include('home-panel').analyze();
    expect(violations.filter(v => v.impact === 'serious' || v.impact === 'critical').map(v => v.id)).toEqual([]);
  });

  // the speaker's sheet holds <hp-slider>; a finger on it sends real touch events (CDP, as a device sends them), which the browser may take as a pan
  test.describe('with a finger on the sheet’s volume slider', () => {
    test.use({hasTouch: true});

    const sheetSlider = (house: House) => sheet(house).getByRole('slider', {name: 'Living room volume'});
    const touchDrag = async (house: House, x: number, y: number, dx: number, dy: number) => {
      chromiumOnly('a finger is sent as real touch events through CDP, which only Chromium has');
      const cdp = await house.page.context().newCDPSession(house.page);
      const send = (type: string, px?: number, py?: number) =>
        cdp.send('Input.dispatchTouchEvent', {type, touchPoints: px === undefined ? [] : [{x: px, y: py!}]});
      await send('touchStart', x, y);
      for (let i = 1; i <= 12; i++) await send('touchMove', x + (dx * i) / 12, y + (dy * i) / 12);
      await send('touchEnd');
      await cdp.detach();
    };

    test.beforeEach(async ({house}) => {
      await card(house).locator('button.tap').press('Enter');
      await expect(sheetSlider(house)).toHaveAttribute('aria-valuenow', '35');
      // a sheet taller than the screen, so a vertical move has somewhere to scroll
      await sheet(house).evaluate(el => {
        const tall = document.createElement('div');
        tall.style.height = '1200px';
        el.append(tall);
      });
      await sheetSlider(house).scrollIntoViewIfNeeded();
      await house.page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
    });

    test('a vertical move that starts on the rail scrolls the sheet, and the volume stays where it was', async ({
      house,
    }) => {
      const scroller = sheet(house).locator('.panel');
      const before = await scroller.evaluate(el => el.scrollTop);
      const rail = (await sheet(house).locator('hp-slider .sl-rail').boundingBox())!;
      // a finger that goes up 200 px, with a few pixels of drift to the side
      await touchDrag(house, rail.x + rail.width * 0.8, rail.y + rail.height / 2, 6, -200);
      await expect.poll(() => scroller.evaluate(el => el.scrollTop)).toBeGreaterThan(before + 50);
      await expect(sheetSlider(house)).toHaveAttribute('aria-valuenow', '35');
      await house.page.waitForTimeout(600);
      expect(calls(house, 'media_player.volume_set'), 'a scroll sets nothing').toHaveLength(0);
    });

    test('a sideways move on the rail slides the knob and sends one volume_set', async ({house}) => {
      const scroller = sheet(house).locator('.panel');
      const before = await scroller.evaluate(el => el.scrollTop);
      const rail = (await sheet(house).locator('hp-slider .sl-rail').boundingBox())!;
      const y = rail.y + rail.height / 2;
      await touchDrag(house, rail.x + 14 + 0.35 * (rail.width - 28), y, 0.4 * (rail.width - 28), 0);
      await expect(sheetSlider(house)).toHaveAttribute('aria-valuenow', '75');
      expect(await scroller.evaluate(el => el.scrollTop), 'no scroll').toBe(before);
      await expectCall(
        house,
        /^media_player\.volume_set \{"entity_id":"media_player\.living_room_speaker","volume_level":0\.75\}$/,
      );
      expect(calls(house, 'media_player.volume_set'), 'one call for the slide').toHaveLength(1);
    });
  });
});

// a house that keeps the players as small tiles (the layout saved for the phone): the kit's device tile, which the room views draw too
test.describe('the phone, with the players as small tiles', () => {
  test.use({
    houseOpts: {
      cfg: FULL_CFG,
      sysdata: {
        home_panel: {
          layouts: {
            media: {
              phone: {
                items: [
                  {key: SPEAKER_KEY, size: 's'},
                  {key: 'media:tv', size: 's'},
                ],
                hidden: [],
              },
            },
          },
        },
      },
    },
  });

  test.beforeEach(async ({house}) => {
    phoneOnly();
    await openMedia(house);
  });

  const tile = (house: House, key: string) => itemOf(house, key).locator('hp-media-tile');
  const speakerTile = (house: House) => tile(house, SPEAKER_KEY);
  const tvTile = (house: House) => tile(house, 'media:tv');
  const panel = (house: House, name: string) => house.root().getByRole('dialog', {name});

  test("a tap on the television's tile opens its remote, and Escape closes it and gives the tile its focus back", async ({
    house,
  }) => {
    await tvTile(house).getByRole('button', {name: 'Samsung TV, On'}).click();
    await expect(panel(house, 'Samsung TV')).toBeVisible();
    await expect(sheet(house).locator('hp-tv-remote')).toBeVisible();
    await expect(sheet(house).getByRole('button', {name: 'Turn the TV off'})).toBeVisible();
    await house.page.keyboard.press('Escape');
    await expect(panel(house, 'Samsung TV')).toBeHidden();
    await expect(tvTile(house).getByRole('button', {name: /Samsung TV/})).toBeFocused();
  });

  test("a speaker's tile opens its player, Enter as well as a tap", async ({house}) => {
    await speakerTile(house)
      .getByRole('button', {name: /Living room/})
      .press('Enter');
    await expect(panel(house, 'Living room')).toBeVisible();
    await expect(sheet(house).locator('hp-player')).toHaveCount(1);
  });

  test("the tile's power and play buttons are the tinted round buttons of the Media hue, 44 px, and keep their names", async ({
    house,
  }) => {
    for (const button of [
      tvTile(house).getByRole('button', {name: 'Turn the TV off'}),
      speakerTile(house).getByRole('button', {name: 'Pause', exact: true}),
    ]) {
      await expect(button).toHaveClass(/\bbtn-tint\b/);
      await expect(button).toHaveClass(/\bround\b/);
      const box = (await button.boundingBox())!;
      expect([box.width, box.height]).toEqual([44, 44]);
    }
  });

  test("the power button on the television's tile turns it off at once, and opens nothing", async ({house}) => {
    const off = tvTile(house).getByRole('button', {name: 'Turn the TV off'});
    await expect(off).toHaveAttribute('aria-pressed', 'true');
    await off.click();
    await expect(tvTile(house).getByRole('button', {name: 'Turn the TV on'})).toHaveAttribute('aria-pressed', 'false');
    await expectCall(house, /^media_player\.turn_off \{"entity_id":"media_player\.living_room_tv"\}$/);
    await expect(house.root().getByRole('dialog')).toHaveCount(0);
  });

  test("the play button on a speaker's tile pauses it at once, and opens nothing", async ({house}) => {
    await speakerTile(house).getByRole('button', {name: 'Pause', exact: true}).click();
    await expect(speakerTile(house).getByRole('button', {name: 'Play', exact: true})).toBeEnabled();
    await expectCall(house, /^media_player\.media_pause \{"entity_id":"media_player\.living_room_speaker"\}$/);
    await expect(house.root().getByRole('dialog')).toHaveCount(0);
    await expect(house.root().locator('#toast')).toHaveText('Living room paused');
  });

  // a tile is the kit's device tile (spec 30 A12): its words and its fill are the tile's, and a speaker's volume is the level its slide or its keys set
  test('draws each player as a device tile: the television is On with its drawing, the speaker Playing with its volume as the fill', async ({
    house,
  }) => {
    const tv = tvTile(house).locator('hp-device-tile');
    await expect(tv.locator('.state .now')).toHaveText('On');
    await expect(tv.locator('.kind')).toHaveText('Television · Netflix');
    await expect(tv).toHaveAttribute('tone', 'media');
    await expect(tv).toHaveAttribute('active', '');
    const speaker = speakerTile(house).locator('hp-device-tile');
    await expect(speaker.locator('.state .now')).toHaveText('Playing');
    await expect(speaker.locator('.kind')).toHaveText('Speaker · Test tone · Nobody');
    await expect(speaker.locator('.wash.fill')).toHaveCSS('width', /^\d/);
    await expect(speakerTile(house).getByRole('slider', {name: 'Living room volume'})).toHaveAttribute(
      'aria-valuenow',
      '35',
    );
    // a speaker that pauses is still a tile with its level, and no longer lit
    await house.setState(SPEAKER, {state: 'paused'});
    await expect(speaker.locator('.state .now')).toHaveText('Paused');
    await expect(speaker).not.toHaveAttribute('active', '');
  });

  // ADR 0078: the device registry says what a player is, and a HomePod mini, a HomePod or an Apple TV wears its own drawing, badge and kind word
  test('a speaker the registry calls a HomePod mini, a HomePod or an Apple TV is drawn as one, and any other stays a speaker', async ({
    house,
  }) => {
    const speaker = speakerTile(house).locator('hp-device-tile');
    await expect(speaker).toHaveAttribute('object', 'speaker');
    for (const [model, object, word] of [
      ['HomePod mini', 'homePodMini', 'HomePod mini'],
      ['HomePod (gen 2)', 'homePod', 'HomePod'],
      ['Apple TV 4K (gen 3)', 'appleTv', 'Apple TV'],
    ] as const) {
      await house.registerDevice('pod', {manufacturer: 'Apple Inc.', model, area_id: 'living_room'});
      await house.register(SPEAKER, {platform: 'apple_tv', area_id: 'living_room', device_id: 'pod'});
      await expect(speaker).toHaveAttribute('object', object);
      await expect(speaker.locator('.kind')).toHaveText(`${word} · Test tone · Nobody`);
      await expect(speaker.locator('svg.obj')).toHaveCount(1);
    }
    await house.registerDevice('pod', {manufacturer: 'Sonos', model: 'One', area_id: 'living_room'});
    await expect(speaker).toHaveAttribute('object', 'speaker');
  });

  test("the arrow keys set a speaker's volume: each step shows at once, one volume_set goes when the keys stop, and nothing opens", async ({
    house,
  }) => {
    const volume = speakerTile(house).getByRole('slider', {name: 'Living room volume'});
    await volume.press('ArrowUp');
    await volume.press('ArrowUp');
    await expect(volume).toHaveAttribute('aria-valuenow', '45');
    await expectCall(
      house,
      /^media_player\.volume_set \{"entity_id":"media_player\.living_room_speaker","volume_level":0\.45\}$/,
    );
    expect(calls(house, 'media_player.volume_set'), 'one call for the burst').toHaveLength(1);
    await expect(house.root().getByRole('dialog'), 'a key on the volume opens nothing').toHaveCount(0);
  });

  test("a slide across a paused speaker's tile draws its fill, so the hand has something to move", async ({house}) => {
    await house.setState(SPEAKER, {state: 'paused'});
    const speaker = speakerTile(house).locator('hp-device-tile');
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

  test("a slide across a speaker's tile sets its volume, and a slide is no tap: the sheet stays shut", async ({
    house,
  }) => {
    const box = (await speakerTile(house).locator('hp-device-tile').boundingBox())!;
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
    await expect(page(house).locator('hp-media-tile')).toHaveCount(2);
    await expect(page(house).locator('hp-tv-box, hp-speaker-pod')).toHaveCount(0);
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
    // Dinner ran two hours ago, so Movie night is the scene used last (spec 51)
    await expect(line(house, 'Movie night')).toHaveText('Used last 5 min ago');
    await house.clock.fastForward(60_000);
    await expect(line(house, 'Movie night')).toHaveText('Used last 6 min ago');
  });

  // spec 51: each tile shows the colours its lights took when it last ran, read from the recorder, and the scene used last is marked
  test('a scene with lights shows a dot for each, and the later of two scenes is marked Used last', async ({house}) => {
    const ran = await house.page.evaluate(() => new Date(Date.now() - 60 * 60_000).toISOString());
    await house.setState('scene.dinner', {
      attributes: {friendly_name: 'Dinner', entity_id: ['light.living_room_1', 'light.office_1']},
    });
    await house.setState('scene.movie_night', {state: ran});
    await expect(tile(house, 'Dinner').locator('.look i.on')).toHaveCount(2);
    await expect(tile(house, 'Movie night')).toHaveClass(/\blast\b/);
    await expect(line(house, 'Movie night')).toHaveText('Used last 1 h ago');
    await expect(tile(house, 'Dinner')).not.toHaveClass(/\blast\b/);
    await expect(tile(house, 'Movie night').locator('.look')).toHaveCount(0);
  });

  test('a recorder that fails leaves no dots, and a tap still sends scene.turn_on alone', async ({house}) => {
    await house.page.evaluate(() => window.house.failHistory(true));
    await house.setState('scene.dinner', {
      attributes: {friendly_name: 'Dinner', entity_id: ['light.living_room_1', 'light.office_1']},
    });
    await expect(line(house, 'Dinner')).toHaveText('Last 2 h ago');
    await expect(tile(house, 'Dinner').locator('.look')).toHaveCount(0);
    // the failed read is logged, as the other history controllers do, and the page goes on
    await expect.poll(() => house.errors.length).toBeGreaterThan(0);
    // every Scenes row of the panel (Home's, Lights' and Media's) asks, and each says so once
    expect(house.errors.filter(e => !e.startsWith('home-panel scene look'))).toEqual([]);
    house.errors.length = 0;
    await tile(house, 'Dinner').click();
    await expectCall(house, /^scene\.turn_on \{"entity_id":"scene\.dinner"\}$/);
    expect(house.calls.filter(c => !c.startsWith('scene.turn_on'))).toEqual([]);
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
    // Home's row: the Lights and the Media pages place the same Scenes card (`card:scenes`), each in its own pane
    const row = house.root().locator('#pane-home #hscenes');
    await expect(row).toBeHidden();
    await house.setState('scene.reading', {state: 'unknown', attributes: {friendly_name: 'Reading'}});
    await register(house, {});
    await expect(row.getByRole('button', {name: /Reading/})).toBeVisible();
    await register(house, {hidden: true});
    await expect(row).toBeHidden();
  });
});

test.describe('a house with no player', () => {
  test.use({houseOpts: {house: 'bare'}});

  test('says so in the bar, and has no item, on a tablet and on a phone', async ({house}) => {
    await goToMedia(house);
    await expect(bar(house).getByRole('heading', {level: 1, name: 'Media'})).toBeVisible();
    await expect(bar(house).locator('.chip')).toHaveText('No TV or speakers found.');
    expect(await itemKeys(house)).toEqual([]);
  });
});
