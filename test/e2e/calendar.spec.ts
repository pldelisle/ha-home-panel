// The calendars (spec 31, B12): Home's one calendar tile, today's next event and the count after it, and the agenda sheet it opens, today and the next six
// days by calendar, asked once when it opens and again when a calendar entity changes. The test house has the family's calendar and the recycling one,
// with a week of events and none today (their states hold the next event, tomorrow's at the earliest), so the clock is fixed at Saturday 2:00 pm, Toronto
// time, and a test that wants an event today gives the calendar's state one, as Home Assistant does. Read back: the screen and the messages Home Assistant got.
import {test, expect, type House} from './fixtures';
import {AFTERNOON, FULL_CFG} from './houses';

test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON, frozen: true}});

const tile = (house: House) => house.root().locator('hp-devices-home hp-calendar-tile hp-device-tile');
const sheet = (house: House) => house.root().locator('hp-calendar-sheet');
const section = (house: House, id: string) => sheet(house).locator(`section[data-calendar="${id}"]`);
const asked = (house: House) =>
  house.ws.filter(m => m.type === 'calendar/event/subscribe') as unknown as Array<{
    entity_id: string;
    start: string;
    end: string;
  }>;

/** What Home Assistant says of a calendar with an event today: its state and the next event's attributes. */
const dentist = {
  state: 'off',
  attributes: {message: 'Dentist', start_time: '2026-11-07 15:30:00', end_time: '2026-11-07 16:30:00', all_day: false},
};
const pickup = {
  state: 'on',
  attributes: {
    message: 'Recycling pickup',
    start_time: '2026-11-07 00:00:00',
    end_time: '2026-11-08 00:00:00',
    all_day: true,
  },
};

test('with nothing today, the tile on Home says so and still opens the week', async ({house}) => {
  await house.tab('home');
  await expect(tile(house)).toHaveCount(1);
  await expect(tile(house).locator('.kind')).toHaveText('Calendar');
  await expect(tile(house).locator('.name')).toHaveText('Today');
  await expect(tile(house).locator('.state .now')).toHaveText('No events');
  await expect(tile(house).locator('button.tap')).toBeEnabled();
  expect(house.calls).toEqual([]);
  expect(asked(house), 'nothing is asked of the calendars until the sheet opens').toEqual([]);
});

test('today’s next event and the count after it', async ({house}) => {
  await house.setState('calendar.family', dentist);
  await house.setState('calendar.recycling', pickup);
  await house.tab('home');
  await expect(tile(house).locator('.kind')).toHaveText('Calendar · 1 more');
  await expect(tile(house).locator('.name')).toHaveText('Dentist');
  await expect(tile(house).locator('.state .now')).toHaveText('3:30 pm');
  // the day's all-day event does not take the place of the one with a time
  await house.setState('calendar.family', {state: 'off', attributes: {start_time: null}});
  await expect(tile(house).locator('.name')).toHaveText('Recycling pickup');
  await expect(tile(house).locator('.state .now')).toHaveText('All day');
  await expect(tile(house).locator('.kind')).toHaveText('Calendar');
});

test('a tap opens the agenda: each calendar’s week by day, read only, asked once for each calendar', async ({
  house,
}) => {
  await house.tab('home');
  await tile(house).locator('button.tap').click();
  await expect(sheet(house).locator('hp-sheet')).toBeVisible();
  const family = section(house, 'calendar.family');
  await expect(family.locator('.cname')).toHaveText('Family');
  await expect(family.locator('.cdayh')).toHaveText([
    'Tomorrow Sun, Nov 8',
    'Mon, Nov 9',
    'Tue, Nov 10',
    'Wed, Nov 11',
    'Fri, Nov 13',
  ]);
  await expect(family.locator('.cevent').first()).toContainText('Swimming lesson');
  await expect(family.locator('.cevent').first()).toContainText('9:00 am – 10:00 am');
  await expect(family.locator('.cevent').last()).toContainText('Dinner with friends');
  await expect(family.locator('.cevent').last()).toContainText('7:00 pm – 10:00 pm');
  const recycling = section(house, 'calendar.recycling');
  await expect(recycling.locator('.cname')).toHaveText('Recycling');
  await expect(recycling.locator('.cdayh')).toHaveText(['Mon, Nov 9', 'Thu, Nov 12']);
  await expect(recycling.locator('.cevent').first()).toContainText('Recycling pickup');
  await expect(recycling.locator('.cevent').first()).toContainText('All day');
  // read only: nothing in the sheet acts, and nothing was sent but the two questions, for today and the six days after it, in Toronto's days
  await expect(sheet(house).locator('hp-sheet').getByRole('button')).toHaveCount(1); // Close
  expect(house.calls).toEqual([]);
  expect(asked(house).map(m => [m.entity_id, m.start, m.end])).toEqual([
    ['calendar.family', '2026-11-07T05:00:00.000Z', '2026-11-14T05:00:00.000Z'],
    ['calendar.recycling', '2026-11-07T05:00:00.000Z', '2026-11-14T05:00:00.000Z'],
  ]);
  expect(await house.subscribed('calendar/event/subscribe'), 'no subscription outlives its answer').toBe(0);
});

test('when a calendar changes, that calendar is asked again, and no other thing is', async ({house}) => {
  await house.tab('home');
  await tile(house).locator('button.tap').click();
  await expect(section(house, 'calendar.family').locator('.cevent').first()).toBeVisible();
  expect(asked(house)).toHaveLength(2);
  await house.setState('calendar.family', dentist);
  await expect
    .poll(() => asked(house).map(m => m.entity_id))
    .toEqual(['calendar.family', 'calendar.recycling', 'calendar.family']);
  // a change of some other entity asks nothing, and nor does one that leaves the calendar's state as it was
  await house.setState('light.living_room_1', {state: 'off'});
  await house.setState('sensor.house_power', {state: '1234'});
  await house.page.waitForTimeout(100);
  expect(asked(house)).toHaveLength(3);
  expect(await house.subscribed('calendar/event/subscribe')).toBe(0);
  // the sheet, closed and opened again, asks again for both
  await house.page.keyboard.press('Escape');
  await expect(sheet(house)).toHaveCount(0);
  await tile(house).locator('button.tap').click();
  await expect(section(house, 'calendar.recycling').locator('.cevent').first()).toBeVisible();
  expect(
    asked(house)
      .map(m => m.entity_id)
      .slice(3),
  ).toEqual(['calendar.family', 'calendar.recycling']);
});

test('Escape closes the agenda and the tile has the focus again', async ({house}) => {
  await house.tab('home');
  const tap = tile(house).locator('button.tap');
  await tap.focus();
  await house.page.keyboard.press('Enter');
  await expect(sheet(house).locator('hp-sheet')).toBeVisible();
  await house.page.keyboard.press('Escape');
  await expect(sheet(house)).toHaveCount(0);
  await expect(tap).toBeFocused();
});

test('a calendar that stopped answering is Unavailable in the sheet, and when every one has, the tile refuses the tap', async ({
  house,
}) => {
  await house.setState('calendar.recycling', {state: 'unavailable'});
  await house.tab('home');
  await tile(house).locator('button.tap').click();
  await expect(section(house, 'calendar.recycling').locator('.cline')).toHaveText('Unavailable');
  await expect(section(house, 'calendar.family').locator('.cevent').first()).toBeVisible();
  await house.page.keyboard.press('Escape');
  await house.setState('calendar.family', {state: 'unavailable'});
  await expect(tile(house)).toHaveAttribute('unavailable', '');
  await expect(tile(house).locator('button.tap')).toHaveCount(0);
});

test.describe('in French', () => {
  test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON, frozen: true, lang: 'fr'}});

  test('the tile and the sheet speak French, with the day, the hours and the all-day events as a French house writes them', async ({
    house,
  }) => {
    await house.setState('calendar.family', dentist);
    await house.tab('home');
    await expect(tile(house).locator('.kind')).toHaveText('Calendrier');
    await expect(tile(house).locator('.name')).toHaveText('Dentist');
    await expect(tile(house).locator('.state .now')).toHaveText('15 h 30');
    await tile(house).locator('button.tap').click();
    const family = section(house, 'calendar.family');
    await expect(family.locator('.cdayh').first()).toHaveText('Demain dim. 8 nov.');
    await expect(family.locator('.cevent').first()).toContainText('De 9 h à 10 h');
    await expect(section(house, 'calendar.recycling').locator('.cevent').first()).toContainText('Toute la journée');
    await expect(sheet(house).locator('hp-sheet > [slot="sub"]')).toHaveText('sam. 7 nov. – ven. 13 nov.');
  });
});

test.describe('the bare house', () => {
  test.use({houseOpts: {house: 'bare', time: AFTERNOON, frozen: true}});

  test('has no calendar, so Home draws no tile and no empty row', async ({house}) => {
    await house.tab('home');
    await expect(house.root().locator('#pane-home')).toBeVisible();
    await expect(tile(house)).toHaveCount(0);
    await expect(house.root().locator('hp-devices-home .devrow')).toHaveCount(0);
  });
});
