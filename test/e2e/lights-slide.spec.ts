// A room's light tile is a device tile whose fill is the room's brightness, in the colour of its lights, and a slide across it dims the room through the
// sheet's own command (spec 30 ticket A9, ADR 0044): by pointer on the tablet and the phone, by the arrow keys on the tile's slider, a linked pair as one,
// a room view's tile as well. Driven as a person drives it; what is read back is the tile's drawing and the calls Home Assistant got.
import {test, expect, type House} from './fixtures';
import {FULL_CFG, LINK_CFG} from './houses';
import {openRoom} from './rooms-nav';
import {callData, callsMessage, editLights, OFFICE_TILE} from './lights';

const lightCalls = (house: House) => house.calls.filter(c => /^light\.turn_(on|off) /.test(c));
const officeTile = (house: House) => house.root().locator(`${OFFICE_TILE}:visible`);

/** a finger down in the middle of the tile, moved sideways by `fraction` of its width, and lifted */
const slide = async (house: House, fraction: number, tile = officeTile(house)) => {
  await tile.scrollIntoViewIfNeeded();
  const box = (await tile.boundingBox())!;
  const y = box.y + box.height * 0.6;
  const x = box.x + box.width * 0.5;
  await house.page.mouse.move(x, y);
  await house.page.mouse.down();
  await house.page.mouse.move(x + box.width * fraction, y, {steps: 12});
  await house.page.mouse.up();
};

test.describe('the full house', () => {
  test.use({houseOpts: {cfg: FULL_CFG}});

  test('the fill is the brightness, and the state says it in words', async ({house}) => {
    await house.tab('lights');
    const tile = officeTile(house);
    await expect(tile.locator('.state')).toHaveText('78%');
    await expect(tile.locator('.wash.fill')).toHaveAttribute('style', /--fill:\s*0\.78/);
    // it is a slider as well as a button, for the keyboard and for a screen reader
    await expect(tile.getByRole('slider', {name: 'Office'})).toHaveAttribute('aria-valuenow', '78');
    await expect(tile.getByRole('button', {name: 'Office, 78%'})).toHaveCount(1);
  });

  test('while the finger slides, the large percent is the brightness under it, then the room’s own again', async ({
    house,
  }) => {
    await house.tab('lights');
    const tile = officeTile(house);
    await tile.scrollIntoViewIfNeeded();
    const box = (await tile.boundingBox())!;
    const y = box.y + box.height * 0.6;
    const x = box.x + box.width * 0.3;
    await house.page.mouse.move(x, y);
    await house.page.mouse.down();
    // past the slop, then a tenth of the width: 78% becomes 88%, said as the finger moves and before anything is sent
    await house.page.mouse.move(x + 14, y);
    await house.page.mouse.move(x + 14 + box.width * 0.1, y, {steps: 6});
    await expect(tile.locator('.state .now:not(.was)')).toHaveText('88%');
    expect(lightCalls(house), 'nothing is sent while the finger is down').toEqual([]);
    await house.page.mouse.up();
    await expect.poll(() => lightCalls(house).length).toBeGreaterThan(0);
  });

  test('the badge and the wash are the colour the lights show', async ({house}) => {
    await house.tab('lights');
    const kitchen = house.root().locator('.lcell.on[data-lsheet="kitchen"]:visible');
    await expect(kitchen.locator('.badge')).toHaveCSS('background-color', 'rgb(255, 177, 110)');
  });

  test('a slide to the right brightens the room by the sheet’s command, and the tile opens no sheet', async ({
    house,
  }) => {
    await house.tab('lights');
    await slide(house, 0.12);
    await expect
      .poll(() => lightCalls(house).length, callsMessage(house, 'a slide sends one light call'))
      .toBeGreaterThan(0);
    const [call] = lightCalls(house);
    expect(call, callsMessage(house, 'the room is turned on at a brighter level')).toMatch(
      /^light\.turn_on .*office_1/,
    );
    const pct = Number(callData(call).brightness_pct);
    expect(pct).toBeGreaterThan(78);
    expect(pct).toBeLessThanOrEqual(100);
    // by hand: the room leaves Auto first, as the sheet's pill does
    expect(house.calls.indexOf(call), callsMessage(house, 'Auto is left before the light is set')).toBeGreaterThan(0);
    await expect(house.root().locator('#sh-light')).toBeHidden();
  });

  test('a slide all the way to the left turns the room off', async ({house}) => {
    await house.tab('lights');
    await slide(house, -1.2);
    await expect.poll(() => lightCalls(house).length, callsMessage(house, 'the room is turned off')).toBeGreaterThan(0);
    expect(lightCalls(house)[0]).toMatch(/^light\.turn_off .*office_1/);
  });

  test('the tile keeps the level it was slid to until the house answers', async ({house}) => {
    await house.tab('lights');
    await slide(house, -0.3);
    await expect.poll(() => lightCalls(house).length).toBeGreaterThan(0);
    const pct = Number(callData(lightCalls(house)[0]).brightness_pct);
    // the fill is the level the slide ended on, which the call rounds to a whole percent: within half of one, whichever way a subpixel of the tile's width rounds it
    await expect
      .poll(async () => {
        const style = (await officeTile(house).locator('.wash.fill').getAttribute('style')) ?? '';
        return Math.abs(Number(/--fill:\s*([\d.]+)/.exec(style)?.[1]) - pct / 100) <= 0.005;
      })
      .toBe(true);
  });

  test('the arrow keys on the tile’s slider step the brightness by five percent', async ({house}) => {
    await house.tab('lights');
    await officeTile(house).getByRole('slider', {name: 'Office'}).focus();
    await house.page.keyboard.press('ArrowRight');
    await expect.poll(() => lightCalls(house).length, callsMessage(house, 'a key sends the level')).toBeGreaterThan(0);
    expect(lightCalls(house)[0]).toMatch(/^light\.turn_on .*office_1/);
    expect(callData(lightCalls(house)[0]).brightness_pct).toBe(83);
  });

  test('a tap on the tile still opens the sheet and sets no level', async ({house}) => {
    await house.tab('lights');
    await officeTile(house).locator('.tap').click();
    await expect(house.root().locator('#sh-light')).toBeVisible();
    expect(lightCalls(house), 'a tap sets no level').toEqual([]);
  });

  test('the bulb in the tile’s corner switches the room and opens no sheet', async ({house}) => {
    await house.tab('lights');
    await officeTile(house).locator('button.lbulb[data-a="office"]').click();
    await expect
      .poll(() => lightCalls(house).length, callsMessage(house, 'the bulb switches the room'))
      .toBeGreaterThan(0);
    expect(lightCalls(house)[0]).toMatch(/^light\.turn_off .*office_1/);
    await expect(house.root().locator('#sh-light')).toBeHidden();
  });

  test('a key from off turns the room on, and the tile goes back to rest when the house does not follow', async ({
    house,
  }) => {
    await house.setState('light.office_1', {state: 'off'});
    await house.tab('lights');
    const tile = officeTile(house);
    await expect(tile.locator('.state')).toHaveText('Off');
    await tile.getByRole('slider', {name: 'Office'}).focus();
    await house.page.keyboard.press('ArrowRight');
    await expect.poll(() => lightCalls(house).length, callsMessage(house, 'a key sends the level')).toBeGreaterThan(0);
    expect(callData(lightCalls(house)[0]).brightness_pct).toBe(5);
    // the made-up house does not answer the call: the level is held for a moment, then the tile is the room's again, off and unlit
    await expect(tile.locator('.dt')).not.toHaveClass(/lit/, {timeout: 6000});
    await expect(tile.locator('.state')).toHaveText('Off');
  });

  test('an unreachable room says so and still opens its sheet, with no slider', async ({house}) => {
    await house.setState('light.office_1', {state: 'unavailable'});
    await house.tab('lights');
    const tile = officeTile(house);
    await expect(tile.locator('.state')).toHaveText('Unavailable');
    await expect(tile.getByRole('slider')).toHaveCount(0);
    await expect(tile.locator('button.lbulb')).toBeDisabled();
    await tile.locator('.tap').click();
    await expect(house.root().locator('#sh-light')).toBeVisible();
  });

  test('in edit mode, the tile is inert and a sideways drag dims nothing', async ({house}) => {
    test.skip(test.info().project.name.startsWith('phone'), 'the tablet’s tile; the phone shares it');
    await editLights(house);
    // the shell makes the content of each item inert while the page is edited: the slide, the bulb and the tap are out of reach
    await expect(
      house.root().locator('#pane-lights hp-light-item[data-key="light:office"]:visible hp-light-tile'),
    ).toHaveAttribute('inert', '');
    await slide(house, 0.2);
    await house.page.waitForTimeout(600);
    expect(lightCalls(house), callsMessage(house, 'arranging dims nothing')).toEqual([]);
  });
});

test.describe('a room view', () => {
  test.use({houseOpts: {cfg: FULL_CFG}});

  test('the same tile dims its room by a slide', async ({house}) => {
    test.skip(test.info().project.name.startsWith('phone'), 'room views are reached from the tablet’s room cards');
    await openRoom(house, 'office');
    const tile = house.root().locator('#pane-room hp-light-item[data-key="light:office"] hp-light-tile');
    await expect(tile.locator('.state')).toHaveText('78%');
    await slide(house, 0.12, tile);
    await expect
      .poll(() => lightCalls(house).length, callsMessage(house, 'the room view dims the room'))
      .toBeGreaterThan(0);
    expect(lightCalls(house)[0]).toMatch(/^light\.turn_on .*office_1/);
    expect(Number(callData(lightCalls(house)[0]).brightness_pct)).toBeGreaterThan(78);
  });
});

test.describe('linked rooms', () => {
  test.use({houseOpts: {cfg: LINK_CFG}});

  test('a slide on one tile of a pair dims both rooms in one call', async ({house}) => {
    test.skip(
      test.info().project.name.startsWith('phone'),
      'the pair is drawn the same on both; the tablet’s grid shows it whole',
    );
    await house.tab('lights');
    await slide(house, 0.12);
    await expect.poll(() => lightCalls(house).length, callsMessage(house, 'the pair is dimmed')).toBeGreaterThan(0);
    expect(lightCalls(house)[0], 'both rooms in the one call').toMatch(
      /office_1.*living_room_1|living_room_1.*office_1/,
    );
  });
});
