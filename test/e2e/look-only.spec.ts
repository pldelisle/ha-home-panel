// Look-only (spec 41, D15; ADR 0052): a person an admin names under People sees every control drawn as a well, and nothing they tap reaches Home Assistant.
// The guard is the API client's (proven in Vitest, test/unit/api.test.ts); here a person meets it: a light tile's bulb, a switch in the light sheet and a stepper send
// nothing to the mock server, the toast says why once for the three taps, and the light sheet still opens. An admin in the list is not look-only. And People itself:
// the popup's part where an admin names them, which writes the house's `look_only`.
import AxeBuilder from '@axe-core/playwright';
import {test, expect, tabletOnly, type House} from './fixtures';
import {AFTERNOON, FULL_CFG} from './houses';
import {callsMessage, openOfficeSheet} from './lights';
import {openSubmenu, popup} from './settings-controls';

/** the signed-in person of the made-up house (test/houses/bare.mjs) */
const ME = 'user-alex';
const LOOK_ONLY = {home_panel: {look_only: [ME]}};

const bulb = (house: House) => house.root().locator('#pane-lights .lcell:visible button.lbulb').first();
const toast = (house: House) => house.root().locator('hp-toast #toast');
const FAN = 'fan.office_purifier';
const stepper = (house: House) => house.root().locator('#pane-air hp-air-item hp-air-controls hp-stepper');

/** every toast the panel is told to show from now on, by its words */
const listenToasts = (house: House) =>
  house.page.evaluate(() => {
    const w = window as unknown as {toasts: string[]};
    w.toasts = [];
    window.addEventListener('toast', e => w.toasts.push((e as CustomEvent<{message: string}>).detail.message), true); // heard on the way down: the shell keeps a toast to itself
  });
const toasts = (house: House) => house.page.evaluate(() => (window as unknown as {toasts: string[]}).toasts);

test.describe('a person who is not an admin, listed', () => {
  test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON, admin: false, sysdata: LOOK_ONLY}});
  test.beforeEach(() => tabletOnly());

  test('a light tile, a switch and a stepper send nothing; the toast says why once for the three taps; the sheet opens', async ({
    house,
  }) => {
    await house.tab('lights');
    await listenToasts(house);

    await expect(bulb(house)).toHaveAttribute('aria-disabled', 'true');
    await bulb(house).click({force: true}); // aria-disabled is no `disabled`: a person can tap it, and is told why it did nothing
    await expect(toast(house)).toHaveText('This screen only looks');
    await expect(toast(house)).toHaveAttribute('role', 'status');

    // the tile's tap opens its sheet, whose controls are wells
    await openOfficeSheet(house);
    const night = house.root().locator('#lsheet hp-switch[data-l="night"] button');
    await expect(night).toHaveAttribute('aria-disabled', 'true');
    await expect(house.root().locator('#lsheet .lpill[data-lp="br"]')).toHaveAttribute('aria-disabled', 'true');
    await night.click({force: true});
    await house.page.keyboard.press('Escape');
    await expect(house.root().locator('#sh-light')).toBeHidden();

    // the purifier in Manual shows its stepper; a tap is sent after the card's debounce, and refused
    await house.tab('air');
    await house.setState(FAN, {attributes: {preset_mode: 'Manual', percentage: 40}});
    const faster = stepper(house).getByRole('button', {name: 'Faster'});
    await expect(faster).toHaveAttribute('aria-disabled', 'true');
    await faster.click({force: true});
    await house.clock.runFor(1_000);

    expect(house.calls, callsMessage(house, 'no service call reaches Home Assistant')).toEqual([]);
    expect(await toasts(house), 'one toast for the three taps').toEqual(['This screen only looks']);
  });

  test('the sheet that opens is read, and axe finds nothing serious on a look-only screen', async ({house}) => {
    await openOfficeSheet(house);
    const {violations} = await new AxeBuilder({page: house.page})
      .include('home-panel')
      .analyze()
      .then(r => ({violations: r.violations.filter(v => v.impact === 'serious' || v.impact === 'critical')}));
    expect(violations).toEqual([]);
  });

  test('a slide on a tile sets nothing', async ({house}) => {
    await house.tab('lights');
    const tile = house.root().locator('#pane-lights .lcell:visible hp-device-tile').first();
    await expect(tile.locator('[role="slider"]'), 'a look-only tile is no slider').toHaveCount(0);
    const b = await tile.boundingBox();
    if (!b) throw new Error('the tile is not on screen');
    await house.page.mouse.move(b.x + b.width * 0.2, b.y + b.height * 0.5);
    await house.page.mouse.down();
    for (let i = 1; i <= 6; i++) await house.page.mouse.move(b.x + b.width * (0.2 + i * 0.1), b.y + b.height * 0.5);
    await house.page.mouse.up();
    await house.clock.runFor(1_100);
    expect(house.calls, callsMessage(house, 'a slide sends nothing')).toEqual([]);
  });

  test('People is not offered to a person who is not an admin', async ({house}) => {
    await house.root().locator('#gear').click();
    await expect(house.root().locator('#setpop')).toBeVisible();
    await expect(popup(house).locator('[data-open="people"]')).toHaveCount(0);
  });
});

test.describe('an admin, listed', () => {
  test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON, admin: true, sysdata: LOOK_ONLY}});
  test.beforeEach(() => tabletOnly());

  test('is not look-only: the bulb is a control and its tap is sent', async ({house}) => {
    await house.tab('lights');
    await expect(bulb(house)).not.toHaveAttribute('aria-disabled', 'true');
    await bulb(house).click();
    await expect
      .poll(() => house.calls.some(c => c.startsWith('light.')), callsMessage(house, 'the tap goes through'))
      .toBe(true);
  });

  test('People lists the people, admins with their switch off and disabled, and the sentence that says it is no lock', async ({
    house,
  }) => {
    await openSubmenu(house, 'people');
    const people = popup(house).locator('hp-people-settings');
    await expect(people.locator('[data-user]')).toHaveCount(3);
    await expect(people.locator('[data-user] b')).toHaveText(['Alex Example', 'Robin Example', 'Sam Example']);
    const alex = people.getByRole('switch', {name: 'Alex Example: look-only'});
    await expect(alex, 'an admin is never look-only, even listed').toHaveAttribute('aria-checked', 'false');
    await expect(alex).toBeDisabled();
    await expect(people.getByRole('switch', {name: 'Robin Example: look-only'})).toBeDisabled();
    await expect(people).toContainText(
      'This changes what the panel shows. It is not a lock: anyone signed in can still reach these devices through Home Assistant.',
    );

    const sam = people.getByRole('switch', {name: 'Sam Example: look-only'});
    await expect(sam).toHaveAttribute('aria-checked', 'false');
    await sam.dispatchEvent('click');
    await expect
      .poll(() => house.ws.filter(m => m.type === 'frontend/set_system_data').map(m => m.value))
      .toEqual([{look_only: [ME, 'user-sam']}]);
    await expect(sam).toHaveAttribute('aria-checked', 'true');

    const {violations} = await new AxeBuilder({page: house.page}).include(['home-panel', '#setpop']).analyze();
    expect(violations.filter(v => v.impact === 'serious' || v.impact === 'critical')).toEqual([]);
  });
});
