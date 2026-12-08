// How a person reaches a room, for the specs that start from one (ADR 0043): from Home, where a tablet under Liquid Glass shows a card for each room and the phone and
// Material show a chip. The dock lists no rooms; its More shows the More page, which lists them (ADR 0074), and `openRoomFromDock` uses it.
import {expect, type House} from './fixtures';

/** Opens a room view as the screen offers it: Home's room card (the Liquid Glass tablet) or its chip (the phone, Material). Waits for the room's pane. */
export async function openRoom(house: House, areaId: string): Promise<void> {
  await house.tab('home');
  const root = house.root();
  await root
    .locator(`hp-room-card[area-id="${areaId}"]`)
    .or(root.locator(`#hrooms .hroom[data-room="${areaId}"]`))
    .click();
  await expect(root.locator('#pane-room')).toBeVisible();
}

/** Opens a room view from the tablet dock's More and its page. */
export async function openRoomFromDock(house: House, areaId: string): Promise<void> {
  const root = house.root();
  await root.locator('#moretab').click();
  await root.locator(`hp-more-page .arow[data-room="${areaId}"]`).click();
  await expect(root.locator('#pane-room')).toBeVisible();
}
