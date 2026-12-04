// Ask about, end to end (spec 36, #603, #604): a surface's button in the head of a sheet opens the Ask sheet on that sensor, which answers at once with the panel's own plan and no call to the
// AI Task; its chip names the sensor and removes it; a typed question while scoped sends one sensor. Without an `ask` block, no surface draws a button.
import {test, expect, type House} from './fixtures';
import {AFTERNOON, FULL_CFG} from './houses';
import {AI_TASK, ASK_CFG, QUESTION_ATTIC, askDialog, askField, askSheet, openAsk, sendQuestion, withAsk} from './ask';

const grid = (house: House) => house.root().locator('#pane-climate hp-dashboard-pane');
const climateSheets = (house: House) => house.root().locator('#pane-climate hp-climate-pane');
const climateAsk = (house: House) => climateSheets(house).locator('hp-sheet hp-ask-about button');

/** Opens a room's sheet from its Climate tile. */
const openRoomSheet = async (house: House, key: string) => {
  await house.tab('climate');
  await grid(house).locator(`hp-device-tile[data-key="${key}"] button.tap`).click();
  await expect(climateSheets(house).locator('hp-sheet')).toHaveAttribute('open', '');
};

test.describe('without an ask block', () => {
  test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON}});

  test("a room's sheet has no Ask about", async ({house}) => {
    await openRoomSheet(house, 'bedroom');
    await expect(climateSheets(house).locator('hp-climate-detail')).toBeVisible();
    await expect(climateAsk(house)).toHaveCount(0);
  });
});

test.describe('Ask about on Climate', () => {
  test.use({houseOpts: {cfg: ASK_CFG, aiTask: AI_TASK, time: AFTERNOON, longRecorder: true}});

  test("a room's sheet has the button, named for the room, at least 44 px each way", async ({house}) => {
    await withAsk(house);
    await openRoomSheet(house, 'bedroom');
    await expect(climateAsk(house)).toHaveAccessibleName('Ask about Bedroom');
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

  test('the excluded room has no button', async ({house}) => {
    await withAsk(house);
    await openRoomSheet(house, 'bedroom');
    await expect(climateSheets(house).locator('hp-climate-detail')).toBeVisible();
    await expect(climateAsk(house)).toHaveCount(0);
  });
});
