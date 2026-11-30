// The device tile's kit page (kit.mjs) as a spec sees it: open it over the made-up house, find a tile, read what the tiles said.
import type {Locator} from '@playwright/test';
import {expect, type House} from './fixtures';

/** one thing a tile said to the kit page: a tap, a level moving (`input`) or a level a hand ended on (`change`), or the owner's own control pressed */
export type KitEvent = {type: string; id?: string; level?: number; label?: string};

/** Loads the harness with the kit page over the panel, and waits until the object set has arrived and every tile has drawn it. */
export async function openKit(house: House): Promise<Locator> {
  // the page the fixture loaded (its language, its admin flag), with the bare house and the kit page
  const url = new URL(house.page.url());
  url.searchParams.set('house', 'bare');
  url.searchParams.set('kit', '1');
  await house.page.goto(url.pathname + url.search);
  const kit = house.root().locator('#kit');
  await expect(kit).toBeVisible();
  // the drawings are one lazy chunk: every tile of the objects section shows its drawing
  await expect(kit.locator('[data-object="door"] .obj')).toHaveCount(1);
  await expect(kit.locator('[data-object="alarm"] .obj')).toHaveCount(1);
  return kit;
}

/** the tile of the kit page that `selector` names, as a locator */
export const tile = (kit: Locator, selector: string): Locator => kit.locator(`hp-device-tile${selector}`);

/** what the kit page's tiles have said so far, in order */
export const heard = (house: House): Promise<KitEvent[]> =>
  house.page.evaluate(() => (window as unknown as {kit: {events: KitEvent[]}}).kit.events);

/** forgets what was said, so a step starts from nothing */
export const forget = (house: House): Promise<void> =>
  house.page.evaluate(() => {
    (window as unknown as {kit: {events: KitEvent[]}}).kit.events.length = 0;
  });
