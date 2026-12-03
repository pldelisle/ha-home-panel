// This screen (spec 41, D12 to D14): a tablet's own Sleep after and While asleep, its Night and the sensors that wake it, the page it opens on and Kiosk,
// chosen in the Settings popup's module of that name. The page's clock is faked, so a minute passes on command, and `window.house` turns the test house's
// motion sensor on and off. Kiosk's sidebar event is read from the harness's listener (`window.house.dockSidebar`), and its wake lock is the fixture's fake.
// A phone never sleeps by itself, so it has no This screen and keeps Sleep now as a module.
import AxeBuilder from '@axe-core/playwright';
import {test, expect, phoneOnly, tabletOnly, type House} from './fixtures';
import {AFTERNOON, FULL_CFG} from './houses';
import {openSubmenu, popup} from './settings-controls';

test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON}});

const idle = (house: House) => house.root().locator('#idle');
const dockButton = (house: House, key: string) => house.root().locator(`[data-tab="${key}"]`).first();
const dockSidebar = (house: House) => house.page.evaluate(() => [...window.house.dockSidebar]);
const wakeLocks = (house: House) =>
  house.page.evaluate(() => ({requests: window.wakeLocks.requests, released: window.wakeLocks.released}));
const kioskSwitch = (house: House) => popup(house).getByRole('switch', {name: 'Kiosk'});
const openOnField = (house: House) => popup(house).getByLabel('Open on');

/** a tap in the middle of the screen: it wakes a sleeping screen and is swallowed */
async function tapToWake(house: House) {
  const {width, height} = house.page.viewportSize()!;
  await house.page.mouse.click(width / 2, height / 2);
  await expect(idle(house)).toBeHidden();
}

/** the popup closed with Escape (twice: the submenu, then the popup) */
async function closePopup(house: House) {
  await house.page.keyboard.press('Escape');
  await house.page.keyboard.press('Escape');
  await expect(house.root().locator('#setpop')).toBeHidden();
}
const stored = (house: House, key: string) => house.page.evaluate(k => localStorage.getItem(k), key);

/** a choice in one of the submenu's two segmented controls, by the word it shows */
async function choose(house: House, group: 'sleepAfter' | 'asleep', word: string) {
  const option = popup(house).locator(`hp-seg[data-screen="${group}"]`).getByRole('radio', {name: word, exact: true});
  await option.click();
  await expect(option).toHaveAttribute('aria-checked', 'true');
}

/** This screen's submenu, a choice in it, and the popup closed again with Escape (twice: the submenu, then the popup) */
async function set(house: House, group: 'sleepAfter' | 'asleep', word: string) {
  await openSubmenu(house, 'screen');
  await choose(house, group, word);
  await house.page.keyboard.press('Escape');
  await house.page.keyboard.press('Escape');
  await expect(house.root().locator('#setpop')).toBeHidden();
}

/**
 * A tap where the Lights button of the dock is: it wakes the screen and is swallowed, so Lights is not opened. The tap goes to the
 * page's coordinates, not to the button, which the asleep screen covers.
 */
async function tapWakesAndIsSwallowed(house: House) {
  const lights = house.root().locator('[data-tab="lights"]').first();
  const box = (await lights.boundingBox())!;
  await house.page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await expect(idle(house)).toBeHidden();
  await expect(lights).toHaveAttribute('aria-selected', 'false');
  await expect(house.root().locator('[data-tab="home"]').first()).toHaveAttribute('aria-selected', 'true');
}

test.describe('on a tablet', () => {
  test.beforeEach(tabletOnly);

  test('the module says how soon the screen sleeps, with the line that these settings are its alone', async ({
    house,
  }) => {
    await house.root().locator('#gear').click();
    const module = popup(house).locator('[data-open="screen"]');
    await expect(module).toContainText('This screen');
    await expect(module).toContainText('Sleeps after 5 min · Clock');
    await expect(popup(house).locator('.ccnote')).toHaveText("These settings are this screen's alone.");
    await openSubmenu(house, 'screen');
    await expect(popup(house).getByRole('heading', {name: 'This screen'})).toBeVisible();
    await expect(popup(house).locator('[data-sleep]')).toHaveText('Sleep now');
    const afters = popup(house).getByRole('radiogroup', {name: 'Sleep after'}).getByRole('radio');
    await expect(afters).toHaveText(['1 min', '2 min', '5 min', '10 min', '30 min', 'Never']);
    await expect(afters.nth(2)).toHaveAttribute('aria-checked', 'true');
    const modes = popup(house).getByRole('radiogroup', {name: 'While asleep'}).getByRole('radio');
    await expect(modes).toHaveText(['Clock', 'Dimmed', 'Black']);
    await expect(modes.first()).toHaveAttribute('aria-checked', 'true');
  });

  test('a choice is kept and shown by the module', async ({house}) => {
    await set(house, 'sleepAfter', '10 min');
    expect(await stored(house, 'home-panel-sleep-after')).toBe('10');
    await set(house, 'asleep', 'Dimmed');
    expect(await stored(house, 'home-panel-asleep')).toBe('dim');
    await house.root().locator('#gear').click();
    await expect(popup(house).locator('[data-open="screen"]')).toContainText('Sleeps after 10 min · Dimmed');
    await openSubmenu(house, 'screen');
    await choose(house, 'sleepAfter', 'Never');
    await popup(house).locator('[data-back]').click();
    await expect(popup(house).locator('[data-open="screen"]')).toContainText('Never sleeps');
  });

  test('Sleep after one minute: asleep after one minute', async ({house}) => {
    await set(house, 'sleepAfter', '1 min');
    await house.clock.fastForward(50_000);
    await expect(idle(house)).toBeHidden();
    await house.clock.fastForward(11_000);
    await expect(idle(house)).toBeVisible();
  });

  test('Sleep after Never: never asleep by itself', async ({house}) => {
    await set(house, 'sleepAfter', 'Never');
    await house.clock.fastForward(31 * 60_000);
    await expect(idle(house)).toBeHidden();
  });

  test('While asleep Clock: the idle clock as it is, and a touch wakes it and is swallowed', async ({house}) => {
    await set(house, 'sleepAfter', '1 min');
    await house.clock.fastForward(61_000);
    await expect(idle(house)).toBeVisible();
    await expect(idle(house).locator('#iclk')).toBeVisible();
    await expect(house.root().locator('#app')).toHaveClass(/\bidle\b/);
    await tapWakesAndIsSwallowed(house);
  });

  test('While asleep Dimmed: the panel stays drawn under a veil at 70%, with no clock, and a touch wakes it and is swallowed', async ({
    house,
  }) => {
    await set(house, 'sleepAfter', '1 min');
    await set(house, 'asleep', 'Dimmed');
    await house.clock.fastForward(61_000);
    await expect(idle(house)).toBeVisible();
    await expect(idle(house)).toHaveClass(/\bdim\b/);
    await expect(idle(house)).toHaveCSS('background-color', 'rgba(0, 0, 0, 0.7)');
    // the idle screen is not drawn, so neither the clock, the stack nor the drift run
    await expect(house.root().locator('hp-idle-screen')).toHaveCount(0);
    // the panel stays drawn: it does not fade out as it does behind the clock
    await expect(house.root().locator('#app')).not.toHaveClass(/\bidle\b/);
    await expect(house.root().locator('#rail')).toHaveCSS('opacity', '1');
    await tapWakesAndIsSwallowed(house);
    await expect(house.root().locator('hp-idle-screen')).toHaveCount(1);
  });

  test('While asleep Black: a black screen with nothing on it, and a touch wakes it and is swallowed', async ({
    house,
  }) => {
    await set(house, 'sleepAfter', '1 min');
    await set(house, 'asleep', 'Black');
    await house.clock.fastForward(61_000);
    await expect(idle(house)).toBeVisible();
    await expect(idle(house)).toHaveClass(/\bblack\b/);
    await expect(idle(house)).toHaveCSS('background-color', 'rgb(0, 0, 0)');
    await expect(idle(house).locator('*')).toHaveCount(0);
    await expect(house.root().locator('hp-idle-screen')).toHaveCount(0);
    await tapWakesAndIsSwallowed(house);
  });

  test('Night: on is 22:00 to 07:00 in two time fields, a field changes its end, and off is no night', async ({
    house,
  }) => {
    await openSubmenu(house, 'screen');
    const night = popup(house).getByRole('switch', {name: 'Night'});
    await expect(night).toHaveAttribute('aria-checked', 'false');
    await expect(popup(house).locator('input[type="time"]')).toHaveCount(0);
    await night.dispatchEvent('click');
    await expect(night).toHaveAttribute('aria-checked', 'true');
    await expect(popup(house).getByLabel('From', {exact: true})).toHaveValue('22:00');
    await expect(popup(house).getByLabel('To', {exact: true})).toHaveValue('07:00');
    expect(await stored(house, 'home-panel-night-from')).toBe('22:00');
    expect(await stored(house, 'home-panel-night-to')).toBe('07:00');
    await popup(house).getByLabel('From', {exact: true}).fill('21:30');
    await expect.poll(() => stored(house, 'home-panel-night-from')).toBe('21:30');
    await night.dispatchEvent('click');
    await expect(night).toHaveAttribute('aria-checked', 'false');
    await expect(popup(house).locator('input[type="time"]')).toHaveCount(0);
    expect(await stored(house, 'home-panel-night-from')).toBe('');
    expect(await stored(house, 'home-panel-night-to')).toBe('');
  });

  test("Wake when someone is near: the house's motion sensor under its room, a check box that writes the list, and the line about cameras", async ({
    house,
  }) => {
    await openSubmenu(house, 'screen');
    const list = popup(house).getByRole('group', {name: 'Wake when someone is near'});
    await expect(list.locator('.ccroom')).toHaveText(['Office']);
    const box = list.getByRole('checkbox', {name: 'Hall motion'});
    await expect(box).not.toBeChecked();
    await box.check();
    expect(await stored(house, 'home-panel-wake-on')).toBe('["binary_sensor.hall_motion"]');
    await box.uncheck();
    expect(await stored(house, 'home-panel-wake-on')).toBe('[]');
    await expect(popup(house).getByText('Cameras are never used.')).toBeVisible();
  });

  test('a chosen sensor the house no longer has is ignored, and dropped at the next write', async ({house}) => {
    await set(house, 'sleepAfter', '1 min');
    await house.page.evaluate(() =>
      localStorage.setItem('home-panel-wake-on', '["binary_sensor.gone","binary_sensor.hall_motion"]'),
    );
    await house.setState('binary_sensor.hall_motion', {state: 'off'});
    await house.clock.fastForward(61_000);
    await expect(idle(house)).toBeVisible();
    // the sensor that is left still wakes the screen
    await house.setState('binary_sensor.hall_motion', {state: 'on'});
    await expect(idle(house)).toBeHidden();
    await openSubmenu(house, 'screen');
    const box = popup(house).getByRole('checkbox', {name: 'Hall motion'});
    await expect(box).toBeChecked();
    await box.uncheck();
    await box.check();
    expect(await stored(house, 'home-panel-wake-on')).toBe('["binary_sensor.hall_motion"]');
  });

  test('a house with no presence sensor says so', async ({house}) => {
    await house.removeState('binary_sensor.hall_motion');
    await openSubmenu(house, 'screen');
    const list = popup(house).getByRole('group', {name: 'Wake when someone is near'});
    await expect(list).toHaveText('No motion or presence sensor was found.');
    await expect(list.getByRole('checkbox')).toHaveCount(0);
  });

  test.describe('a chosen sensor turning on', () => {
    test.beforeEach(async ({house}) => {
      await set(house, 'sleepAfter', '1 min');
      await openSubmenu(house, 'screen');
      await popup(house).getByRole('checkbox', {name: 'Hall motion'}).check();
      await house.page.keyboard.press('Escape');
      await house.page.keyboard.press('Escape');
      await house.setState('binary_sensor.hall_motion', {state: 'off'});
    });

    test('wakes the sleeping screen', async ({house}) => {
      await house.clock.fastForward(61_000);
      await expect(idle(house)).toBeVisible();
      await house.setState('binary_sensor.hall_motion', {state: 'on'});
      await expect(idle(house)).toBeHidden();
    });

    test('keeps an awake screen from falling asleep: the delay starts over', async ({house}) => {
      await house.clock.fastForward(50_000);
      await house.setState('binary_sensor.hall_motion', {state: 'on'});
      await house.clock.fastForward(50_000);
      await expect(idle(house)).toBeHidden();
      await house.clock.fastForward(11_000);
      await expect(idle(house)).toBeVisible();
    });

    test('a change of its attributes while it stays on does nothing', async ({house}) => {
      await house.clock.fastForward(61_000);
      await expect(idle(house)).toBeVisible();
      await house.setState('binary_sensor.hall_motion', {attributes: {friendly_name: 'Hall motion'}});
      await expect(idle(house)).toBeVisible();
    });

    test.describe('in the night window', () => {
      // the house is at 14:00 in its time zone: a window from 13:00 to 15:00 holds it
      test.beforeEach(async ({house}) => {
        await openSubmenu(house, 'screen');
        await popup(house).getByRole('switch', {name: 'Night'}).dispatchEvent('click');
        await popup(house).getByLabel('From', {exact: true}).fill('13:00');
        await popup(house).getByLabel('To', {exact: true}).fill('15:00');
        await expect.poll(() => stored(house, 'home-panel-night-to')).toBe('15:00');
        await house.page.keyboard.press('Escape');
        await house.page.keyboard.press('Escape');
        await house.clock.fastForward(61_000);
      });

      test('the screen sleeps black, and the sensor does not wake it; a touch does', async ({house}) => {
        await expect(idle(house)).toBeVisible();
        await expect(idle(house)).toHaveClass(/\bblack\b/);
        await house.setState('binary_sensor.hall_motion', {state: 'on'});
        await house.clock.fastForward(1_000);
        await expect(idle(house)).toBeVisible();
        await tapWakesAndIsSwallowed(house);
      });

      test('at its end the sleeping screen turns back to its clock, and the sensor wakes it again', async ({house}) => {
        await expect(idle(house)).toHaveClass(/\bblack\b/);
        // 14:01 now: the window ends at 15:00
        await house.clock.fastForward(59 * 60_000);
        await expect(idle(house)).not.toHaveClass(/\bblack\b/);
        await expect(idle(house).locator('#iclk')).toBeVisible();
        await house.setState('binary_sensor.hall_motion', {state: 'on'});
        await expect(idle(house)).toBeHidden();
      });
    });
  });

  test('a screen asleep on its clock turns black as the night begins', async ({house}) => {
    await set(house, 'sleepAfter', '1 min');
    await openSubmenu(house, 'screen');
    await popup(house).getByRole('switch', {name: 'Night'}).dispatchEvent('click');
    await popup(house).getByLabel('From', {exact: true}).fill('14:10');
    await popup(house).getByLabel('To', {exact: true}).fill('15:00');
    await expect.poll(() => stored(house, 'home-panel-night-from')).toBe('14:10');
    await house.page.keyboard.press('Escape');
    await house.page.keyboard.press('Escape');
    await house.clock.fastForward(61_000);
    await expect(idle(house).locator('#iclk')).toBeVisible();
    await house.clock.fastForward(9 * 60_000);
    await expect(idle(house)).toHaveClass(/\bblack\b/);
    await expect(idle(house).locator('*')).toHaveCount(0);
  });

  test.describe('Open on', () => {
    test("Last used by default, then the dock's rows, then the rooms; a choice is kept", async ({house}) => {
      await openSubmenu(house, 'screen');
      const field = openOnField(house);
      await expect(field).toHaveValue('last');
      await expect(field.locator('option').first()).toHaveText('Last used');
      await expect(field.locator('option').nth(1)).toHaveText('Home');
      await expect(field.locator('option[value="lights"]')).toHaveText('Lights');
      await expect(field.locator('optgroup[label="Rooms"] option', {hasText: 'Office'})).toHaveCount(1);
      await field.selectOption({label: 'Lights'});
      expect(await stored(house, 'home-panel-open-on')).toBe('lights');
      await field.selectOption({label: 'Office'});
      expect(await stored(house, 'home-panel-open-on')).toMatch(/^room:/);
      await field.selectOption({label: 'Last used'});
      expect(await stored(house, 'home-panel-open-on')).toBe('last');
    });

    test('the screen wakes on the chosen page', async ({house}) => {
      await set(house, 'sleepAfter', '1 min');
      await openSubmenu(house, 'screen');
      await openOnField(house).selectOption({label: 'Lights'});
      await closePopup(house);
      await expect(dockButton(house, 'home')).toHaveAttribute('aria-selected', 'true');
      await house.clock.fastForward(61_000);
      await expect(idle(house)).toBeVisible();
      await tapToWake(house);
      await expect(dockButton(house, 'lights')).toHaveAttribute('aria-selected', 'true');
      // on the chosen page again after the next sleep, whatever was shown before it
      await dockButton(house, 'home').click();
      await house.clock.fastForward(61_000);
      await expect(idle(house)).toBeVisible();
      await tapToWake(house);
      await expect(dockButton(house, 'lights')).toHaveAttribute('aria-selected', 'true');
    });

    test('Last used wakes on the page that was shown', async ({house}) => {
      await set(house, 'sleepAfter', '1 min');
      await dockButton(house, 'lights').click();
      await house.clock.fastForward(61_000);
      await expect(idle(house)).toBeVisible();
      await tapToWake(house);
      await expect(dockButton(house, 'lights')).toHaveAttribute('aria-selected', 'true');
    });

    test('a page loaded opens on the chosen page; a key that no longer exists shows Home', async ({house}) => {
      await house.page.evaluate(() => {
        localStorage.setItem('home-panel-tab', 'home');
        localStorage.setItem('home-panel-open-on', 'lights');
      });
      await house.page.reload();
      await expect(dockButton(house, 'lights')).toHaveAttribute('aria-selected', 'true');
      await house.page.evaluate(() => localStorage.setItem('home-panel-open-on', 'room:gone'));
      await house.page.reload();
      await expect(dockButton(house, 'home')).toHaveAttribute('aria-selected', 'true');
      await openSubmenu(house, 'screen');
      await expect(openOnField(house)).toHaveValue('home');
    });
  });

  test.describe('Kiosk', () => {
    test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON, wakeLock: 'grant'}});

    test("on: Home Assistant's sidebar hidden and the screen kept awake, the gear still there; off: both given back", async ({
      house,
    }) => {
      await openSubmenu(house, 'screen');
      const kiosk = kioskSwitch(house);
      await expect(kiosk).toHaveAttribute('aria-checked', 'false');
      await expect(popup(house).locator('[data-kiosk]')).toHaveCount(0);
      expect(await dockSidebar(house)).toEqual([]);
      await kiosk.dispatchEvent('click');
      await expect(kiosk).toHaveAttribute('aria-checked', 'true');
      expect(await stored(house, 'home-panel-kiosk')).toBe('on');
      await expect.poll(() => dockSidebar(house)).toEqual(['always_hidden']);
      await expect(popup(house).locator('[data-kiosk="sidebar"]')).toHaveText("Home Assistant's sidebar is hidden");
      await expect(popup(house).locator('[data-kiosk="awake"]')).toHaveText('The screen is kept awake');
      expect(await wakeLocks(house)).toEqual({requests: 1, released: 0});
      // the gear is the way back
      await closePopup(house);
      await expect(house.root().locator('#gear')).toBeVisible();
      await openSubmenu(house, 'screen');
      await kioskSwitch(house).dispatchEvent('click');
      await expect(kioskSwitch(house)).toHaveAttribute('aria-checked', 'false');
      await expect.poll(() => dockSidebar(house)).toEqual(['always_hidden', 'docked']);
      expect(await wakeLocks(house)).toEqual({requests: 1, released: 1});
      await expect(popup(house).locator('[data-kiosk]')).toHaveCount(0);
      expect(await stored(house, 'home-panel-kiosk')).toBe('off');
    });

    test('a lock the browser let go while the page was hidden is asked for again when it is visible, and nothing is said of it', async ({
      house,
    }) => {
      await openSubmenu(house, 'screen');
      await kioskSwitch(house).dispatchEvent('click');
      await expect.poll(() => wakeLocks(house)).toEqual({requests: 1, released: 0});
      await house.page.evaluate(() => window.wakeLocks.hide());
      expect(await wakeLocks(house)).toEqual({requests: 1, released: 1});
      await house.page.evaluate(() => window.wakeLocks.show());
      await expect.poll(() => wakeLocks(house)).toEqual({requests: 2, released: 1});
      await expect(popup(house).locator('[data-kiosk="awake"]')).toHaveText('The screen is kept awake');
      await expect(house.root().locator('hp-toast')).not.toBeVisible();
    });

    test('a page loaded with Kiosk on hides the sidebar and takes the lock', async ({house}) => {
      await house.page.evaluate(() => localStorage.setItem('home-panel-kiosk', 'on'));
      await house.page.reload();
      // the harness's `window.house` is set once the panel is in the page
      await expect(house.root().locator('#gear')).toBeVisible();
      await expect.poll(() => dockSidebar(house)).toEqual(['always_hidden']);
      await expect.poll(() => wakeLocks(house)).toEqual({requests: 1, released: 0});
    });
  });

  for (const wakeLock of ['none', 'refuse'] as const)
    test.describe(`Kiosk where the browser ${wakeLock === 'none' ? 'has no wake lock' : 'refuses the wake lock'}`, () => {
      test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON, wakeLock}});

      test('the sidebar is still hidden, and the line says the screen cannot be kept awake here', async ({house}) => {
        await openSubmenu(house, 'screen');
        await kioskSwitch(house).dispatchEvent('click');
        await expect.poll(() => dockSidebar(house)).toEqual(['always_hidden']);
        await expect(popup(house).locator('[data-kiosk="sidebar"]')).toHaveText("Home Assistant's sidebar is hidden");
        await expect(popup(house).locator('[data-kiosk="awake"]')).toHaveText(
          'This browser cannot keep the screen awake here. The Home Assistant app has its own setting.',
        );
        expect((await wakeLocks(house)).requests).toBe(wakeLock === 'none' ? 0 : 1);
      });
    });

  test('axe finds nothing serious or critical in the module or its submenu', async ({house}) => {
    await house.root().locator('#gear').click();
    for (const where of ['modules', 'submenu'] as const) {
      if (where === 'submenu') {
        await openSubmenu(house, 'screen');
        await popup(house).getByRole('switch', {name: 'Night'}).dispatchEvent('click');
        await expect(popup(house).getByLabel('From', {exact: true})).toBeVisible();
        await kioskSwitch(house).dispatchEvent('click');
        await expect(popup(house).locator('[data-kiosk="sidebar"]')).toBeVisible();
      }
      const {violations} = await new AxeBuilder({page: house.page}).include('home-panel').analyze();
      expect(
        violations.filter(v => v.impact === 'serious' || v.impact === 'critical').map(v => `${v.id}: ${v.help}`),
        where,
      ).toEqual([]);
    }
  });

  test.describe('in French', () => {
    test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON, lang: 'fr'}});

    test('the module and its submenu speak French', async ({house}) => {
      await house.root().locator('#gear').click();
      await expect(popup(house).locator('[data-open="screen"]')).toContainText('Cet écran');
      await expect(popup(house).locator('[data-open="screen"]')).toContainText('Dort après 5 min · Horloge');
      await expect(popup(house).locator('.ccnote')).toHaveText('Ces réglages ne valent que pour cet écran.');
      await openSubmenu(house, 'screen');
      await expect(popup(house).getByRole('radiogroup', {name: 'Dormir après'}).getByRole('radio').last()).toHaveText(
        'Jamais',
      );
      await expect(popup(house).getByRole('radiogroup', {name: 'Pendant le sommeil'}).getByRole('radio')).toHaveText([
        'Horloge',
        'Assombri',
        'Noir',
      ]);
      const night = popup(house).getByRole('switch', {name: 'Nuit'});
      await night.dispatchEvent('click');
      await expect(popup(house).getByLabel('De', {exact: true})).toHaveValue('22:00');
      await expect(popup(house).getByLabel('À', {exact: true})).toHaveValue('07:00');
      await expect(popup(house).getByText('Noir, et seul un toucher le réveille')).toBeVisible();
      await expect(popup(house).getByRole('group', {name: 'Réveiller quand quelqu’un est proche'})).toBeVisible();
      await expect(popup(house).getByText('Les caméras ne sont jamais utilisées.')).toBeVisible();
      await expect(popup(house).getByLabel('Ouvrir sur').locator('option').first()).toHaveText('La dernière utilisée');
      await popup(house).getByRole('switch', {name: 'Kiosque'}).dispatchEvent('click');
      await expect(popup(house).locator('[data-kiosk="sidebar"]')).toHaveText(
        'La barre latérale de Home Assistant est masquée',
      );
    });
  });
});

test.describe('on a phone', () => {
  test.beforeEach(phoneOnly);

  test('there is no This screen, and Sleep now stays a module', async ({house}) => {
    await house.root().locator('#gear').click();
    await expect(popup(house).locator('[data-open="screen"]')).toHaveCount(0);
    await expect(popup(house).locator('.ccnote')).toHaveCount(0);
    await expect(popup(house).getByRole('button', {name: 'Sleep now'})).toBeVisible();
  });
});
