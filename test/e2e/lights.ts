// Helpers for the Lights tab specs: what a person reads on the tiles, and what the panel sent to Home Assistant.
import {expect, type House} from './fixtures';

/** opens the Lights tab and returns the names on the tiles on screen, in order (the phone and the tablet each draw their own copy; only one is visible) */
export const tileNames = async (house: House) => {
  await house.tab('lights');
  return house.root().locator('#pane-lights .lcell:visible .name').allTextContents();
};

/** the JSON a service call carried: "light.turn_on {...}" gives the object */
export const callData = (call: string) => JSON.parse(call.replace(/^\S+ /, '')) as Record<string, unknown>;

/** a failure message that shows the calls the panel made */
export const callsMessage = (house: House, what: string) => `${what} (calls: ${house.calls.join('; ')})`;

/** the Office tile on the Lights tab (the tile opens the sheet; its bulb, at the top right, switches the room) */
export const OFFICE_TILE = '#pane-lights .lcell[data-lsheet="office"]';
/** the Office tile's tap button, in the device tile: the keyboard's stop that opens the sheet (the bulb and the slider are its other stops) */
export const OFFICE_ROW = `${OFFICE_TILE} .tap`;

/** edit mode on the Lights tab, entered as a person does it without a hold: a right click on the first tile (the page waits for the pane to say it is edited) */
export const editLights = async (house: House) => {
  await house.tab('lights');
  const tile = (await house.root().locator('#pane-lights .lcell:visible').first().boundingBox())!;
  await house.page.mouse.click(tile.x + tile.width / 2, tile.y + tile.height / 2, {button: 'right'});
  await expect(house.root().locator('hp-lights-pane')).toHaveAttribute('editing');
};

/** taps the middle of the Office tile (its bulb is at the top right) on the Lights tab and waits for the light sheet */
export const openOfficeSheet = async (house: House) => {
  await house.tab('lights');
  const t = (await house.root().locator(`${OFFICE_TILE}:visible`).boundingBox())!;
  await house.page.mouse.click(t.x + t.width * 0.5, t.y + t.height * 0.55);
  await expect(house.root().locator('#sh-light')).toBeVisible();
};
