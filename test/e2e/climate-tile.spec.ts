// The Climate tile that is the setpoint (spec 43, Controls 13, #782): a thermostat's or the heat pump's `<hp-climate-tile>` over the kit's device tile. Its large figure is the target and its small
// line the reading and the power, its fill is the setpoint between the thermostat's ends, a sideways slide sets it (one `climate.set_temperature` once the hand rests), a tile big enough has a − / + stepper,
// and the drawing glows while the thing runs. The rules are test/unit/features/climate/tile-model.test.ts and test/unit/ui/tile-slide.test.ts; this drives a person's hand on the made-up house:
// the phone's grid (the tiles a finger slides), a room view on a tablet (a tile big enough for controls) and Material (which keeps the tile it had). The full-screen sheet is driven at the end.
import AxeBuilder from '@axe-core/playwright';
import {test, expect, expectCall, phoneOnly, tabletOnly, type House} from './fixtures';
import {AFTERNOON, FULL_CFG} from './houses';
import {callData, callsMessage} from './lights';
import {openRoom} from './rooms-nav';

test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON, frozen: true}});

// the Climate page is a dashboard: its tiles are `<hp-climate-item>`s in the grid, and the sheets a tile opens are `<hp-climate-pane>`'s
const grid = (house: House) => house.root().locator('#pane-climate hp-dashboard-pane');
const sheets = (house: House) => house.root().locator('#pane-climate hp-climate-pane');
const roomView = (house: House) => house.root().locator('#pane-room hp-climate-item[data-key^="thermostat:"]');
// the tile of a room, the kit's device tile inside the Climate tile
const tileOf = (scope: ReturnType<typeof grid>, key: string) => scope.locator(`hp-device-tile[data-key="${key}"]`);
const setpoints = (house: House) =>
  house.calls.filter(c => c.startsWith('climate.set_temperature ')).map(c => callData(c));
// exactly one setpoint call, counted after the wait (1,100 ms) has had time to send a second one
const expectOneSetpoint = async (house: House, what: string) => {
  await house.page.waitForTimeout(1300);
  await expect.poll(() => setpoints(house).length, {message: callsMessage(house, what)}).toBe(1);
};

// a slide of the finger along the tile: past the slop first (which decides it), then `share` of the tile's width
async function slide(house: House, tile: ReturnType<typeof tileOf>, share: number) {
  await tile.scrollIntoViewIfNeeded();
  const box = (await tile.boundingBox())!;
  const x = box.x + box.width * 0.3;
  const y = box.y + box.height * 0.5;
  await house.page.mouse.move(x, y);
  await house.page.mouse.down();
  // past the slop in one move: the slide is decided where this lands, the same pixel in both engines. In steps of a third, WebKit (which takes
  // the whole pixels of a mouse position: 67.75 is 67, 72.4 is 72) decides it a step early, at 10 pixels, and the level starts 4 pixels further along
  await house.page.mouse.move(x + 14, y);
  await house.page.mouse.move(x + 14 + box.width * share, y, {steps: 8});
  await house.page.mouse.up();
}

test.describe('on a phone', () => {
  test.beforeEach(async ({house}) => {
    phoneOnly();
    await house.tab('climate');
  });

  test('a slide from 20 to 22 sets the setpoint: shown at once, one call once the hand rests', async ({house}) => {
    await house.setState('climate.bedroom', {attributes: {temperature: 20}});
    const tile = tileOf(grid(house), 'bedroom');
    // the reading is the large state; the setpoint is the slider's value
    await expect(tile.locator('.state')).toHaveText('20.8°');
    await expect(tile.getByRole('slider')).toHaveAttribute('aria-valuetext', '20°');
    // 5 to 30 by half a degree: 22 is 0.08 of the width further than 20
    await slide(house, tile, 0.08);
    await expect(tile.getByRole('slider')).toHaveAttribute('aria-valuetext', '22°');
    // the large figure is the setpoint being set, for a moment after the hand lets go, then the room's temperature again
    await expect(tile.locator('.state')).toHaveText('22°');
    expect(setpoints(house), 'nothing is sent while the hand moves').toEqual([]);
    await expect(tile.getByRole('slider')).toHaveAccessibleName('Bedroom setpoint');
    await expectCall(house, /^climate\.set_temperature \{"entity_id":"climate\.bedroom","temperature":22\}$/);
    await expect(tile.locator('.state')).toHaveText('20.8°');
    await expectOneSetpoint(house, 'a slide is one call');
  });

  test('a slide sets what its step allows: a thermostat that moves by a degree lands on whole degrees', async ({
    house,
  }) => {
    await house.setState('climate.bedroom', {attributes: {temperature: 20, target_temp_step: 1}});
    const tile = tileOf(grid(house), 'bedroom');
    await slide(house, tile, 0.0725);
    await expectCall(house, /^climate\.set_temperature \{"entity_id":"climate\.bedroom","temperature":22\}$/);
    await expectOneSetpoint(house, 'a slide is one call');
  });

  test('a slide down to the frost guard says Off and stays a slide: the hand comes back up and sends what it rests on', async ({
    house,
  }) => {
    await house.setState('climate.bedroom', {attributes: {temperature: 20}});
    const tile = tileOf(grid(house), 'bedroom');
    await tile.scrollIntoViewIfNeeded();
    const box = (await tile.boundingBox())!;
    const x = box.x + box.width * 0.7;
    const y = box.y + box.height * 0.5;
    await house.page.mouse.move(x, y);
    await house.page.mouse.down();
    await house.page.mouse.move(x - 14, y, {steps: 3});
    // far past the lowest end: Off, and still the hand's
    await house.page.mouse.move(box.x - box.width, y, {steps: 8});
    await expect(tile.getByRole('slider')).toHaveAttribute('aria-valuetext', 'Off');
    // and back to where 20 was
    await house.page.mouse.move(x, y, {steps: 8});
    await expect(tile.getByRole('slider')).not.toHaveAttribute('aria-valuetext', 'Off');
    await house.page.mouse.up();
    await house.page.waitForTimeout(1300);
    expect(setpoints(house).length, callsMessage(house, 'one call')).toBe(1);
    expect(setpoints(house)[0]).not.toMatchObject({temperature: 5});
  });

  test('the keys of the tile’s slider move one step and send one call', async ({house}) => {
    const tile = tileOf(grid(house), 'bedroom');
    const slider = tile.getByRole('slider');
    await slider.focus();
    await house.page.keyboard.press('ArrowRight');
    await house.page.keyboard.press('ArrowRight');
    await expect(tile.getByRole('slider')).toHaveAttribute('aria-valuetext', '22°');
    await expectCall(house, /^climate\.set_temperature \{"entity_id":"climate\.bedroom","temperature":22\}$/);
    await expectOneSetpoint(house, 'two keys are one call');
  });

  test('a thermostat that is off says Off, takes no slide and is not filled', async ({house}) => {
    await house.setState('climate.office', {attributes: {temperature: 5}});
    const tile = tileOf(grid(house), 'office');
    // the room's reading stays large; Off is the status line, and the tile's name says the setpoint is Off
    await expect(tile.locator('.state')).toHaveText('20.4°');
    await expect(tile.locator('.kind')).toHaveText('Off');
    await expect(tile.locator('button.tap')).toHaveAccessibleName('Office, 20.4°, setpoint Off, Off, Driest, 38%');
    await expect(tile).not.toHaveAttribute('washed', '');
    await expect(tile.locator('.wash.fill')).toHaveCount(0);
    await expect(tile.getByRole('slider')).toHaveCount(0);
    await slide(house, tile, 0.2);
    await house.page.waitForTimeout(1300);
    expect(setpoints(house)).toEqual([]);
  });

  test('the fill is the setpoint between the ends, deeper heat at its top, and the figure wears the tone’s ink', async ({
    house,
  }) => {
    const tile = tileOf(grid(house), 'office');
    const fill = tile.locator('.wash.fill');
    await expect(fill).toHaveCount(1);
    // 21 between 5 and 30 is 64 % of the width
    await expect
      .poll(async () => {
        const [f, t] = await Promise.all([fill.boundingBox(), tile.boundingBox()]);
        return Math.round((f!.width / t!.width) * 100);
      })
      .toBe(64);
    await expect(fill).toHaveCSS('background-image', /linear-gradient\(to top/);
    await expect(tile.locator('.state')).toHaveCSS('color', 'rgb(156, 61, 23)');
  });

  test('small tiles show neither a stepper nor a mode choice', async ({house}) => {
    await expect(grid(house).locator('hp-climate-tile[data-key="bedroom"] hp-stepper')).toBeHidden();
  });

  test('a tap still opens the tile’s sheet', async ({house}) => {
    await tileOf(grid(house), 'bedroom')
      .locator('button.tap')
      .click({position: {x: 16, y: 16}});
    await expect(sheets(house).locator('hp-sheet')).toHaveAttribute('open', '');
    await expect(sheets(house).locator('hp-climate-detail h3')).toHaveText('Bedroom');
  });
});

test.describe('the heat pump, on a phone', () => {
  test.use({
    houseOpts: {
      cfg: {...FULL_CFG, entities: {...FULL_CFG.entities, heat_pump: 'climate.heat_pump'}},
      time: AFTERNOON,
      frozen: true,
    },
  });
  test.beforeEach(async ({house}) => {
    phoneOnly();
    await house.tab('climate');
  });

  // the heat pump's tile is the target too: its modes are a toned choice, drawn on a tile big enough (a phone's grid gives none that size, so the choice is there and hidden)
  test('the heat pump’s tile is its target and a toned choice of its modes, for a tile big enough to show them', async ({
    house,
  }) => {
    await house.setState('climate.heat_pump', {
      state: 'heat',
      attributes: {
        hvac_action: 'heating',
        current_temperature: 19.5,
        temperature: 22,
        min_temp: 16,
        max_temp: 30,
        hvac_modes: ['off', 'heat', 'cool'],
      },
    });
    const host = grid(house).locator('hp-climate-tile[data-key="hp"]');
    await expect(tileOf(grid(house), 'hp').locator('.state')).toHaveText('19.5°');
    await expect(tileOf(grid(house), 'hp').locator('.kind')).not.toContainText('now');
    await expect(tileOf(grid(house), 'hp').getByRole('slider')).toHaveAttribute('aria-valuetext', '22°');
    const modes = host.locator('hp-seg');
    await expect(modes).toHaveCount(1);
    await expect(modes).toBeHidden();
    await expect
      .poll(() => modes.evaluate((seg: HTMLElement & {tone?: string}) => seg.tone))
      .toBe('var(--tile-glow-heat)');
    await house.setState('climate.heat_pump', {state: 'cool', attributes: {hvac_action: 'cooling'}});
    await expect(tileOf(grid(house), 'hp')).toHaveAttribute('tone', 'cool');
    await expect
      .poll(() => modes.evaluate((seg: HTMLElement & {tone?: string}) => seg.tone))
      .toBe('var(--tile-glow-cool)');
    // its fill is on the Climate scale, 5 to 30, like a room's (its own ends are 16 to 30): a degree is a 25th of the tile, and a slide sets its target on its own step
    await slide(house, tileOf(grid(house), 'hp'), 0.04);
    await expectCall(house, /^climate\.set_temperature \{"entity_id":"climate\.heat_pump","temperature":23\}$/);
  });
});

test.describe('on a tablet, in a room view', () => {
  test.beforeEach(async ({house}) => {
    tabletOnly();
    await openRoom(house, 'living_room');
  });

  test('a tile big enough has a stepper by the unit’s step: five taps are one call at the last value', async ({
    house,
  }) => {
    const tile = tileOf(roomView(house), 'living_room');
    const stepper = tile.locator('hp-stepper[aria-label="Setpoint"]');
    await expect(stepper).toBeVisible();
    await expect(stepper.locator('.sv b')).toHaveText('21°');
    for (let tap = 0; tap < 5; tap++) await stepper.getByRole('button', {name: 'Raise setpoint'}).click();
    await expect(stepper.locator('.sv b')).toHaveText('23.5°');
    await expect(tile.locator('.state')).toHaveText('20.0°');
    await expect(tile.getByRole('slider')).toHaveAttribute('aria-valuetext', '23.5°');
    await expectCall(house, /^climate\.set_temperature \{"entity_id":"climate\.living_room","temperature":23\.5\}$/);
    await expectOneSetpoint(house, 'five taps are one call');
  });

  test('a thermostat that moves by a degree steps by a degree', async ({house}) => {
    await house.setState('climate.living_room', {attributes: {target_temp_step: 1}});
    const stepper = tileOf(roomView(house), 'living_room').locator('hp-stepper[aria-label="Setpoint"]');
    await stepper.getByRole('button', {name: 'Lower setpoint'}).click();
    await expectCall(house, /^climate\.set_temperature \{"entity_id":"climate\.living_room","temperature":20\}$/);
  });

  test('the drawing glows while the thing heats, rests at its normal brightness while it holds, and dims while it is off', async ({
    house,
  }) => {
    const tile = tileOf(roomView(house), 'living_room');
    const dt = tile.locator('.dt');
    const drawing = tile.locator('svg.obj');
    // the test house's living room is heating
    await expect(dt).toHaveClass(/\blit\b/);
    await expect(dt).toHaveClass(/\bog\b/);
    await expect(drawing).toHaveCSS('filter', /drop-shadow/);
    await house.setState('climate.living_room', {attributes: {hvac_action: 'idle'}});
    await house.setState('sensor.living_room_power', {state: '0'});
    await expect(dt).not.toHaveClass(/\blit\b/);
    await expect(dt).toHaveClass(/\bwashed\b/);
    await expect(drawing).toHaveCSS('filter', 'none');
    await house.setState('climate.living_room', {attributes: {temperature: 5}});
    await expect(dt).not.toHaveClass(/\bwashed\b/);
    await expect(drawing).toHaveCSS('filter', 'brightness(0.7) saturate(0.85)');
  });

  test('cooling glows blue: the tile takes the cool tone and the glow is the cool one', async ({house}) => {
    await house.setState('climate.living_room', {
      state: 'cool',
      attributes: {hvac_action: 'cooling', hvac_modes: ['off', 'heat', 'cool']},
    });
    await house.setState('sensor.living_room_power', {state: '0'});
    const tile = tileOf(roomView(house), 'living_room');
    await expect(tile).toHaveAttribute('tone', 'cool');
    await expect(tile.locator('.dt')).toHaveClass(/\blit\b/);
    await expect(tile.locator('.state')).toHaveCSS('color', 'rgb(26, 90, 168)');
  });

  test('the tile has no serious or critical accessibility finding', async ({house}) => {
    const {violations} = await new AxeBuilder({page: house.page}).include('home-panel').analyze();
    expect(violations.filter(v => v.impact === 'serious' || v.impact === 'critical').map(v => v.id)).toEqual([]);
  });
});

// Material keeps the tile it had: the reading large, the status as the small line, no slide, no controls, no track
test.describe('under Material', () => {
  test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON, frozen: true, design: 'material'}});

  test('the tile is the reading and its status, with nothing to slide and nothing added', async ({house}) => {
    tabletOnly();
    await openRoom(house, 'living_room');
    const tile = tileOf(roomView(house), 'living_room');
    await expect(tile.locator('.state')).toHaveText('20.0°');
    await expect(tile.locator('.kind')).toHaveText('Heating · 1.2 kW');
    await expect(tile.getByRole('slider')).toHaveCount(0);
    await expect(roomView(house).locator('hp-stepper, hp-seg')).toHaveCount(0);
    await expect(tile.locator('.track')).toHaveCount(0);
    await expect(tile.locator('svg.obj')).toHaveCSS('filter', 'none');
  });
});

// The target's stepper, on a tablet: the Climate page's sheet under Material keeps it beside the gauge (under Liquid Glass the sheet has the dial, below; the Climate page has no inline detail left, so the glass kit's slider
// beside the stepper is drawn nowhere a tablet reaches)
test.describe('the detail’s target stepper, on a tablet, under Material', () => {
  test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON, frozen: true, design: 'material'}});

  test('a thermostat that moves by a degree: the stepper moves by a degree', async ({house}) => {
    tabletOnly();
    await house.setState('climate.living_room', {attributes: {target_temp_step: 1}});
    await house.tab('climate');
    await tileOf(grid(house), 'living_room')
      .locator('button.tap')
      .click({position: {x: 16, y: 16}});
    const controls = sheets(house).locator('hp-sheet hp-climate-detail hp-climate-controls');
    const stepper = controls.locator('hp-stepper[aria-label="Setpoint"]');
    await expect(stepper.locator('.sv b')).toHaveText('21.0°');
    await stepper.getByRole('button', {name: 'Raise setpoint'}).click();
    await expect(stepper.locator('.sv b')).toHaveText('22.0°');
    await expectCall(house, /^climate\.set_temperature \{"entity_id":"climate\.living_room","temperature":22\}$/);
    await expectOneSetpoint(house, 'one tap is one call');
  });
});

test.describe('the dial, on a phone', () => {
  test('a thermostat that moves by a degree: the dial’s arrows move by a degree', async ({house}) => {
    phoneOnly();
    await house.tab('climate');
    await house.setState('climate.bedroom', {attributes: {temperature: 20, target_temp_step: 1}});
    await tileOf(grid(house), 'bedroom')
      .locator('button.tap')
      .click({position: {x: 16, y: 16}});
    const dial = sheets(house).locator('hp-sheet hp-dial [role="slider"]');
    await dial.focus();
    await house.page.keyboard.press('ArrowUp');
    await expect(dial).toHaveAttribute('aria-valuenow', '21');
    await expectCall(house, /^climate\.set_temperature \{"entity_id":"climate\.bedroom","temperature":21\}$/);
    await expectOneSetpoint(house, 'one key is one call');
  });
});

// The thermostat's sheet is full screen with its control first and the history below (owner, 2026-12-01): the dial sets, scrolling reveals the chart, a drag from the top closes it
test.describe('the full-screen sheet, on a phone', () => {
  test('open, set with the dial, scroll to the history, and close by dragging down', async ({house}) => {
    phoneOnly();
    await house.tab('climate');
    await tileOf(grid(house), 'bedroom')
      .locator('button.tap')
      .click({position: {x: 16, y: 16}});
    const sheet = sheets(house).locator('hp-sheet');
    await expect(sheet).toHaveAttribute('open', '');
    await sheet.locator('.panel').evaluate(p => Promise.all(p.getAnimations().map(a => a.finished)));
    // the tablet's opt-in (`full-screen`, which the pane sets on the phone too) leaves the phone's own panel as it was
    await expect(sheet).toHaveAttribute('full-screen', '');
    await expect(sheet.locator('.panel')).toHaveCSS('padding-left', '16px');
    // the first screen is the big control: the dial, with the modes under it
    const dial = sheet.locator('hp-dial [role="slider"]');
    await expect(dial).toBeInViewport();
    await dial.focus();
    await house.page.keyboard.press('ArrowUp');
    await house.page.keyboard.press('ArrowUp');
    await expectCall(house, /^climate\.set_temperature \{"entity_id":"climate\.bedroom","temperature":22\}$/);
    // the history is below: it is not on the first screen, and scrolling brings it
    const chart = sheet.locator('hp-climate-detail hp-chart .apexcharts-canvas');
    await expect(chart).toHaveCount(1);
    await expect(chart, 'not all of it is on the first screen').not.toBeInViewport({ratio: 0.9});
    await chart.scrollIntoViewIfNeeded();
    await expect(chart).toBeInViewport({ratio: 0.9});
    await sheet.locator('.panel').evaluate(p => p.scrollTo({top: 0}));
    // a drag down from the grabber closes it
    const panel = (await sheet.locator('.panel').boundingBox())!;
    const g = (await sheet.locator('.grab').boundingBox())!;
    const x = g.x + g.width / 2;
    const y = g.y + g.height / 2;
    await house.page.mouse.move(x, y);
    await house.page.mouse.down();
    for (let i = 1; i <= 10; i++) {
      await house.page.mouse.move(x, y + (panel.height * 0.5 * i) / 10);
      await house.page.waitForTimeout(30);
    }
    await house.page.waitForTimeout(150);
    await house.page.mouse.up();
    await expect(sheet).toHaveCount(0);
  });
});

// The same sheet on a tablet (#828), opt-in: a thermostat's or the heat pump's, under Liquid Glass, fills the screen as the phone's does. Its dial is on top (on the unit's step), the history below, the grabber drags it
// down. Other sheets keep the centred panel they had, and Material keeps its sheet, its gauge and its stepper.
test.describe('the full-screen sheet, on a tablet', () => {
  const sheetOf = (house: House) => house.root().locator('#pane-climate hp-climate-pane hp-sheet');
  const openFromRoom = async (house: House, key = 'living_room') => {
    await openRoom(house, key);
    await tileOf(roomView(house), key).locator('button.tap').click();
    const sheet = sheetOf(house);
    await expect(sheet).toHaveAttribute('open', '');
    await sheet.locator('.panel').evaluate(p => Promise.all(p.getAnimations().map(a => a.finished)));
    return sheet;
  };
  // a drag down from the grabber, to `share` of the panel's height
  const dragDown = async (house: House, sheet: ReturnType<typeof sheetOf>, share: number) => {
    const panel = (await sheet.locator('.panel').boundingBox())!;
    const g = (await sheet.locator('.grab').boundingBox())!;
    const x = g.x + g.width / 2;
    const y = g.y + g.height / 2;
    await house.page.mouse.move(x, y);
    await house.page.mouse.down();
    for (let i = 1; i <= 10; i++) {
      await house.page.mouse.move(x, y + (panel.height * share * i) / 10);
      await house.page.waitForTimeout(30);
    }
    await house.page.waitForTimeout(150);
    await house.page.mouse.up();
  };

  test.beforeEach(() => tabletOnly());

  test('it opens over the whole screen, a grabber on top, as the phone’s does', async ({house}) => {
    const sheet = await openFromRoom(house);
    const viewport = house.page.viewportSize()!;
    const panel = (await sheet.locator('.panel').boundingBox())!;
    expect(Math.round(panel.width)).toBe(viewport.width);
    expect(Math.round(panel.x)).toBe(0);
    expect(Math.round(panel.y + panel.height)).toBe(viewport.height);
    expect(panel.y, 'a gap of the scrim above it').toBeLessThanOrEqual(48);
    await expect(sheet.locator('.grab')).toBeVisible();
    await expect(sheet.locator('hp-climate-detail h3')).toHaveText('Living room');
  });

  test('open, set with the dial, see the history beside it, and close by dragging down: one call', async ({house}) => {
    const sheet = await openFromRoom(house);
    // the first screen is the big control: the dial, and not the stepper, the slider or the gauge
    const dial = sheet.locator('hp-dial [role="slider"]');
    await expect(dial).toBeInViewport();
    await expect(sheet.locator('hp-climate-controls hp-stepper, hp-climate-controls hp-slider, hp-gauge')).toHaveCount(
      0,
    );
    await dial.focus();
    await house.page.keyboard.press('ArrowUp');
    await house.page.keyboard.press('ArrowUp');
    await expect(dial).toHaveAttribute('aria-valuenow', '22');
    await expectCall(house, /^climate\.set_temperature \{"entity_id":"climate\.living_room","temperature":22\}$/);
    // the history is on the right of the dial, in the first screen (the two columns of Controls 14), and scrolling it leaves the dial in view
    const chart = sheet.locator('hp-climate-detail hp-chart .apexcharts-canvas');
    await expect(chart).toHaveCount(1);
    await expect(chart).toBeInViewport({ratio: 0.9});
    await chart.scrollIntoViewIfNeeded();
    await expect(dial).toBeInViewport();
    await sheet.locator('.panel').evaluate(p => p.scrollTo({top: 0}));
    await dragDown(house, sheet, 0.5);
    await expect(sheet, 'a sheet over a room view leaves the page').toHaveCount(0);
    await expectOneSetpoint(house, 'the set, the scroll and the drag are one call');
  });

  test('the dial moves by the unit’s own step', async ({house}) => {
    await house.setState('climate.living_room', {attributes: {target_temp_step: 1}});
    const sheet = await openFromRoom(house);
    const dial = sheet.locator('hp-dial [role="slider"]');
    await dial.focus();
    await house.page.keyboard.press('ArrowUp');
    await expect(dial).toHaveAttribute('aria-valuenow', '22');
    await expectCall(house, /^climate\.set_temperature \{"entity_id":"climate\.living_room","temperature":22\}$/);
    await expectOneSetpoint(house, 'one key is one call');
  });

  test('a short drag springs back, and sends nothing', async ({house}) => {
    const sheet = await openFromRoom(house);
    await dragDown(house, sheet, 0.15);
    await expect(sheet).toHaveAttribute('open', '');
    await expect.poll(async () => (await sheet.locator('.panel').boundingBox())!.y).toBeLessThanOrEqual(48);
    expect(setpoints(house)).toEqual([]);
  });

  test('Escape and the Close button close it', async ({house}) => {
    const sheet = await openFromRoom(house);
    await house.page.keyboard.press('Escape');
    await expect(sheet, 'a sheet over a room view leaves the page').toHaveCount(0);
    await tileOf(roomView(house), 'living_room').locator('button.tap').click();
    await expect(sheet).toHaveAttribute('open', '');
    await sheet.locator('.close').click();
    await expect(sheet, 'a sheet over a room view leaves the page').toHaveCount(0);
  });

  test('it has no serious or critical accessibility finding', async ({house}) => {
    await openFromRoom(house);
    const {violations} = await new AxeBuilder({page: house.page}).include('home-panel').analyze();
    expect(violations.filter(v => v.impact === 'serious' || v.impact === 'critical').map(v => v.id)).toEqual([]);
  });

  // the Climate page is a dashboard (Dashboards 4): its thermostat tiles open the same sheet, which is the only detail a tablet has
  test('the Climate page’s thermostat tile opens it too: the whole screen, the dial first, the history below, a drag closes it', async ({
    house,
  }) => {
    await house.tab('climate');
    await tileOf(grid(house), 'bedroom')
      .locator('button.tap')
      .click({position: {x: 16, y: 16}});
    const sheet = sheetOf(house);
    await expect(sheet).toHaveAttribute('open', '');
    await expect(sheet).toHaveAttribute('full-screen', '');
    await sheet.locator('.panel').evaluate(p => Promise.all(p.getAnimations().map(a => a.finished)));
    const viewport = house.page.viewportSize()!;
    const panel = (await sheet.locator('.panel').boundingBox())!;
    expect(Math.round(panel.width)).toBe(viewport.width);
    await expect(sheet.locator('hp-climate-detail h3')).toHaveText('Bedroom');
    const dial = sheet.locator('hp-dial [role="slider"]');
    await expect(dial).toBeInViewport();
    await expect(sheet.locator('hp-climate-controls hp-stepper, hp-climate-controls hp-slider, hp-gauge')).toHaveCount(
      0,
    );
    await dial.focus();
    await house.page.keyboard.press('ArrowUp');
    await expect(dial).toHaveAttribute('aria-valuenow', '21.5');
    await expectCall(house, /^climate\.set_temperature \{"entity_id":"climate\.bedroom","temperature":21\.5\}$/);
    const chart = sheet.locator('hp-climate-detail hp-chart .apexcharts-canvas');
    await chart.scrollIntoViewIfNeeded();
    await expect(chart).toBeInViewport({ratio: 0.9});
    await sheet.locator('.panel').evaluate(p => p.scrollTo({top: 0}));
    await dragDown(house, sheet, 0.5);
    await expect(sheet).toHaveCount(0);
    await expect(grid(house).locator('hp-header-bar'), 'the page stays').toBeVisible();
    await expectOneSetpoint(house, 'the set and the drag are one call');
  });

  test('another sheet keeps its tablet panel: no grabber, and not the width of the screen', async ({house}) => {
    await house.root().locator('#gear').click();
    await house.root().locator('[data-edit]').click();
    await house.root().locator('.editadd').click();
    const other = house.root().locator('hp-library-sheet hp-sheet');
    await expect(other).toHaveAttribute('open', '');
    await expect(other).not.toHaveAttribute('full-screen', '');
    await expect(other.locator('.grab')).toBeHidden();
    const panel = (await other.locator('.panel').boundingBox())!;
    expect(panel.width).toBeLessThan(house.page.viewportSize()!.width - 8);
  });
});

test.describe('the heat pump’s sheet, on a tablet', () => {
  test.use({
    houseOpts: {
      cfg: {...FULL_CFG, entities: {...FULL_CFG.entities, heat_pump: 'climate.heat_pump'}},
      time: AFTERNOON,
      frozen: true,
    },
  });

  test('the Climate page’s heat pump tile opens the full-screen sheet with the dial, the modes under it', async ({
    house,
  }) => {
    tabletOnly();
    await house.setState('climate.heat_pump', {
      state: 'heat',
      attributes: {
        hvac_action: 'heating',
        current_temperature: 19.5,
        temperature: 22,
        min_temp: 16,
        max_temp: 30,
        hvac_modes: ['off', 'heat', 'cool'],
      },
    });
    await house.tab('climate');
    await grid(house).locator('hp-climate-item[data-key="climate:hp"] hp-device-tile button.tap').click();
    const sheet = sheets(house).locator('hp-sheet');
    await expect(sheet).toHaveAttribute('open', '');
    await expect(sheet).toHaveAttribute('full-screen', '');
    await expect(sheet.locator('hp-dial [role="slider"]')).toBeVisible();
    await expect(sheet.locator('hp-gauge, hp-climate-controls hp-stepper')).toHaveCount(0);
    await expect(sheet.locator('hp-climate-controls hp-seg').first().getByRole('radiogroup')).toHaveAccessibleName(
      'Heat pump mode',
    );
    await expect(sheet.locator('.grab')).toBeVisible();
  });
});

test.describe('the sheet under Material, on a tablet', () => {
  test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON, frozen: true, design: 'material'}});

  test('keeps its panel, its gauge and its stepper: no dial, no grabber', async ({house}) => {
    tabletOnly();
    await openRoom(house, 'living_room');
    await tileOf(roomView(house), 'living_room').locator('button.tap').click();
    const sheet = house.root().locator('#pane-climate hp-climate-pane hp-sheet');
    await expect(sheet).toHaveAttribute('open', '');
    await expect(sheet.locator('hp-dial')).toHaveCount(0);
    await expect(sheet.locator('hp-gauge')).toHaveCount(1);
    await expect(sheet.locator('hp-climate-controls hp-stepper[aria-label="Setpoint"]')).toBeVisible();
    await expect(sheet.locator('.grab')).toBeHidden();
    const panel = (await sheet.locator('.panel').boundingBox())!;
    expect(panel.width).toBeLessThanOrEqual(640);
  });
});
