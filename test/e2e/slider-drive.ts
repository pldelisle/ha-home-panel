// Driving an <hp-slider> as a hand does: a press on its rail at a level. The rail keeps half a knob free at each end (14 px), so a knob's centre for a level is that far in.
// A test that wants the keys uses the knob (`getByRole('slider')`) and `press`; one that wants a drag moves the mouse itself (media.spec.ts).
import type {Locator, Page} from '@playwright/test';

/** Presses the `<hp-slider>` at `percent` of its length (0 the start, 100 the end), as a mouse click on the rail: the knob goes there and the slider says it once. */
export async function pressRailAt(page: Page, slider: Locator, percent: number): Promise<void> {
  const rail = await slider.locator('.sl-rail').boundingBox();
  if (!rail) throw new Error('the slider has no rail to press');
  await page.mouse.click(rail.x + 14 + (percent / 100) * (rail.width - 28), rail.y + rail.height / 2);
}
