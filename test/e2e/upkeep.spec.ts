// Home Assistant's own health (spec 49, Upkeep): the repairs Home Assistant has waiting, listed once and followed by one subscription for an admin, and never asked for anyone else.
// The harness answers `repairs/list_issues` and `window.house.repairs` replaces the list and fires `repairs_issue_registry_updated`, as Home Assistant does.
import {test, expect} from './fixtures';
import {FULL_CFG} from './houses';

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
