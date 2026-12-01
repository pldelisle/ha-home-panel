// Home's rooms once the navigation lists none (ADR 0043): the dock has no room list, so where Home shows no room cards its Rooms row of chips is the way to a room
// (the phone, Material), and where it shows the cards it shows no row (the Liquid Glass tablet). Driven as a person drives it: the chips, the cards.
import {test, expect, tabletOnly, phoneOnly, fontsLoaded} from './fixtures';
import {AFTERNOON, FULL_CFG} from './houses';

test.beforeEach(({house}) => fontsLoaded(house));

test.describe('Liquid Glass', () => {
  test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON, frozen: true}});

  test('the phone keeps its Rooms row of chips, draws no room cards, and a chip opens the room', async ({house}) => {
    phoneOnly();
    await house.tab('home');
    await expect(house.root().locator('#hrooms .hroom span')).toHaveText([
      'Bedroom',
      'Garage',
      'Kitchen',
      'Living room',
      'Office',
    ]);
    await expect(house.root().locator('hp-room-card')).toHaveCount(0);
    await house.root().locator('#hrooms .hroom[data-room="office"]').click();
    await expect(house.root().locator('#pane-room hp-pane-header h2')).toHaveText('Office');
  });

  test('the tablet draws a card for each room and no chips row', async ({house}) => {
    tabletOnly();
    await house.tab('home');
    await expect(house.root().locator('#hroomcards hp-room-card')).toHaveCount(5);
    await expect(house.root().locator('#hrooms')).toHaveCount(0);
  });
});

test.describe('Material', () => {
  test.use({houseOpts: {cfg: FULL_CFG, design: 'material', time: AFTERNOON, frozen: true}});

  test('keeps its chips row and draws no room cards, on the tablet and the phone', async ({house}) => {
    await house.tab('home');
    await expect(house.root().locator('#hrooms .hroom')).toHaveCount(5);
    await expect(house.root().locator('hp-room-card')).toHaveCount(0);
  });
});
