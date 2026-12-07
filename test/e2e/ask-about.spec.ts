// Ask about, end to end (spec 36, #603, #604, #606): a surface's button in the head of a sheet opens the Ask sheet on that sensor, which answers at once with the panel's own plan and no call to the
// AI Task; its chip names the sensor and removes it; a typed question while scoped sends one sensor. A tile held half a second, right-clicked or given the menu key opens it
// too, and its tap does not follow. Without an `ask` block, no surface draws a button and no tile's press is taken.
import {test, expect, phoneOnly, tabletOnly, type House} from './fixtures';
import type {Locator} from '@playwright/test';
import {openRoom} from './rooms-nav';
import {setTextSize} from './settings-controls';
import {AFTERNOON, FULL_CFG} from './houses';
import {
  AI_TASK,
  ASK_CFG,
  QUESTION_ATTIC,
  TOTAL_CFG,
  askDialog,
  askField,
  askSheet,
  openAsk,
  sendQuestion,
  withAsk,
} from './ask';

const grid = (house: House) => house.root().locator('#pane-climate hp-dashboard-pane');
const climateSheets = (house: House) => house.root().locator('#pane-climate hp-climate-pane');
const climateAsk = (house: House) => climateSheets(house).locator('hp-sheet hp-ask-about button');

/** The width a sheet's range tabs are told to keep (`--hp-range-width`): empty when they keep the head's whole row, as they do with no button beside them. */
const tabsWidth = (house: House) =>
  climateSheets(house)
    .locator('hp-sheet hp-range-tabs')
    .evaluate(e => getComputedStyle(e).getPropertyValue('--hp-range-width'));

/** Opens a room's sheet from its Climate tile. */
const openRoomSheet = async (house: House, key: string) => {
  await house.tab('climate');
  await grid(house)
    .locator(`hp-device-tile[data-key="${key}"] button.tap`)
    .click({position: {x: 16, y: 16}});
  await expect(climateSheets(house).locator('hp-sheet')).toHaveAttribute('open', '');
};

test.describe('without an ask block', () => {
  test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON}});

  test("a room's sheet has no Ask about, and its tabs keep the whole row", async ({house}) => {
    await openRoomSheet(house, 'bedroom');
    await expect(climateSheets(house).locator('hp-climate-detail')).toBeVisible();
    await expect(climateAsk(house)).toHaveCount(0);
    expect(await tabsWidth(house)).toBe('');
  });
});

test.describe('Ask about on Climate', () => {
  test.use({houseOpts: {cfg: ASK_CFG, aiTask: AI_TASK, time: AFTERNOON, longRecorder: true}});

  test("a room's sheet has the button, named for the room, at least 44 px each way, and the tabs leave it room", async ({
    house,
  }) => {
    await withAsk(house);
    await openRoomSheet(house, 'bedroom');
    await expect(climateAsk(house)).toHaveAccessibleName('Ask about Bedroom');
    expect((await tabsWidth(house)).replace(/\s/g, '')).toBe('calc(100%-60px)');
    const box = (await climateAsk(house).boundingBox())!;
    expect(box.width).toBeGreaterThanOrEqual(44);
    expect(box.height).toBeGreaterThanOrEqual(44);
  });

  test('opens the Ask sheet on the room, with its chip and a comparison already answered, and no call to the AI Task', async ({
    house,
  }) => {
    await withAsk(house);
    await openRoomSheet(house, 'bedroom');
    await climateAsk(house).click();
    const sheet = askSheet(house);
    await expect(askDialog(house, 'Ask about Bedroom')).toBeVisible();
    await expect(sheet.locator('#ask-scope')).toContainText('About: Bedroom');
    await expect(sheet.locator('#ask-scope-clear')).toHaveAccessibleName('Ask about the whole house');
    // the page's range is Day: the last 24 hours, against the 24 hours before
    await expect(sheet.locator('#ask-summary')).toHaveText(/^Bedroom · last 24 hours · /);
    await expect(sheet.locator('#ask-second')).toHaveText(/the 24 hours before/);
    await expect(sheet.locator('#ask-understood')).toHaveText('Bedroom · against the period before · last 24 hours');
    await expect(askField(house)).toHaveValue('');
    // three questions about the room, under its answer
    await expect(sheet.locator('.suggestion')).toHaveText([
      'Is this usual?',
      'Against the week before?',
      'How did it vary over the last 30 days?',
    ]);
    expect(await house.generated()).toHaveLength(0);
  });

  test('a scoped suggestion is answered about the room, with no model', async ({house}) => {
    await withAsk(house);
    await openRoomSheet(house, 'bedroom');
    await climateAsk(house).click();
    await askSheet(house).locator('.suggestion').nth(1).click();
    await expect(askSheet(house).locator('#ask-summary')).toHaveText(/^Bedroom · last 7 days · /);
    expect(await house.generated()).toHaveLength(0);
  });

  test('a typed question is planned with the one sensor: no other sensor, no entity id and no reading leave the panel', async ({
    house,
  }) => {
    await withAsk(house);
    await openRoomSheet(house, 'bedroom');
    await climateAsk(house).click();
    await expect(askSheet(house).locator('#ask-summary')).toBeVisible();
    await sendQuestion(house, QUESTION_ATTIC);
    await expect.poll(async () => (await house.generated()).length).toBe(1);
    const [call] = await house.generated();
    const instructions = String((call.data as {instructions: string}).instructions);
    expect(instructions).toContain('Bedroom');
    expect(instructions).not.toContain('Office');
    expect(instructions).not.toContain('Front door');
    expect(instructions).not.toMatch(/sensor\.|climate\.|binary_sensor\./);
    // the model's "unsupported" is about something else: the line says the sheet is about one sensor and offers the way back
    await expect(askSheet(house).locator('#ask-message')).toHaveText(
      'The sheet is about Bedroom only. Remove it to ask about something else.',
    );
    await expect(askSheet(house).locator('#ask-unscope')).toBeVisible();
  });

  test('removing the chip gives the whole house back: its title, its suggestions and an empty field', async ({
    house,
  }) => {
    await withAsk(house);
    await openRoomSheet(house, 'bedroom');
    await climateAsk(house).click();
    await askSheet(house).locator('#ask-scope-clear').click();
    await expect(askDialog(house)).toBeVisible();
    await expect(askSheet(house).locator('#ask-scope')).toHaveCount(0);
    await expect(askSheet(house).locator('#ask-summary')).toHaveCount(0);
    await expect(askSheet(house).locator('.suggestion')).toHaveCount(4);
    await expect(askField(house)).toBeFocused();
  });

  test('closing it and opening it from the header shows no scope', async ({house}) => {
    await withAsk(house);
    await openRoomSheet(house, 'bedroom');
    await climateAsk(house).click();
    await expect(askSheet(house).locator('#ask-scope')).toBeVisible();
    await house.page.keyboard.press('Escape');
    await expect(askDialog(house, 'Ask about Bedroom')).toBeHidden();
    await openAsk(house);
    await expect(askDialog(house)).toBeVisible();
    await expect(askSheet(house).locator('#ask-scope')).toHaveCount(0);
  });
});

test.describe('Ask about with the room excluded', () => {
  test.use({
    houseOpts: {
      cfg: {...ASK_CFG, ask: {...ASK_CFG.ask, exclude: ['sensor.bedroom_temperature']}},
      aiTask: AI_TASK,
      time: AFTERNOON,
    },
  });

  test('the excluded room has no button, and its tabs keep the whole row', async ({house}) => {
    await withAsk(house);
    await openRoomSheet(house, 'bedroom');
    await expect(climateSheets(house).locator('hp-climate-detail')).toBeVisible();
    await expect(climateAsk(house)).toHaveCount(0);
    expect(await tabsWidth(house)).toBe('');
  });
});

// #604: the history sheets of a door and of the meters
const sheetAsk = (house: House, sheet: string) => house.root().locator(`${sheet} hp-ask-about button`);

/** The front door's history sheet, from its tile on the Security page. */
const openFrontDoorHistory = async (house: House) => {
  await house.tab('cams');
  await house
    .root()
    .locator('#pane-cams #hdash-cams > [data-key="door:binary_sensor.front_door"]')
    .getByRole('button', {name: /^Front door/})
    .click();
  await expect(house.root().locator('hp-sensor-history hp-sheet h2')).toHaveText('Front door');
};

test.describe('Ask about on the other surfaces', () => {
  test.use({houseOpts: {cfg: TOTAL_CFG, aiTask: AI_TASK, time: AFTERNOON, longRecorder: true}});

  test("a door's history sheet opens Ask on its moments over the sheet's range, with no model", async ({house}) => {
    await withAsk(house);
    await openFrontDoorHistory(house);
    const button = sheetAsk(house, 'hp-sensor-history hp-sheet');
    await expect(button).toHaveAccessibleName('Ask about Front door');
    await button.click();
    await expect(askDialog(house, 'Ask about Front door')).toBeVisible();
    await expect(house.root().locator('hp-sensor-history')).toHaveCount(0);
    await expect(askSheet(house).locator('#ask-understood')).toHaveText('Front door · open · last 24 hours');
    await expect(askSheet(house).locator('.suggestion')).toHaveText([
      'When yesterday?',
      'When this week?',
      'Longer than 10 minutes this week?',
    ]);
    expect(await house.generated()).toHaveLength(0);
  });

  test("Energy's detail sheet opens Ask on the house's energy, compared with the period before", async ({house}) => {
    await withAsk(house);
    await house.tab('energy');
    await house.root().locator('hp-energy-item[data-key="energy:today"] hp-chart-card button.tap').click();
    const button = sheetAsk(house, 'hp-energy-pane hp-sheet:has(hp-energy-detail)');
    await expect(button).toBeVisible();
    await button.click();
    await expect(askDialog(house, 'Ask about House energy')).toBeVisible();
    await expect(askSheet(house).locator('#ask-summary')).toHaveText(/^House energy · /);
    await expect(askSheet(house).locator('#ask-understood')).toHaveText(/^House energy · against the period before · /);
    expect(await house.generated()).toHaveLength(0);
  });

  test("the water heater's sheet opens Ask on its energy", async ({house}) => {
    await withAsk(house);
    await house.tab('energy');
    await house.root().locator('hp-energy-item[data-key="energy:load:wh"] hp-device-tile button.tap').click();
    await expect(house.root().locator('hp-water-card')).toBeVisible();
    await sheetAsk(house, 'hp-energy-pane hp-sheet[data-key="water"]').click();
    await expect(askDialog(house, 'Ask about Water heater energy')).toBeVisible();
    await expect(askSheet(house).locator('#ask-understood')).toHaveText(
      'Water heater energy · against the period before · last 7 days',
    );
    expect(await house.generated()).toHaveLength(0);
  });

  test("the car's charging history opens Ask on the car's charging energy, the meter and not the power", async ({
    house,
  }) => {
    await withAsk(house);
    await house.tab('car');
    await house.root().locator('#pane-car hp-car-item[data-key="car:history"] button.tap').click();
    await sheetAsk(house, 'hp-car-pane hp-sheet.history').click();
    await expect(askDialog(house, 'Ask about Car charging energy')).toBeVisible();
    await expect(askSheet(house).locator('#ask-understood')).toHaveText(
      'Car charging energy · against the period before · last 30 days',
    );
    expect(await house.generated()).toHaveLength(0);
  });
});

test.describe('Ask about with a door excluded', () => {
  test.use({
    houseOpts: {
      cfg: {...TOTAL_CFG, ask: {...TOTAL_CFG.ask, exclude: ['binary_sensor.front_door']}},
      aiTask: AI_TASK,
      time: AFTERNOON,
    },
  });

  test("the door's history sheet has no button", async ({house}) => {
    await withAsk(house);
    await openFrontDoorHistory(house);
    await expect(sheetAsk(house, 'hp-sensor-history hp-sheet')).toHaveCount(0);
  });
});

test.describe('Ask about beside the range tabs, on a phone at the largest text', () => {
  test.use({houseOpts: {cfg: TOTAL_CFG, aiTask: AI_TASK, time: AFTERNOON}});

  test('the button shares the tabs’ row where they leave room (Climate’s four), takes the next row under five (Energy’s), and no tab’s word is cut', async ({
    house,
  }) => {
    phoneOnly();
    await withAsk(house);
    await setTextSize(house, 'larger');
    await house.page.keyboard.press('Escape');
    for (const open of [
      () => openRoomSheet(house, 'bedroom'),
      async () => {
        await house.tab('energy');
        await house.root().locator('hp-energy-item[data-key="energy:today"] hp-chart-card button.tap').click();
      },
    ]) {
      await open();
      const sheet = house
        .root()
        .locator('hp-sheet[open]')
        .filter({has: house.page.locator('hp-ask-about')});
      const button = sheet.locator('hp-ask-about button');
      await expect(button).toBeVisible();
      const tabs = sheet.locator('hp-range-tabs [role="tab"]');
      const [b, first] = [(await button.boundingBox())!, (await tabs.first().boundingBox())!];
      if ((await tabs.count()) <= 4)
        expect(Math.abs(b.y + b.height / 2 - (first.y + first.height / 2))).toBeLessThan(8);
      else expect(b.y).toBeGreaterThan(first.y + first.height);
      for (const tab of await tabs.all()) {
        const fits = await tab.evaluate(e => e.scrollWidth <= e.clientWidth + 1);
        expect(fits, await tab.innerText()).toBe(true);
      }
      await house.page.keyboard.press('Escape');
    }
  });
});

// #606: the long press, the right click and the menu key on a tile
const climateTile = (house: House, key: string) =>
  grid(house).locator(`hp-climate-tile:has(hp-device-tile[data-key="${key}"])`);
const doorTile = (house: House) =>
  house.root().locator('#pane-cams #hdash-cams > [data-key="door:binary_sensor.front_door"]');

/** The Ask sheet, whatever it is about, while it is open. */
const anyAsk = (house: House) => house.root().getByRole('dialog', {name: /^Ask/});

/** A mouse held on an element's centre for `ms` on the page's clock, then lifted. */
const holdMouse = async (house: House, target: Locator, ms: number) => {
  await target.scrollIntoViewIfNeeded();
  const box = (await target.boundingBox())!;
  // the tile's corner: a thermostat's stepper and humidity line sit across its middle (spec 48)
  await house.page.mouse.move(box.x + 16, box.y + 16);
  await house.page.mouse.down();
  await house.clock.runFor(ms);
  await house.page.mouse.up();
};

/** A finger held on an element for `ms`: the pointer events a touch sends, as `touchscreen.tap` cannot hold. */
const holdTouch = async (house: House, target: Locator, ms: number) => {
  const box = (await target.boundingBox())!;
  const at = {
    clientX: box.x + box.width / 2,
    clientY: box.y + box.height / 2,
    pointerId: 7,
    pointerType: 'touch',
    isPrimary: true,
    bubbles: true,
    composed: true,
  };
  await target.dispatchEvent('pointerdown', at);
  await house.clock.runFor(ms);
  await target.dispatchEvent('pointerup', at);
};

/**
 * Whether a right click and a click on a tile's button were prevented by the time they reached the tile's host: a listener added after the controller's, in the same phase (the click's is
 * capturing, as the tile's button stops its click), reads `defaultPrevented`.
 */
const preventedAtHost = (target: Locator) =>
  target.evaluate(host => {
    const seen: boolean[] = [];
    const tap = host.shadowRoot!.querySelector('hp-device-tile')!.shadowRoot!.querySelector('button')!;
    for (const type of ['contextmenu', 'click']) {
      const read = (e: Event) => seen.push(e.defaultPrevented);
      const capture = type === 'click';
      host.addEventListener(type, read, {capture});
      tap.dispatchEvent(
        new MouseEvent(type, {bubbles: true, composed: true, cancelable: true, button: type === 'contextmenu' ? 2 : 0}),
      );
      host.removeEventListener(type, read, {capture});
    }
    return seen;
  });

test.describe('the long press, with Ask', () => {
  test.use({houseOpts: {cfg: TOTAL_CFG, aiTask: AI_TASK, time: AFTERNOON}});

  test("a room's tile held 600 ms opens Ask on the room, and its tap (the room's sheet) does not follow", async ({
    house,
  }) => {
    await withAsk(house);
    await house.tab('climate');
    const tile = climateTile(house, 'bedroom');
    await expect(tile).toHaveAttribute('ask-press', '');
    await holdMouse(house, tile, 600);
    await expect(askDialog(house, 'Ask about Bedroom')).toBeVisible();
    await expect(askSheet(house).locator('#ask-scope')).toContainText('Bedroom');
    await expect(climateSheets(house).locator('hp-sheet[open]')).toHaveCount(0);
  });

  test('a finger held on the tile asks too, and held past 800 ms it does not arrange the page', async ({house}) => {
    await withAsk(house);
    await house.tab('climate');
    await holdTouch(house, climateTile(house, 'office'), 1_000);
    await expect(askDialog(house, 'Ask about Office')).toBeVisible();
    await expect(grid(house)).not.toHaveAttribute('editing');
    await expect(climateSheets(house).locator('hp-sheet[open]')).toHaveCount(0);
  });

  test("a 100 ms tap opens the room's sheet as before, and no Ask", async ({house}) => {
    await withAsk(house);
    await house.tab('climate');
    await holdMouse(house, climateTile(house, 'bedroom'), 100);
    await expect(climateSheets(house).locator('hp-sheet')).toHaveAttribute('open', '');
    await expect(anyAsk(house)).toHaveCount(0);
  });

  test("the menu key and Shift+F10 on a focused door's tile open Ask on the door, and not its history", async ({
    house,
  }) => {
    await withAsk(house);
    await house.tab('cams');
    const button = doorTile(house).getByRole('button', {name: /^Front door/});
    await button.focus();
    await house.page.keyboard.press('ContextMenu');
    await expect(askDialog(house, 'Ask about Front door')).toBeVisible();
    await expect(house.root().locator('hp-sensor-history')).toHaveCount(0);
    await house.page.keyboard.press('Escape');
    await expect(anyAsk(house)).toHaveCount(0);
    await button.focus();
    await house.page.keyboard.press('Shift+F10');
    await expect(askDialog(house, 'Ask about Front door')).toBeVisible();
  });

  test("a right click on a room view's thermostat asks about the room, over the room", async ({house}) => {
    tabletOnly();
    await withAsk(house);
    await openRoom(house, 'living_room');
    await house.root().locator('#pane-room hp-climate-tile').first().click({button: 'right'});
    await expect(askDialog(house, 'Ask about Living room')).toBeVisible();
    await expect(house.root().locator('#pane-room')).toBeVisible();
  });

  test("a sensor held in a room view's Security card asks about it, and its history does not open", async ({house}) => {
    tabletOnly();
    await withAsk(house);
    await openRoom(house, 'living_room');
    const card = house.root().locator('#pane-room hp-sensor-card');
    await holdMouse(house, card.getByRole('button', {name: /^Front door/}), 600);
    await expect(askDialog(house, 'Ask about Front door')).toBeVisible();
    await expect(house.root().locator('hp-sensor-history')).toHaveCount(0);
  });
});

test.describe('the long press, without Ask', () => {
  test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON}});

  test('a hold opens nothing, the tile is not marked, and no right click or click is prevented', async ({house}) => {
    await house.tab('climate');
    const tile = climateTile(house, 'bedroom');
    await expect(tile).toBeVisible();
    await expect(tile).not.toHaveAttribute('ask-press');
    expect(await preventedAtHost(tile)).toEqual([false, false]);
    await house.page.keyboard.press('Escape');
    await holdMouse(house, tile, 600);
    await expect(anyAsk(house)).toHaveCount(0);
    await house.page.keyboard.press('Escape');
    await house.tab('cams');
    await expect(doorTile(house)).toBeVisible();
    expect(await preventedAtHost(doorTile(house))).toEqual([false, false]);
  });
});
