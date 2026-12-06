// The tour's helpers (spec 42, Install 15): its dialog, the coach mark, which step it is on, and the writes of `tour` to the person's user data.
import {expect, type House} from './fixtures';

/** the tour's modal dialog */
export const tourDialog = (house: House) => house.root().locator('hp-tour dialog');

/** the coach mark of the step shown */
export const tourCard = (house: House) => house.root().locator('hp-tour .coach');

/** the step's title, as the dialog is named by it */
export const stepTitle = (house: House) => tourCard(house).locator('h2');

/** "2 of 5": the position the coach mark says */
export const progress = (house: House) => tourCard(house).locator('.count');

/** the ids of the steps, read as the coach mark walks them: the first, then the ones Next gives, until the last one's Done */
export async function walkIds(house: House): Promise<string[]> {
  const ids: string[] = [];
  for (;;) {
    ids.push((await tourCard(house).getAttribute('data-step'))!);
    const next = tourCard(house).locator('[data-tour="next"]');
    if ((await next.innerText()).trim() === 'Done') return ids;
    await next.click();
  }
}

/** the writes of the person's user data that carry the tour */
export const tourWrites = (house: House) =>
  house.ws
    .filter(m => m.type === 'frontend/set_user_data')
    .map(m => m.value as {tour?: string})
    .filter(value => value.tour !== undefined);

/** the tour is on screen with its first step, once the first two seconds are over */
export const expectTour = (house: House) => expect(tourDialog(house)).toBeVisible({timeout: 15_000});
