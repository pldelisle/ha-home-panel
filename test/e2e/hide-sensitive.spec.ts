// Hide sensitive kinds (spec 41, D16; ADR 0052): with the house's `hide_sensitive` on, a person who is not an admin sees no lock, garage door, alarm or camera anywhere (Security,
// their room, the Devices pane, the library), while a triggered alarm still reaches the live pill by name. An admin sees everything, always. And the switch itself, under People.
// The test house has two locks in the living room, a garage door, an alarm and a porch camera (test/houses/full.mjs).
import {test, expect, tabletOnly, type House} from './fixtures';
import {AFTERNOON, FULL_CFG} from './houses';
import {openRoom} from './rooms-nav';
import {openSubmenu, popup} from './settings-controls';

const HIDDEN = {home_panel: {hide_sensitive: true}};
const GRID = '#pane-cams hp-dashboard-pane #hdash-cams';
const sensitiveItems = (house: House, scope: string) =>
  house
    .root()
    .locator(`${scope} > [data-key^="lock:"], ${scope} > [data-key^="camera:"], ${scope} > [data-key^="alarm:"]`);

test.describe('a person who is not an admin, with the switch on', () => {
  test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON, admin: false, sysdata: HIDDEN}});
  test.beforeEach(() => tabletOnly());

  test('sees no lock, alarm or camera on Security, nor a lock in their room; a triggered alarm still reaches the pill', async ({
    house,
  }) => {
    await house.tab('cams');
    // the door and motion sensors stay: the page is not empty
    await expect(house.root().locator(`${GRID} > [data-key]`).first()).toBeVisible();
    await expect(sensitiveItems(house, GRID)).toHaveCount(0);
    // no live view: the page draws its card as a house with no camera does
    await expect(house.root().locator('#pane-cams hp-camera-card .cam img')).toHaveCount(0);

    await openRoom(house, 'living_room');
    await expect(house.root().locator('#hroom > [data-key]').first()).toBeVisible();
    await expect(sensitiveItems(house, '#hroom')).toHaveCount(0);

    await house.setState('alarm_control_panel.house_alarm', {state: 'triggered'});
    await expect(house.root().locator('hp-live-pill .lwarn').first()).toBeVisible();
    await house.root().locator('hp-live-pill button').first().click();
    await expect(house.root().locator('hp-status-popup')).toContainText('Alarm triggered: House alarm');
  });

  test('People is not theirs to see', async ({house}) => {
    await house.root().locator('#gear').click();
    await expect(popup(house).locator('[data-open="people"]')).toHaveCount(0);
  });
});

test.describe('an admin, with the switch on', () => {
  test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON, admin: true, sysdata: HIDDEN}});
  test.beforeEach(() => tabletOnly());

  test('sees everything, always', async ({house}) => {
    await house.tab('cams');
    await expect(house.root().locator(`${GRID} > [data-key^="lock:"]`)).toHaveCount(2);
    await expect(house.root().locator('#pane-cams hp-camera-card')).not.toHaveCount(0);
  });

  test('turns it off under People, with the sentence that says it is no lock', async ({house}) => {
    await openSubmenu(house, 'people');
    const toggle = popup(house).getByRole('switch', {
      name: 'Hide locks, garage doors, the alarm and cameras from people who are not admins',
    });
    await expect(toggle).toHaveAttribute('aria-checked', 'true');
    await expect(popup(house)).toContainText('It is not a lock');
    await toggle.dispatchEvent('click');
    await expect
      .poll(() => house.ws.filter(m => m.type === 'frontend/set_system_data').at(-1)?.value)
      .toMatchObject({hide_sensitive: false});
  });
});
