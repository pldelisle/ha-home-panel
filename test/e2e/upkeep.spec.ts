// Home Assistant's own health (spec 49, Upkeep): the repairs Home Assistant has waiting, listed once and followed by one subscription for an admin, and never asked for anyone else.
// The harness answers `repairs/list_issues` and `window.house.repairs` replaces the list and fires `repairs_issue_registry_updated`, as Home Assistant does.
import {test, expect, type House} from './fixtures';
import {FULL_CFG} from './houses';
import {stopCharging} from './live';

test.use({houseOpts: {cfg: FULL_CFG}});

test('an admin lists the repairs once and holds one subscription; a change is listed again', async ({house}) => {
  await house.tab('home');
  await expect.poll(() => house.asked('repairs/list_issues').then(a => a.length)).toBe(1);
  expect(await house.subscribed('subscribe_events')).toBe(1);
  await house.repairs([{domain: 'demo', issue_id: 'old_setting', severity: 'warning', ignored: false}]);
  await expect.poll(() => house.asked('repairs/list_issues').then(a => a.length)).toBe(2);
  expect(await house.subscribed('subscribe_events')).toBe(1);
});

test.describe('not an admin', () => {
  test.use({houseOpts: {cfg: FULL_CFG, admin: false}});

  test('the panel never asks for the repairs and holds no subscription', async ({house}) => {
    await house.tab('home');
    await house.repairs([{domain: 'demo', issue_id: 'old_setting', severity: 'warning', ignored: false}]);
    await house.page.waitForTimeout(500);
    expect(await house.asked('repairs/list_issues')).toHaveLength(0);
    expect(await house.subscribed('subscribe_events')).toBe(0);
  });
});

// the Status checks' items (spec 49, Home health 3): the pill, its popup and what an admin and anyone else sees
const attention = (house: House) => house.root().locator('#chips .attchip');
const popupRows = async (house: House) => {
  await attention(house).click();
  const popup = house.root().locator('#attpop');
  await expect(popup).toBeVisible();
  return popup;
};
/** an instant `ms` before now on the page's own clock, as Home Assistant writes a timestamp sensor */
const ago = (house: House, ms: number) => house.page.evaluate(ms => new Date(Date.now() - ms).toISOString(), ms);
const issue = (over: object = {}) => ({
  domain: 'demo',
  issue_id: 'old_setting',
  severity: 'warning',
  created: new Date(Date.now() - 3 * 864e5).toISOString(),
  ignored: false,
  dismissed_version: null,
  ...over,
});

test('the full house as an admin says Home Assistant and the backups are up to date, and the pill has nothing to say', async ({
  house,
}) => {
  await house.tab('home');
  await stopCharging(house);
  await expect(attention(house)).toHaveCount(0);
  await house.setState('binary_sensor.front_door', {state: 'on'}); // something to open the popup on
  const popup = await popupRows(house);
  await expect(popup).toContainText('Home Assistant up to date');
  await expect(popup).toContainText('Backups up to date');
  // the gateway's firmware is on, and is no update of Home Assistant's
  await expect(popup).not.toContainText(/update to install|updates to install/);
});

test('a repair turns the pill amber and the popup lists it with how long it has waited; a critical one turns it red; an ignored one shows nothing', async ({
  house,
}) => {
  await house.tab('home');
  await stopCharging(house);
  await house.repairs([issue(), issue({issue_id: 'ignored_one', ignored: true})]);
  await expect(attention(house)).toBeVisible();
  await expect(attention(house).locator('.latt')).toHaveAttribute('style', /--warn/);
  const popup = await popupRows(house);
  await expect(popup).toContainText('1 repair waiting');
  await expect(popup).toContainText('Waiting since');
  await house.repairs([issue(), issue({issue_id: 'broken', severity: 'critical'})]);
  await expect(attention(house).locator('.latt')).toHaveAttribute('style', /--crit/);
  await expect(popup).toContainText('2 repairs waiting');
  await house.repairs([issue({ignored: true})]);
  await expect(attention(house)).toHaveCount(0);
});

test('an update that is on adds "1 update to install", naming it; one that is skipped does not', async ({house}) => {
  await house.tab('home');
  await stopCharging(house);
  await house.setState('update.home_assistant_core_update', {state: 'on', attributes: {latest_version: '2026.12.1'}});
  await expect(attention(house)).toBeVisible();
  const popup = await popupRows(house);
  await expect(popup).toContainText('1 update to install');
  await expect(popup).toContainText('Home Assistant Core 2026.12.1');
  await house.setState('update.home_assistant_core_update', {attributes: {skipped_version: '2026.12.1'}});
  await expect(attention(house)).toHaveCount(0);
});

test('a backup that has not succeeded for nine days is "Backup overdue", with when the last good one was', async ({
  house,
}) => {
  await house.tab('home');
  await stopCharging(house);
  const old = await ago(house, 9 * 864e5);
  await house.setState('sensor.backup_last_successful_automatic_backup', {state: old});
  await house.setState('sensor.backup_last_attempted_automatic_backup', {state: old});
  await house.setState('sensor.backup_next_scheduled_automatic_backup', {state: await ago(house, 6 * 36e5)});
  const popup = await popupRows(house);
  await expect(popup).toContainText('Backup overdue');
  await expect(popup).toContainText('Last good backup on');
  await house.setState('sensor.backup_last_attempted_automatic_backup', {state: await ago(house, 36e5)});
  await expect(popup).toContainText('Last backup failed');
});

test.describe('not an admin', () => {
  test.use({houseOpts: {cfg: FULL_CFG, admin: false}});

  test('none of the three items and neither phrase shows, whatever Home Assistant has waiting', async ({house}) => {
    await house.tab('home');
    await stopCharging(house);
    await house.setState('update.home_assistant_core_update', {state: 'on', attributes: {latest_version: '2026.12.1'}});
    await house.setState('sensor.backup_last_successful_automatic_backup', {state: await ago(house, 9 * 864e5)});
    await house.setState('binary_sensor.front_door', {state: 'on'}); // something to open the popup on
    const popup = await popupRows(house);
    await expect(popup).toContainText('Front door');
    await expect(popup).not.toContainText(/repair|update|backup/i);
  });
});
