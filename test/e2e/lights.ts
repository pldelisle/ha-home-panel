// Helpers for the Lights tab specs: what a person reads on the tiles, and what the panel sent to Home Assistant.
import {expect, type House} from './fixtures';

/** opens the Lights tab and returns the names on the tiles on screen, in order (the phone and the tablet each draw their own copy; only one is visible): a room's tile, and its lamps after it where it has more than one button */
export const tileNames = async (house: House) => {
  await house.tab('lights');
  return house.root().locator('#pane-lights .lcell:visible .name').allTextContents();
};

/** the names of the rooms' tiles alone (the lamps' small tiles are not read), the Lights tab opened first */
export const roomNames = async (house: House) => {
  await house.tab('lights');
  return house.root().locator('#hdash-lights > [data-key^="light:"]:visible .name').allTextContents();
};

/** the keys of the items of the Lights page, in the order the page draws them (`light:kitchen`, `lamp:light.kitchen_island`, `lights:al`, `card:scenes`) */
export const itemKeys = (house: House) =>
  house
    .root()
    .locator('#hdash-lights > [data-key]')
    .evaluateAll(els => els.map(el => el.getAttribute('data-key')));

/** the JSON a service call carried: "light.turn_on {...}" gives the object */
export const callData = (call: string) => JSON.parse(call.replace(/^\S+ /, '')) as Record<string, unknown>;

/** a failure message that shows the calls the panel made */
export const callsMessage = (house: House, what: string) => `${what} (calls: ${house.calls.join('; ')})`;

/** the Office tile on the Lights tab (the tile opens the sheet; its bulb, at the top right, switches the room) */
export const OFFICE_TILE = '#pane-lights .lcell[data-lsheet="office"]';
/** the Office tile's tap button, in the device tile: the keyboard's stop that opens the sheet (the bulb and the slider are its other stops) */
export const OFFICE_ROW = `${OFFICE_TILE} .tap`;

/** edit mode on the Lights tab, entered as a person does it without a hold: the Settings popup's Edit this page (the page waits for the dashboard to say it is edited) */
export const editLights = async (house: House) => {
  await house.tab('lights');
  await house.root().locator('#gear').click();
  await house.root().locator('[data-edit]').click();
  await expect(house.root().locator('#pane-lights hp-dashboard-pane')).toHaveAttribute('editing');
};

/** taps the Office tile (its bulb is at the top right) on the Lights tab and waits for the light sheet */
export const openOfficeSheet = async (house: House) => {
  await house.tab('lights');
  await house.root().locator(`${OFFICE_ROW}:visible`).click();
  await expect(house.root().locator('#sh-light')).toBeVisible();
};
