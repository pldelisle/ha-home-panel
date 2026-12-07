// The colour row of the light sheet (spec 31, B15): eight swatches (a radio group) and a wheel with its hue and saturation sliders for a light that shows
// colour, and, while Adaptive Lighting adapts the colour, a line that says why with the switch that stops it. The test house's office light takes a colour
// temperature and hs, and Adaptive Lighting's colour switch for the office is on, so the row is hidden until the test turns that switch off.
import {test, expect, expectCall, type House} from './fixtures';
import {FULL_CFG} from './houses';
import {hsAt} from '../../src/features/lights/colour.ts';
import {callData, callsMessage, openOfficeSheet} from './lights';

test.use({houseOpts: {cfg: FULL_CFG, time: '2026-11-07T12:00:00-05:00'}});

const COLOUR_SWITCH = 'switch.adaptive_lighting_office_adapt_color';
const row = (house: House) => house.root().locator('#lsheet hp-colour-row');
const swatch = (house: House, key: string) => row(house).locator(`[data-swatch="${key}"]`);

/** Adaptive Lighting stops adapting the office's colour, and the office light shows blue */
const free = async (house: House) => {
  await house.setState(COLOUR_SWITCH, {state: 'off'});
  await house.setState('light.office_1', {
    attributes: {color_mode: 'hs', hs_color: [240, 100], rgb_color: [0, 0, 255]},
  });
};

/** the hs_color of the last `light.turn_on` the panel sent to the office light that carried one */
const lastColour = (house: House) =>
  house.calls
    .filter(c => /^light\.turn_on .*office_1/.test(c) && /hs_color/.test(c))
    .map(c => callData(c).hs_color)
    .at(-1);

test('a swatch sends its colour to the office light and takes the room off Auto', async ({house}) => {
  await free(house);
  await openOfficeSheet(house);
  await expect(row(house).locator('[role="radio"]')).toHaveCount(8);
  await expect(swatch(house, 'warmWhite'), 'the warm white is the first of the eight').toHaveAttribute(
    'aria-label',
    'Warm white',
  );
  await expect(row(house).locator('[role="radio"]').first()).toHaveAttribute('data-swatch', 'warmWhite');
  await expect(swatch(house, 'blue'), 'the colour the light shows is the chosen one').toHaveAttribute(
    'aria-checked',
    'true',
  );
  await swatch(house, 'green').click();
  await expectCall(house, /^light\.turn_on \{"entity_id":\["light\.office_1"\],"hs_color":\[120,100\]\}$/);
  await expectCall(house, /^adaptive_lighting\.set_manual_control .*"manual_control":true/);
  await swatch(house, 'warmWhite').click();
  // the office light takes a colour temperature, so the warm white goes to it as its kelvin, not as a hue and saturation
  await expectCall(house, /^light\.turn_on \{"entity_id":\["light\.office_1"\],"color_temp_kelvin":2700\}$/);
  expect(lastColour(house), 'no hs_color for the warm white').toEqual([120, 100]);
});

test('the warm white is the chosen swatch while the light is in colour temperature mode at about 2700 K', async ({
  house,
}) => {
  await free(house);
  await house.setState('light.office_1', {
    attributes: {color_mode: 'color_temp', color_temp_kelvin: 2700, hs_color: [29, 66], rgb_color: [255, 167, 87]},
  });
  await openOfficeSheet(house);
  await expect(swatch(house, 'warmWhite')).toHaveAttribute('aria-checked', 'true');
  await expect(swatch(house, 'blue')).toHaveAttribute('aria-checked', 'false');
});

test('the swatches are one radio group with one tab stop, and an arrow key moves the choice', async ({house}) => {
  await free(house);
  await openOfficeSheet(house);
  const group = row(house).getByRole('radiogroup', {name: 'Pick a colour'});
  await expect(group).toBeVisible();
  await expect(group.locator('[role="radio"][tabindex="0"]'), 'the chosen swatch holds the tab stop').toHaveAttribute(
    'data-swatch',
    'blue',
  );
  await expect(group.locator('[role="radio"][tabindex="-1"]')).toHaveCount(7);
  await swatch(house, 'blue').focus();
  await house.page.keyboard.press('ArrowRight');
  await expect
    .poll(() => lastColour(house), callsMessage(house, 'ArrowRight picks the next swatch'))
    .toEqual([280, 100]);
  await expect(swatch(house, 'purple'), 'the focus went with the choice').toBeFocused();
  await house.page.keyboard.press('Home');
  await expectCall(house, /^light\.turn_on .*"color_temp_kelvin":2700\}$/);
  await expect(swatch(house, 'warmWhite'), 'Home goes to the warm white').toBeFocused();
  await house.page.keyboard.press('ArrowLeft');
  await expect.poll(() => lastColour(house), 'the group wraps').toEqual([330, 100]);
});

test('the hue and saturation sliders are the wheel’s keyboard: labelled, and an arrow key sends the colour', async ({
  house,
}) => {
  await free(house);
  await openOfficeSheet(house);
  const hue = row(house).getByRole('slider', {name: 'Hue'});
  const saturation = row(house).getByRole('slider', {name: 'Saturation'});
  await expect(hue).toHaveAttribute('aria-valuenow', '240');
  await expect(hue).toHaveAttribute('aria-valuetext', '240°');
  await expect(saturation).toHaveAttribute('aria-valuenow', '100');
  await hue.focus();
  await house.page.keyboard.press('ArrowRight');
  await expect.poll(() => lastColour(house), callsMessage(house, 'a hue key keeps the saturation')).toEqual([255, 100]);
  await saturation.focus();
  await house.page.keyboard.press('ArrowLeft');
  await expect.poll(() => lastColour(house), callsMessage(house, 'a saturation key keeps the hue')).toEqual([240, 90]);
});

test('the hue and saturation sliders are the kit’s <hp-slider>, each over a rail that is its whole scale', async ({
  house,
}) => {
  await free(house);
  await openOfficeSheet(house);
  await expect(row(house).locator('input[type="range"]'), 'no native range is left in the row').toHaveCount(0);
  const sliders = row(house).locator('hp-slider');
  await expect(sliders).toHaveCount(2);
  const rail = (n: number) => sliders.nth(n).locator('.sl-track');
  await expect(rail(0), 'the hue rail runs through every hue').toHaveCSS(
    'background-image',
    /linear-gradient.*rgb\(255, 0, 0\)/,
  );
  await expect(rail(1), 'the saturation rail runs from white to the hue shown (blue)').toHaveCSS(
    'background-image',
    /linear-gradient\(90deg, rgb\(255, 255, 255\), rgb\(0, 0, 255\)\)/,
  );
});

test('a hue key in a room that shows a white starts from full saturation, not from white again', async ({house}) => {
  await free(house);
  await house.setState('light.office_1', {
    attributes: {color_mode: 'color_temp', color_temp_kelvin: 4000, hs_color: [30, 20], rgb_color: [255, 200, 150]},
  });
  await openOfficeSheet(house);
  const hue = row(house).getByRole('slider', {name: 'Hue'});
  await expect(hue).toHaveAttribute('aria-valuenow', '0');
  await hue.focus();
  await house.page.keyboard.press('ArrowRight');
  await expect
    .poll(() => lastColour(house), callsMessage(house, 'the hue key sends a colour, not a white'))
    .toEqual([15, 100]);
});

test('the wheel sends the hue and saturation under the pointer when it lifts', async ({house}) => {
  await free(house);
  await openOfficeSheet(house);
  const wheel = (await row(house).locator('[data-l="wheel"]').boundingBox())!;
  // half way out to the right: a hue of 90 degrees at half the saturation. The pointer is put on whole pixels: WebKit takes the whole
  // pixels of a mouse position Playwright sends (it truncates 335.89 to 335), Chromium keeps the fraction, and the wheel's centre is
  // fractional, so a fractional position would be a different place in each engine. Whole pixels are the same place in both.
  const x = Math.round(wheel.x + wheel.width / 2 + wheel.width / 4);
  const y = Math.round(wheel.y + wheel.height / 2);
  // what is under that pixel, by the wheel's own arithmetic, measured from the centre the page has
  const under = hsAt(x - wheel.x - wheel.width / 2, y - wheel.y - wheel.height / 2, wheel.width / 2);
  expect(Math.abs(under[0] - 90), 'a pixel off the line to the right is within a degree of 90').toBeLessThanOrEqual(1);
  expect(Math.abs(under[1] - 50), 'and within a point of half the saturation').toBeLessThanOrEqual(1);
  await house.page.mouse.move(x, y);
  await house.page.mouse.down();
  await house.page.mouse.move(x, y + 1);
  expect(lastColour(house), 'nothing is sent while the pointer is down').toBeUndefined();
  await house.page.mouse.move(x, y);
  await house.page.mouse.up();
  await expect
    .poll(() => lastColour(house), callsMessage(house, 'the release sends the colour under it'))
    .toEqual([...under]);
});

test('while Adaptive Lighting adapts the colour there is no colour row: Auto colour, turned off, brings it', async ({
  house,
}) => {
  await openOfficeSheet(house);
  const autoColour = house.root().locator('#lsheet hp-switch[data-l="acol"] button');
  await expect(autoColour).toHaveAttribute('aria-checked', 'true');
  await expect(row(house), 'no second line and switch for what Auto colour says').toHaveCount(0);
  await expect(house.root().locator('#lsheet')).not.toContainText('Adaptive Lighting sets the colour');
  await autoColour.click();
  await expectCall(house, /^switch\.turn_off \{"entity_id":"switch\.adaptive_lighting_office_adapt_color"\}/);
  // the house answers: the colour switch is off, and the swatches are there
  await house.setState(COLOUR_SWITCH, {state: 'off'});
  await expect(row(house).locator('[role="radio"]')).toHaveCount(8);
});

test('a room with no colour light has no colour row: the kitchen takes a colour temperature only', async ({house}) => {
  await house.tab('lights');
  await house.root().locator('#pane-lights .lcell[data-lsheet="kitchen"]:visible').first().click();
  await expect(house.root().locator('#sh-light')).toBeVisible();
  await expect(house.root().locator('#lsheet hp-colour-row')).toHaveCount(0);
});

test('in French the row speaks French', async ({house}) => {
  await free(house);
  await house.setLanguage('fr');
  await openOfficeSheet(house);
  await expect(row(house).getByRole('radiogroup', {name: 'Choisir une couleur'})).toBeVisible();
  await expect(swatch(house, 'warmWhite')).toHaveAttribute('aria-label', 'Blanc chaud');
  await expect(row(house).getByRole('slider', {name: 'Teinte'})).toBeVisible();
});
