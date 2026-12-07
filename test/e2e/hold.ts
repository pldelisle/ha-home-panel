// The press-and-hold gestures the specs drive, on the page's own (faked) clock: a mouse held on an element's centre, and a finger held as the pointer events a touch sends.
// Shared by the specs of the two holds that use them (Ask about, spec 36; the dock's, spec 50).
import type {Locator} from '@playwright/test';
import type {House} from './fixtures';

/** A mouse held on an element's centre (or its top-left corner) for `ms` on the page's clock, then lifted. */
export const holdMouse = async (house: House, target: Locator, ms: number, at: 'centre' | 'corner' = 'centre') => {
  await target.scrollIntoViewIfNeeded();
  const box = (await target.boundingBox())!;
  // the corner: a thermostat tile's stepper and humidity line sit across its middle (spec 48)
  if (at === 'corner') await house.page.mouse.move(box.x + 16, box.y + 16);
  else await house.page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await house.page.mouse.down();
  await house.clock.runFor(ms);
  await house.page.mouse.up();
};

/** A finger held on an element for `ms`: the pointer events a touch sends, as `touchscreen.tap` cannot hold. */
export const holdTouch = async (house: House, target: Locator, ms: number) => {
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
