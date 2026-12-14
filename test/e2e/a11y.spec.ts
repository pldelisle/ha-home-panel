// Accessibility: axe-core analyses the panel on every shown tab and in every sheet and popup a person can open, on the tablet and
// the phone, in English, in French and in the bare house. A serious or critical finding fails the test; the rest is attached.
// Spec: docs/specs/14-lit-shell.md, "axe in the end-to-end run (step A)". Not numbered in docs/specs/01-playwright-test.md:
// it checks no behaviour, only what a screen reader would be told.
import AxeBuilder from '@axe-core/playwright';
import {
  test,
  expect,
  eachShownTab,
  isPhone,
  nestedInteractive,
  phoneOnly,
  slowerInWebKit,
  tabletOnly,
  type House,
} from './fixtures';
import {
  AI_TASK,
  ASK_CFG,
  QUESTION,
  QUESTION_COMPARE,
  QUESTION_COMPARE_FR,
  QUESTION_DOOR,
  QUESTION_DOOR_FR,
  QUESTION_DOOR_NONE,
  QUESTION_DOOR_NONE_FR,
  QUESTION_FR,
  QUESTION_TOTAL,
  QUESTION_TOTAL_FR,
  TOTAL_CFG,
  askField,
  chartDrawn,
  openAsk,
  sendQuestion,
  withAsk,
} from './ask';
import {AFTERNOON, FULL_CFG, KEEP_ENGLISH_NAMES, PHONE_TABS, SOLAR_BATTERY_PREFS} from './houses';
import {openRoom} from './rooms-nav';
import {goIdle} from './idle';
import {openOfficeSheet} from './lights';
import {backToModules, openSettings, openSubmenu, popup} from './settings-controls';
import {stopCharging, openFrontDoor, openPopup, pill} from './live';
import {BEHIND, seen} from './whats-new';
import {expectTour, tourDialog} from './tour';

type Result = Awaited<ReturnType<AxeBuilder['analyze']>>['violations'][number];

const BLOCKING = new Set(['serious', 'critical']);

// A rule is disabled only with the reason and the issue that owns it, and only in the states where it finds something: everywhere
// else it still runs. The list is expected to empty out; the phase-3 gate (#150) is "no serious or critical finding".
const DISABLED_RULES: {rule: string; issue: number; why: string; states: RegExp}[] = [];

/** one finding as a line the report reads without opening the trace: id, impact, help, then the first three targets */
const describeViolation = (v: Result) =>
  `${v.id} (${v.impact}): ${v.help}\n` +
  v.nodes
    .slice(0, 3)
    .map(n => `    ${JSON.stringify(n.target)}`)
    .join('\n');

/** analyses the panel as it is now; serious and critical findings fail, the rest is attached to the report */
const scan = async (house: House, state: string) => {
  const {violations} = await new AxeBuilder({page: house.page})
    .include('home-panel')
    .disableRules(DISABLED_RULES.filter(d => d.states.test(state)).map(d => d.rule))
    .analyze();
  const blocking = violations.filter(v => BLOCKING.has(v.impact ?? ''));
  const rest = violations.filter(v => !BLOCKING.has(v.impact ?? ''));
  if (rest.length)
    await test.info().attach(`axe-moderate-minor: ${state}`, {
      body: JSON.stringify(
        rest.map(v => ({id: v.id, impact: v.impact, help: v.help, targets: v.nodes.map(n => n.target)})),
        null,
        2,
      ),
      contentType: 'application/json',
    });
  // soft: one run lists every state's findings, not only the first state that has any
  expect.soft(blocking.map(describeViolation), `axe, serious or critical, on ${state}`).toEqual([]);
  // one control, one name: no button holds another (axe's rule only sees the ones in the same tree)
  expect.soft(await nestedInteractive(house), `nested interactive elements on ${state}`).toEqual([]);
};

/**
 * scans the open sheet or popup, then closes it with Escape and waits until it is gone. `id` is the sheet's id in the sheet host
 * (`car.history`) or the popup's (`shell.settings`): test/unit/a11y-coverage.test.ts reads the first literal of every call of this
 * function and compares the set with the registry's sheets, so a sheet nobody scans fails the unit run.
 */
const scanDialog = async (house: House, id: string, dialog: string, variant?: string) => {
  const open = house.root().locator(dialog);
  await expect(open).toBeVisible();
  // axe reads colours as they are drawn: a sheet still fading or sliding in (a row's colour mid-transition) reads as low contrast,
  // seen in WebKit on the library (the finite animations and transitions are done; a spinner's endless one is left)
  await house.page.waitForFunction(() =>
    document.getAnimations().every(a => a.playState !== 'running' || a.effect?.getTiming().iterations === Infinity),
  );
  await scan(house, variant ? `${id} (${variant})` : id);
  await house.page.keyboard.press('Escape');
  await expect(open).toBeHidden();
};

/** opens a tab the way the screen offers it: the rail or bar, or on a phone More for the tabs the bar does not hold */
const openTab = async (house: House, tab: string) => {
  if (isPhone(house) && !PHONE_TABS.includes(tab)) {
    await house.root().locator('#moretab').click();
    await house.root().locator(`#morelist hp-stat-tile[key="${tab}"] button`).click();
    await expect(house.root().locator(`#pane-${tab}`)).toBeVisible();
  } else await house.tab(tab);
};

const scanTab = async (house: House, tab: string) => {
  // the runs are read: the Today line is drawn, and every flow the house has holds its drawing
  if (tab === 'auto') {
    await expect(house.root().locator('#pane-auto .autl')).toBeVisible({timeout: 10_000});
    await expect(house.root().locator('#pane-auto .augraph:not([data-drawn])')).toHaveCount(0, {timeout: 10_000});
  }
  await scan(house, `the ${tab} tab`);
};

/** every shown tab: on a phone the four in the bar, then the others, which More lists */
const everyTab = async (house: House) => {
  await eachShownTab(house, tab => scanTab(house, tab));
  if (!isPhone(house)) return;
  await house.root().locator('#moretab').click();
  const held = await house
    .root()
    .locator('#morelist hp-stat-tile')
    .evaluateAll(l => l.map(e => e.getAttribute('key')!));
  for (const tab of held) {
    await openTab(house, tab);
    await scanTab(house, tab);
  }
};

// the modules, and each submenu inside the popup (a submenu is not a dialog of its own: Escape goes back to the modules); This screen is a tablet's, People an admin's (spec 41, D17)
const settingsPopup = async (house: House) => {
  // up to six axe scans of the popup in one test: 25 to 31 seconds on a tablet in WebKit on the arm runner, so a runner a little slower than the others ran out of the 30
  slowerInWebKit(2, 'six axe scans of the popup, 25 to 31 seconds on a tablet');
  await openSettings(house);
  const people = (await popup(house).locator('[data-open="people"]').count()) > 0;
  const submenus = [
    'appearance',
    'text',
    'design',
    'glass',
    ...(isPhone(house) ? [] : ['screen' as const]),
    ...(people ? ['people' as const] : []),
  ] as const;
  for (const name of submenus) {
    await openSubmenu(house, name);
    await scan(house, `shell.settings, ${name} submenu`);
    await backToModules(house);
  }
  await scanDialog(house, 'shell.settings', '#setpop');
};

/** the library of Home, which the edit bar's Add opens: the way into edit mode that needs no hold, then Add (a class, as the button's name is in the language under test) */
const librarySheet = async (house: House) => {
  await house.tab('home');
  await house.root().locator('#gear').click();
  await house.root().locator('[data-edit]').click();
  await house.root().locator('.editadd').click();
  await scanDialog(house, 'shell.library', 'hp-library-sheet .sheet');
};

/** House settings (spec 42, ADR 0079), from the gear: its People page (a phone shows the list of sections first, which is the tablet's left column) */
const houseSettingsSheet = async (house: House) => {
  await house.root().locator('#gear').click();
  await house.root().locator('#setpop [data-house-settings]').click();
  await house.root().locator('hp-house-settings .sec[data-section="people"]').click();
  await expect(house.root().locator('hp-house-settings hp-people-field')).toBeVisible();
  await scanDialog(house, 'shell.houseSettings', 'hp-house-settings .sheet');
};

/** the More page of the phone's bar and the tablet's dock (ADR 0069, 0074): a tab's page, scanned as a tab is, with More the selected tab and no dialog */
const morePage = async (house: House) => {
  await house.root().locator('#moretab').click();
  await expect(house.root().locator('#pane-more')).toBeVisible();
  await expect(house.root().locator('hp-more-page [role="dialog"]')).toHaveCount(0);
  await scan(house, 'the More page');
};

for (const lang of ['en', 'fr'] as const) {
  test.describe(`full house, ${lang}`, () => {
    test.use({houseOpts: {cfg: FULL_CFG, lang}});

    test('every shown tab has no serious or critical finding', async ({house}) => {
      // a scan of every tab, the Review's year of statistics among them, outgrows one test's 30 s on a busy runner
      test.slow();
      await everyTab(house);
    });

    test('the settings popup has no serious or critical finding', async ({house}) => {
      // six axe scans in one test: on the Mac runner's twelve workers the tablet's took past the 30 s in Chromium too
      test.slow();
      await settingsPopup(house);
    });

    test('House settings has no serious or critical finding', async ({house}) => {
      await houseSettingsSheet(house);
    });

    test('the Status checks, charging and then needing attention, have no serious or critical finding', async ({
      house,
    }) => {
      await openPopup(house);
      await scanDialog(house, 'live.status', '#attpop', 'charging');
      await stopCharging(house);
      await openFrontDoor(house);
      await expect(pill(house).locator('.lwarn')).toHaveCount(1); // the attention pill, whatever the language
      await openPopup(house);
      await scanDialog(house, 'live.status', '#attpop', 'needs attention');
    });

    test('the light sheet has no serious or critical finding', async ({house}) => {
      await openOfficeSheet(house);
      await scanDialog(house, 'lights.room', '#sh-light');
    });

    // the colour row: the office's Adaptive Lighting colour switch is on, so the row above is the line that says why; with it off, the swatches and the wheel
    test('the light sheet with the colour row has no serious or critical finding', async ({house}) => {
      await house.setState('switch.adaptive_lighting_office_adapt_color', {state: 'off'});
      await house.setState('light.office_1', {attributes: {color_mode: 'hs', hs_color: [240, 100]}});
      await openOfficeSheet(house);
      await expect(house.root().locator('#lsheet hp-colour-row [role="radio"]')).toHaveCount(8);
      await scanDialog(house, 'lights.room', '#sh-light', 'colour row');
    });

    // the Lights history sheets are over the dashboard on every shape: a lamp's tile opens its history
    test('the Lights lamp history has no serious or critical finding', async ({house}) => {
      await house.tab('lights');
      await house.root().locator('#hdash-lights > [data-key="lamp:light.kitchen_island"] hp-device-tile .tap').click();
      await expect(house.root().locator('hp-lights-pane hp-chart .apexcharts-canvas').first()).toBeVisible();
      await scanDialog(house, 'lights.history', 'hp-lights-pane hp-sheet .sheet', 'a lamp');
    });

    test('a weather tile sheet has no serious or critical finding', async ({house}) => {
      await openTab(house, 'weather');
      await house.root().locator('#hdash-weather > [data-key="weather:figure:wind"] button.tap').click();
      await expect(house.root().locator('hp-weather-sheet .chart-card svg').first()).toBeVisible();
      await scanDialog(house, 'weather.sheet', 'hp-weather-sheet hp-sheet .sheet');
    });

    test('the Weather hero sheet has no serious or critical finding', async ({house}) => {
      await openTab(house, 'weather');
      await house.root().locator('#hdash-weather > [data-key="weather:hero"] button.tap').click();
      await expect(house.root().locator('hp-weather-sheet .chart-card svg').first()).toBeVisible();
      await scanDialog(house, 'weather.sheet', 'hp-weather-sheet hp-sheet .sheet');
    });

    test('the Weather Sun sheet has no serious or critical finding', async ({house}) => {
      await openTab(house, 'weather');
      await house.root().locator('#hdash-weather > [data-key="weather:sun"] button.tap').click();
      await scanDialog(house, 'weather.sheet', 'hp-weather-sheet hp-sheet .sheet');
    });

    test('the Weather Moon sheet has no serious or critical finding', async ({house}) => {
      await openTab(house, 'weather');
      await house.root().locator('#hdash-weather > [data-key="weather:moon"] button.tap').click();
      await scanDialog(house, 'weather.sheet', 'hp-weather-sheet hp-sheet .sheet');
    });

    test('the Weather Radar sheet has no serious or critical finding', async ({house}) => {
      await openTab(house, 'weather');
      await house
        .root()
        .locator('#hdash-weather > [data-key="weather:radar"]')
        .getByRole('button', {name: /Radar/})
        .click();
      await scanDialog(house, 'weather.radar', 'hp-weather-radar hp-sheet .sheet');
    });

    test('the Energy detail sheet has no serious or critical finding', async ({house}) => {
      await openTab(house, 'energy');
      await house.root().locator('hp-energy-item[data-key="energy:today"] hp-chart-card button.tap').click();
      await expect(house.root().locator('hp-energy-detail .inner > hp-chart .apexcharts-canvas')).toBeVisible();
      await scanDialog(house, 'energy.detail', 'hp-energy-pane hp-sheet:has(hp-energy-detail) .sheet');
    });

    test('the Review’s electricity sheet has no serious or critical finding', async ({house}) => {
      await openTab(house, 'review');
      await house.root().locator('hp-review-item[data-key="review:power"] button.tap').click();
      await expect(house.root().locator('hp-review-pane hp-chart .apexcharts-canvas')).toBeVisible();
      await scanDialog(house, 'review.power', 'hp-review-pane hp-sheet .sheet');
    });

    test('the Review’s Where it went sheet has no serious or critical finding', async ({house}) => {
      await openTab(house, 'review');
      await house.root().locator('hp-review-item[data-key="review:devices"] button.tap').click();
      await expect(house.root().locator('hp-review-pane hp-chart .apexcharts-canvas')).toBeVisible();
      await scanDialog(house, 'review.devices', 'hp-review-pane hp-sheet .sheet');
    });

    test('the Review’s Rhythm sheet has no serious or critical finding', async ({house}) => {
      await openTab(house, 'review');
      await house.root().locator('hp-review-item[data-key="review:rhythm"] hp-chart-card button.tap').click();
      await expect(house.root().locator('hp-review-pane hp-chart .apexcharts-canvas')).toBeVisible();
      await scanDialog(house, 'review.rhythm', 'hp-review-pane hp-sheet .sheet');
    });

    test('the Review’s Weather sheet has no serious or critical finding', async ({house}) => {
      await openTab(house, 'review');
      await house.root().locator('hp-review-item[data-key="review:weather"] button.tap').click();
      await expect(house.root().locator('hp-review-pane hp-sheet .sheet')).toBeVisible();
      await scanDialog(house, 'review.weather', 'hp-review-pane hp-sheet .sheet');
    });

    test('the Review’s Indoors sheet has no serious or critical finding', async ({house}) => {
      await openTab(house, 'review');
      await house.root().locator('hp-review-item[data-key="review:indoor"] button.tap').click();
      await expect(house.root().locator('hp-review-pane table.rooms')).toBeVisible();
      await scanDialog(house, 'review.indoor', 'hp-review-pane hp-sheet .sheet');
    });

    test('the Review’s About sheet has no serious or critical finding', async ({house}) => {
      await openTab(house, 'review');
      await house.root().locator('hp-review-item[data-key="review:cover"] hp-hero-card button.tap').click();
      await expect(house.root().locator('hp-review-pane section.block').first()).toBeVisible();
      await scanDialog(house, 'review.about', 'hp-review-pane hp-sheet .sheet');
    });

    test('the Review’s Car sheet has no serious or critical finding', async ({house}) => {
      await openTab(house, 'review');
      await house.root().locator('hp-review-item[data-key="review:car"] button.tap').click();
      await expect(house.root().locator('hp-review-pane hp-sheet .sheet')).toBeVisible();
      await scanDialog(house, 'review.car', 'hp-review-pane hp-sheet .sheet');
    });

    test('a load history sheet has no serious or critical finding', async ({house}) => {
      await openTab(house, 'energy');
      await house.root().locator('hp-energy-item[data-key="energy:load:ev"] hp-device-tile button.tap').click();
      await expect(house.root().locator('hp-energy-load hp-chart .apexcharts-canvas')).toBeVisible();
      await scanDialog(house, 'energy.load', 'hp-energy-pane hp-sheet:has(hp-energy-load) .sheet');
    });

    test('the Car detail sheet has no serious or critical finding', async ({house}) => {
      phoneOnly(); // the sheet over Home, from Home's car tile; the Car page's own tiles open it too (the car.history scan below, car.spec.ts)
      await openTab(house, 'home');
      await house.root().locator('[data-opens="car.detail"]').first().click();
      await expect(house.root().locator('hp-car-pane hp-sheet hp-car-summary .carhero')).toBeVisible();
      await scanDialog(house, 'car.detail', 'hp-car-pane hp-sheet.detail .sheet');
    });

    test('the Media sheet has no serious or critical finding', async ({house}) => {
      phoneOnly(); // the phone's; a tablet's Media tab is the cards, which every shown tab covers
      await openTab(house, 'media');
      await house.root().locator('hp-media-item[data-key="media:tv"] button.tap').click();
      await expect(house.root().locator('hp-media-pane hp-sheet hp-tv-remote')).toBeVisible();
      await scanDialog(house, 'media.controls', 'hp-media-pane hp-sheet .sheet');
    });

    test('the automation flow sheet has no serious or critical finding', async ({house}) => {
      phoneOnly(); // a phone's list row opens it; a tablet draws the card inline, which every shown tab covers
      await openTab(house, 'auto');
      await house.root().locator('hp-automation-list .aurow:not([disabled])').first().click();
      await expect(house.root().locator('#pane-auto hp-automations-sheet hp-sheet .augraph svg')).toBeVisible({
        timeout: 10_000,
      });
      await scanDialog(house, 'automations.flow', '#pane-auto hp-automations-sheet hp-sheet .sheet');
    });

    test('the camera sheet has no serious or critical finding', async ({house}) => {
      // the test house has no camera: Home Assistant adds one the way it adds any entity
      await house.setState('camera.porch', {
        state: 'idle',
        attributes: {friendly_name: 'Porch', attribution: 'UniFi Protect', access_token: 'x'},
      });
      await openTab(house, 'cams');
      await house.root().locator('hp-camera-card button.cam').first().click();
      await scanDialog(house, 'security.camera', 'hp-camera-sheet hp-sheet .sheet');
    });

    // the Devices tab shows only for a device with no other home: the test house has none, so a plug and a lock with no area arrive as Home Assistant adds them
    test('the Devices tab, with its group for the devices with no room, has no serious or critical finding', async ({
      house,
    }) => {
      await house.setState('switch.shed_plug', {state: 'on', attributes: {friendly_name: 'Shed plug'}});
      await house.setState('lock.shed_lock', {state: 'locked', attributes: {friendly_name: 'Shed lock'}});
      await openTab(house, 'devices');
      await expect(house.root().locator('#pane-devices hp-devices-heading')).not.toHaveCount(0);
      await scanTab(house, 'devices');
    });

    // the Climate sheets are over the dashboard on every shape: a thermostat's tile opens the detail, the history card the history
    test('the Climate detail sheet has no serious or critical finding', async ({house}) => {
      await house.tab('climate');
      await house
        .root()
        .locator('hp-climate-item[data-key="thermostat:bedroom"] hp-device-tile button.tap')
        .click({position: {x: 16, y: 16}});
      await expect(house.root().locator('hp-climate-pane hp-climate-detail')).toBeVisible();
      await scanDialog(house, 'climate.detail', 'hp-climate-pane hp-sheet .sheet');
    });

    test('the Climate history sheet has no serious or critical finding', async ({house}) => {
      await house.tab('climate');
      await house.root().locator('hp-climate-item[data-key="climate:history"] hp-chart-card button.tap').click();
      await expect(house.root().locator('hp-climate-pane hp-chart .apexcharts-canvas').first()).toBeVisible();
      await scanDialog(house, 'climate.history', 'hp-climate-pane hp-sheet .sheet');
    });

    test('the Air detail sheet has no serious or critical finding', async ({house}) => {
      phoneOnly(); // on a tablet the detail is the Air tab, which every shown tab covers
      await house.tab('home');
      await house.root().locator('[data-opens="air.detail"]').first().click();
      await expect(house.root().locator('hp-air-pane hp-air-detail')).toBeVisible();
      await scanDialog(house, 'air.detail', 'hp-air-pane hp-sheet:has(hp-air-detail) .sheet');
    });

    test('the Air outside sheet has no serious or critical finding', async ({house}) => {
      await openTab(house, 'air');
      await house.root().locator('#pane-air hp-air-item[data-key="air:outside"] button.tap').click();
      await expect(house.root().locator('hp-air-outside hp-chart .apexcharts-canvas').first()).toBeVisible();
      await scanDialog(house, 'air.outside', 'hp-air-outside hp-sheet .sheet');
    });

    // a purifier's sheet: its readings as toggle tiles over the chart (the readings are no longer on the page, #1103), CO₂ chosen
    test('an Air reading history has no serious or critical finding', async ({house}) => {
      await openTab(house, 'air');
      await house.root().locator('#pane-air hp-air-item[data-key^="air:room:"] button.tap').first().click();
      await house.root().locator('hp-air-history .aqt button.tile').nth(1).click();
      await expect(house.root().locator('hp-air-history .aqt button.tile').nth(1)).toHaveAttribute(
        'aria-pressed',
        'true',
      );
      await expect(house.root().locator('hp-air-history hp-chart .apexcharts-canvas')).toBeVisible();
      await scanDialog(house, 'air.history', 'hp-air-history hp-sheet .sheet');
    });

    test('the Network switch sheet has no serious or critical finding', async ({house}) => {
      await openTab(house, 'network');
      await house.root().locator('#pane-network hp-equipment-card[data-key="network:device:u_sw"] button.tap').click();
      await expect(house.root().locator('hp-switch-sheet hp-port-panel button').first()).toBeVisible();
      await scanDialog(house, 'network.switch', 'hp-switch-sheet hp-sheet .sheet');
    });

    test('the Network access point sheet has no serious or critical finding', async ({house}) => {
      await openTab(house, 'network');
      await house
        .root()
        .locator('#pane-network hp-network-item[data-key="network:ap:u_ap1"] hp-stat-tile button')
        .click();
      await expect(house.root().locator('hp-ap-sheet .rings .fig').first()).toBeVisible();
      await scanDialog(house, 'network.ap', 'hp-ap-sheet hp-sheet .sheet');
    });

    test('the Network Wi-Fi history has no serious or critical finding', async ({house}) => {
      await openTab(house, 'network');
      await house
        .root()
        .locator(
          '#pane-network hp-network-item[data-key="network:wifi:sensor.wlan_family_clients"] hp-stat-tile button',
        )
        .click();
      await expect(house.root().locator('hp-network-tile-history hp-chart .apexcharts-canvas')).toBeVisible();
      await scanDialog(house, 'network.tile', 'hp-network-tile-history hp-sheet .sheet');
    });

    test('the Network Internet detail has no serious or critical finding', async ({house}) => {
      await openTab(house, 'network');
      await house.root().locator('#pane-network hp-internet-card button.tap').click();
      await expect(house.root().locator('hp-internet-detail hp-chart .apexcharts-canvas').first()).toBeVisible();
      await scanDialog(house, 'network.internet', 'hp-internet-detail hp-sheet .sheet');
    });

    test('the Network connection map has no serious or critical finding', async ({house}) => {
      tabletOnly(); // the phone's outline is scanned in the next test
      await openTab(house, 'network');
      await house.root().locator('#pane-network hp-network-map button.whole').click();
      await expect(house.root().locator('hp-connection-map hp-connection-drawing g.node').first()).toBeVisible();
      await scanDialog(house, 'network.connections', 'hp-connection-map hp-sheet .sheet');
    });

    test('the Network connection map’s outline has no serious or critical finding', async ({house}) => {
      phoneOnly(); // the tablet's drawing is scanned in the test above
      await openTab(house, 'network');
      await house.root().locator('#pane-network hp-network-map button.whole').click();
      await house.root().locator('hp-connection-map button.ol-head').first().click();
      await house.root().locator('hp-connection-map button.ol-row').first().click();
      await expect(house.root().locator('hp-connection-map section.ol-card')).toBeVisible();
      await scanDialog(house, 'network.connections', 'hp-connection-map hp-sheet .sheet');
    });

    test.describe('with the Thread signal', () => {
      test.use({houseOpts: {house: 'thread', lang}});

      test('the Thread sheet has no serious or critical finding', async ({house}) => {
        await openTab(house, 'network');
        await house
          .root()
          .locator('#pane-network hp-thread-card button.abtn', {hasText: /^(See all|Voir les)/})
          .click();
        await expect(house.root().locator('hp-thread-sheet section.th-group').first()).toBeVisible();
        await scanDialog(house, 'network.thread', 'hp-thread-sheet hp-sheet .sheet');
      });

      test('the Thread device sheet has no serious or critical finding', async ({house}) => {
        await openTab(house, 'network');
        await house.root().locator('#pane-network hp-thread-card button.th-row').nth(1).click();
        await expect(house.root().locator('hp-thread-device hp-chart .apexcharts-canvas')).toBeVisible();
        await scanDialog(house, 'network.thread.device', 'hp-thread-device hp-sheet .sheet');
      });
    });

    test('the Water heater sheet has no serious or critical finding', async ({house}) => {
      await openTab(house, 'energy');
      await house.root().locator('hp-energy-item[data-key="energy:load:wh"] hp-device-tile button.tap').click();
      await expect(house.root().locator('hp-water-card')).toBeVisible();
      await scanDialog(house, 'energy.water', 'hp-energy-pane hp-sheet[data-key="water"] .sheet');
    });

    test('the energy rings’ sheet has no serious or critical finding', async ({house}) => {
      await openTab(house, 'energy');
      await house.root().locator('hp-energy-item[data-key="energy:rings"] button.tap').click();
      await expect(house.root().locator('hp-energy-pane hp-energy-rings li').first()).toBeVisible();
      await scanDialog(house, 'energy.rings', 'hp-energy-pane hp-sheet[data-key="rings"] .sheet');
    });

    test('the Hilo sheet has no serious or critical finding', async ({house}) => {
      // the test house has no Hilo: its rate sensor appears the way Home Assistant adds any entity
      await house.setState('sensor.hilo_gateway_hilo_rate_low', {state: '0.0732'});
      await house.setState('sensor.hilo_gateway_hilo_rate_current', {state: '0.0732'});
      await openTab(house, 'energy');
      await house.root().locator('hp-energy-item[data-key="energy:grid"] hp-device-tile button.tap').click();
      await expect(house.root().locator('hp-hilo-card')).toBeVisible();
      await scanDialog(house, 'energy.hilo', 'hp-energy-pane hp-sheet[data-key="hilo"] .sheet');
    });

    test('a door or motion history has no serious or critical finding', async ({house}) => {
      await openTab(house, 'cams');
      await house
        .root()
        .locator('#pane-cams #hdash-cams > [data-key="door:binary_sensor.front_door"]')
        .getByRole('button', {name: /^Front door/})
        .click();
      await expect(house.root().locator('hp-sensor-history .sevents li').first()).toBeVisible();
      await scanDialog(house, 'security.history', 'hp-sensor-history hp-sheet .sheet');
    });

    test('a lock’s sheet has no serious or critical finding', async ({house}) => {
      await openTab(house, 'cams');
      await house
        .root()
        .locator('#pane-cams #hdash-cams > [data-key="lock:lock.front_door"] hp-device-tile button.tap')
        .click();
      await scanDialog(house, 'security.lock', 'hp-lock-sheet hp-sheet .sheet');
    });

    test('a cover’s sheet has no serious or critical finding', async ({house}) => {
      await openRoom(house, 'bedroom');
      await house
        .root()
        .locator('#pane-room hp-cover-tiles hp-device-tile[data-entity="cover.bedroom_blind"] button.details')
        .click();
      await scanDialog(house, 'devices.cover', 'hp-cover-sheet hp-sheet .sheet');
    });

    test('the garage door’s sheet has no serious or critical finding', async ({house}) => {
      await openTab(house, 'cams');
      await house
        .root()
        .locator('#pane-cams #hdash-cams > [data-key="garage:cover.garage_door"] hp-device-tile button.tap')
        .click();
      await scanDialog(house, 'security.garage', 'hp-cover-sheet hp-sheet .sheet');
    });

    test('a fan’s sheet has no serious or critical finding', async ({house}) => {
      await openRoom(house, 'bedroom');
      await house
        .root()
        .locator('#pane-room hp-fan-tiles hp-device-tile[data-entity="fan.bedroom_ceiling_fan"] button.details')
        .click();
      await scanDialog(house, 'devices.fan', 'hp-fan-sheet hp-sheet .sheet');
    });

    test('a vacuum’s sheet has no serious or critical finding', async ({house}) => {
      await openRoom(house, 'office');
      await house
        .root()
        .locator('#pane-room hp-vacuum-tiles hp-device-tile[data-entity="vacuum.office_vacuum"] button.tap')
        .click();
      await scanDialog(house, 'devices.vacuum', 'hp-vacuum-sheet hp-sheet .sheet');
    });

    test('the calendar’s agenda has no serious or critical finding', async ({house}) => {
      await house.tab('home');
      await house.root().locator('hp-calendar-tile hp-device-tile button.tap').click();
      await expect(house.root().locator('hp-calendar-sheet .cevent').first()).toBeVisible();
      await scanDialog(house, 'devices.calendar', 'hp-calendar-sheet hp-sheet .sheet');
    });

    test('a to-do list’s sheet has no serious or critical finding', async ({house}) => {
      await openTab(house, 'home');
      await house
        .root()
        .locator('hp-devices-home hp-todo-tiles hp-device-tile[data-entity="todo.shopping_list"] button.tap')
        .click();
      await scanDialog(house, 'devices.todo', 'hp-todo-sheet hp-sheet .sheet');
    });

    test('a humidifier’s sheet has no serious or critical finding', async ({house}) => {
      await openRoom(house, 'bedroom');
      await house
        .root()
        .locator(
          '#pane-room hp-humidifier-tiles hp-device-tile[data-entity="humidifier.bedroom_humidifier"] button.details',
        )
        .click();
      await scanDialog(house, 'devices.humidifier', 'hp-humidifier-sheet hp-sheet .sheet');
    });

    test('a water heater’s sheet has no serious or critical finding', async ({house}) => {
      await openRoom(house, 'garage');
      await house
        .root()
        .locator('#pane-room hp-water-heater-tiles hp-device-tile[data-entity="water_heater.tank"] button.tap')
        .click();
      await scanDialog(house, 'devices.waterHeater', 'hp-water-heater-sheet hp-sheet .sheet');
    });

    test('a valve’s sheet has no serious or critical finding', async ({house}) => {
      await openRoom(house, 'garage');
      await house
        .root()
        .locator('#pane-room hp-valve-tiles hp-device-tile[data-entity="valve.garden_valve"] button.details')
        .click();
      await scanDialog(house, 'devices.valve', 'hp-valve-sheet hp-sheet .sheet');
    });

    test('a timer’s sheet has no serious or critical finding', async ({house}) => {
      await openRoom(house, 'kitchen');
      await house
        .root()
        .locator('#pane-room hp-timer-tiles hp-device-tile[data-entity="timer.kitchen_timer"] button.details')
        .click();
      await scanDialog(house, 'devices.timer', 'hp-timer-sheet hp-sheet .sheet');
    });

    test('an alarm’s sheet and its keypad have no serious or critical finding', async ({house}) => {
      await openTab(house, 'cams');
      await house
        .root()
        .locator(
          '#pane-cams #hdash-cams > [data-key="alarm:alarm_control_panel.house_alarm"] hp-device-tile button.tap',
        )
        .click();
      await scanDialog(house, 'security.alarm', 'hp-alarm-sheet hp-sheet .sheet');
      // the question with its keypad, over the sheet: arming this alarm wants the code
      await house
        .root()
        .locator(
          '#pane-cams #hdash-cams > [data-key="alarm:alarm_control_panel.house_alarm"] hp-device-tile button.tap',
        )
        .click();
      await house.root().locator('hp-alarm-sheet [data-action="home"]').click();
      await expect(house.root().locator('hp-alarm-sheet hp-dialog[data-ask="alarm"] .keypad')).toBeVisible();
      await scan(house, 'security.alarm (keypad)');
      await house.page.keyboard.press('Escape');
    });

    test('the batteries’ list has no serious or critical finding', async ({house}) => {
      await openTab(house, 'home');
      await house.root().locator('hp-devices-home hp-battery-tiles hp-device-tile button.tap').click();
      await scanDialog(house, 'devices.battery', 'hp-battery-sheet hp-sheet .sheet');
    });

    test.describe('with charging sessions', () => {
      test.use({
        houseOpts: {
          cfg: FULL_CFG,
          lang,
          charges: {
            id: 'sensor.charger_power',
            runs: Array.from({length: 12}, (_, i) => ({hoursAgo: 20 + 12 * i, hours: 3, kw: 7.2})),
          },
        },
      });

      test('the charging history sheet has no serious or critical finding', async ({house}) => {
        await openTab(house, 'car');
        await house.root().locator('#pane-car hp-car-item[data-key="car:history"] button.tap').click();
        await expect(house.root().locator('hp-car-sessions')).toBeVisible();
        await scanDialog(house, 'car.history', 'hp-car-pane hp-sheet.history .sheet');
      });
    });

    test.describe('with a tariff', () => {
      test.use({houseOpts: {cfg: {...FULL_CFG, review: {tariff: {price: 0.1}}}, lang}});

      test('the Review’s Costs sheet has no serious or critical finding', async ({house}) => {
        await openTab(house, 'review');
        await house.root().locator('hp-review-item[data-key="review:costs"] button.tap').click();
        await expect(house.root().locator('hp-review-pane hp-sheet .sheet')).toBeVisible();
        await scanDialog(house, 'review.costs', 'hp-review-pane hp-sheet .sheet');
      });
    });

    test.describe('with an AI Task', () => {
      test.use({houseOpts: {cfg: ASK_CFG, lang, longRecorder: true}});

      test('the Review’s summary sheet has no serious or critical finding', async ({house}) => {
        await openTab(house, 'review');
        await house.root().locator('hp-review-item[data-key="review:summary"] .summary-foot button').first().click();
        await expect(house.root().locator('hp-review-pane hp-sheet .sheet')).toBeVisible();
        await scanDialog(house, 'review.summary', 'hp-review-pane hp-sheet .sheet');
      });
    });

    test.describe('with a heat pump', () => {
      test.use({houseOpts: {cfg: {...FULL_CFG, review: {heat_pump: {energy: 'sensor.heater_energy'}}}, lang}});

      test('the Review’s Heat pump sheet has no serious or critical finding', async ({house}) => {
        await openTab(house, 'review');
        await house.root().locator('hp-review-item[data-key="review:heat-pump"] button.tap').click();
        await expect(house.root().locator('hp-review-pane hp-sheet .sheet')).toBeVisible();
        await scanDialog(house, 'review.heatPump', 'hp-review-pane hp-sheet .sheet');
      });
    });

    test.describe('with solar panels, a battery, water, gas and a figure of its own', () => {
      test.use({
        houseOpts: {
          cfg: {
            ...FULL_CFG,
            review: {
              figures: [{name: 'Sunny spells', statistic: 'sensor.review_solar_power', how: 'runs', threshold: 2}],
            },
          },
          lang,
          longRecorder: true,
          energyPrefs: SOLAR_BATTERY_PREFS,
        },
      });

      test('the Review’s figure sheet has no serious or critical finding', async ({house}) => {
        await openTab(house, 'review');
        await house.root().locator('hp-review-item[data-key="review:figure:0"] button.tap').click();
        await expect(house.root().locator('hp-review-pane hp-sheet .sheet')).toBeVisible();
        await scanDialog(house, 'review.figure', 'hp-review-pane hp-sheet .sheet');
      });

      test('the Review’s Solar sheet has no serious or critical finding', async ({house}) => {
        await openTab(house, 'review');
        await house.root().locator('hp-review-item[data-key="review:solar"] button.tap').click();
        await expect(house.root().locator('hp-review-pane hp-sheet .sheet')).toBeVisible();
        await scanDialog(house, 'review.solar', 'hp-review-pane hp-sheet .sheet');
      });

      test('the Review’s Battery sheet has no serious or critical finding', async ({house}) => {
        await openTab(house, 'review');
        await house.root().locator('hp-review-item[data-key="review:battery"] button.tap').click();
        await expect(house.root().locator('hp-review-pane hp-sheet .sheet')).toBeVisible();
        await scanDialog(house, 'review.battery', 'hp-review-pane hp-sheet .sheet');
      });

      test('the Review’s Water sheet has no serious or critical finding', async ({house}) => {
        await openTab(house, 'review');
        await house.root().locator('hp-review-item[data-key="review:water"] button.tap').click();
        await expect(house.root().locator('hp-review-pane hp-sheet .sheet')).toBeVisible();
        await scanDialog(house, 'review.water', 'hp-review-pane hp-sheet .sheet');
      });

      test('the Review’s Gas sheet has no serious or critical finding', async ({house}) => {
        await openTab(house, 'review');
        await house.root().locator('hp-review-item[data-key="review:gas"] button.tap').click();
        await expect(house.root().locator('hp-review-pane hp-sheet .sheet')).toBeVisible();
        await scanDialog(house, 'review.gas', 'hp-review-pane hp-sheet .sheet');
      });
    });

    test('the More page has no serious or critical finding', async ({house}) => {
      await morePage(house);
    });

    test('the library has no serious or critical finding', async ({house}) => {
      await librarySheet(house);
    });
  });
}

// Arranging a page (spec 40, ticket C17): edit mode draws what no other state has (a wobbling item that is one stop of the keyboard with its name, an overlay of buttons over each, the edit bar and the library), in
// both designs and both languages. Each page is entered as a person who cannot hold a finger enters it, from the Settings popup, and axe reads it with the controls up. A custom page
// (#702) has its own state below.
/** edit mode on the page that shows, entered from the Settings popup, waiting for the edit bar */
const arrangeThisPage = async (house: House) => {
  await house.root().locator('#gear').click();
  await house.root().locator('[data-edit]').click();
  await expect(house.root().locator('.editbar:not([hidden])')).toBeVisible();
};

// every module of the Settings popup under Material too (spec 41, D17), in both languages: its own colours and controls
for (const lang of ['en', 'fr'] as const)
  test.describe(`the settings popup under Material, ${lang}`, () => {
    test.use({houseOpts: {cfg: FULL_CFG, lang, design: 'material'}});

    test('has no serious or critical finding', async ({house}) => {
      await settingsPopup(house);
    });
  });

for (const design of ['apple', 'material'] as const) {
  for (const lang of ['en', 'fr'] as const) {
    test.describe(`arranging a page, ${design}, ${lang}`, () => {
      test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON, lang, design}});

      test('Home in edit mode has no serious or critical finding', async ({house}) => {
        await house.tab('home');
        await arrangeThisPage(house);
        await scan(house, `Home in edit mode (${design})`);
      });

      test('a room view in edit mode has no serious or critical finding', async ({house}) => {
        await openRoom(house, 'office');
        await arrangeThisPage(house);
        await scan(house, `a room view in edit mode (${design})`);
      });

      test('the Lights tab in edit mode has no serious or critical finding', async ({house}) => {
        await house.tab('lights');
        await arrangeThisPage(house);
        await scan(house, `the Lights tab in edit mode (${design})`);
      });

      test('the library has no serious or critical finding', async ({house}) => {
        await house.tab('home');
        await arrangeThisPage(house);
        await house.root().locator('.editadd').click();
        await scanDialog(house, 'shell.library', 'hp-library-sheet .sheet', design);
      });
    });
  }
}

// The controls of edit mode sit over the cards of a page, so the dark theme is a state of their own, as it is for every tab.
for (const design of ['apple', 'material'] as const) {
  test.describe(`arranging a page, ${design}, in the dark`, () => {
    test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON, theme: 'dark', design}});

    test('Home in edit mode and the library have no serious or critical finding', async ({house}) => {
      await house.tab('home');
      await arrangeThisPage(house);
      await scan(house, `Home in edit mode (${design}, dark)`);
      await house.root().locator('.editadd').click();
      await scanDialog(house, 'shell.library', 'hp-library-sheet .sheet', `${design}, dark`);
    });

    // the room view's Back button and heading are drawn over a room's own surface, which is where Material's colours first failed on a phone
    test('a room view in edit mode has no serious or critical finding', async ({house}) => {
      await openRoom(house, 'office');
      await arrangeThisPage(house);
      await scan(house, `a room view in edit mode (${design}, dark)`);
    });
  });
}

// A custom page (spec 40, ticket C14, #702) is a page of the dock the house made: edit mode draws it as any page, with the dock's + button beside it. A page saved in the system data is a button of the dock,
// `.rtab[data-tab="page:<id>"]`; on a phone it is in the More page.
for (const design of ['apple', 'material'] as const) {
  test.describe(`arranging a custom page, ${design}`, () => {
    test.use({
      houseOpts: {
        cfg: FULL_CFG,
        time: AFTERNOON,
        design,
        sysdata: {
          home_panel: {
            pages: [{id: 'wall1', name: 'Kitchen wall', icon: 'sofa'}],
            layouts: {'page:wall1': {tablet: {items: [{key: 'card:people', size: 'w'}], hidden: []}}},
          },
        },
      },
    });

    test('a custom page in edit mode has no serious or critical finding', async ({house}) => {
      const dockButton = house.root().locator('.rtab[data-tab="page:wall1"]');
      const inMore = house.root().locator('#morelist hp-stat-tile[key="page:wall1"] button');
      if (isPhone(house)) await house.root().locator('#moretab').click();
      await (isPhone(house) ? inMore : dockButton).click();
      await expect(house.root().locator('#pane-page')).toBeVisible();
      await arrangeThisPage(house);
      await scan(house, `a custom page in edit mode (${design})`);
    });
  });
}

// The Morning brief (spec 34) is no tab either: the first touch that wakes a tablet's idle clock in the morning opens it, so the page's clock starts at 7:10 and moves.
for (const lang of ['en', 'fr'] as const) {
  test.describe(`the Morning brief, ${lang}`, () => {
    test.use({houseOpts: {cfg: {...FULL_CFG, names: KEEP_ENGLISH_NAMES}, lang, time: '2026-11-07T07:10:00-05:00'}});
    test.beforeEach(tabletOnly);

    test('the brief has no serious or critical finding', async ({house}) => {
      await goIdle(house);
      await house
        .root()
        .locator('#idle')
        .click({position: {x: 10, y: 10}});
      await expect(house.root().locator('#idle')).toBeHidden();
      await expect(house.root().locator('hp-brief-sheet li.arow').first()).toBeVisible();
      await scanDialog(house, 'brief.sheet', 'hp-brief-sheet hp-sheet .sheet', lang);
    });
  });
}

// What's new (spec 42, Install 16) is no tab either: after an update, the first quiet moment on Home opens it, so the person's user data says they last saw the release before the running one.
for (const lang of ['en', 'fr'] as const) {
  test.describe(`What's new, ${lang}`, () => {
    test.use({
      houseOpts: {cfg: {...FULL_CFG, names: KEEP_ENGLISH_NAMES}, lang, time: AFTERNOON, userdata: seen(BEHIND)},
    });

    test('the sheet has no serious or critical finding', async ({house}) => {
      await expect(house.root().locator('hp-whats-new li').first()).toBeVisible();
      await scanDialog(house, 'whatsNew.sheet', 'hp-whats-new hp-sheet .sheet', lang);
    });
  });
}

// The tour (spec 42, Install 15) is no tab and no sheet: a modal dialog over Home, once the person's user data has no `tour`; axe scans a step of it, then Escape skips it.
for (const lang of ['en', 'fr'] as const) {
  test.describe(`the tour, ${lang}`, () => {
    test.use({houseOpts: {cfg: {...FULL_CFG, names: KEEP_ENGLISH_NAMES}, lang, time: AFTERNOON, tour: true}});

    test('a step has no serious or critical finding', async ({house}) => {
      await expectTour(house);
      await scan(house, `tour.step (${lang})`);
      await house.page.keyboard.press('Escape');
      await expect(tourDialog(house)).toBeHidden();
    });
  });
}

// The Ask sheet is not a tab of the registry: the header's button opens it in a house with an `ask` block, which the full house has not, so it has its own describe.
for (const lang of ['en', 'fr'] as const) {
  test.describe(`house with the Ask sheet, ${lang}`, () => {
    test.use({
      houseOpts: {cfg: {...ASK_CFG, names: KEEP_ENGLISH_NAMES}, lang, aiTask: AI_TASK, time: AFTERNOON},
    });

    test('the Ask sheet, idle and answered, has no serious or critical finding', async ({house}) => {
      await withAsk(house);
      await openAsk(house);
      await expect(askField(house)).toBeVisible();
      await scan(house, `ask.sheet (idle, ${lang})`);
      await sendQuestion(house, lang === 'fr' ? QUESTION_FR : QUESTION);
      await expect(house.root().locator('hp-ask-sheet #ask-summary')).toBeVisible();
      await chartDrawn(house);
      await scanDialog(house, 'ask.sheet', 'hp-ask-sheet hp-sheet .sheet', `answered, ${lang}`);
    });

    test('the Ask sheet with a list of moments, and with none, has no serious or critical finding', async ({house}) => {
      await withAsk(house);
      await openAsk(house);
      await sendQuestion(house, lang === 'fr' ? QUESTION_DOOR_FR : QUESTION_DOOR);
      await expect(house.root().locator('hp-ask-sheet #ask-moments')).toBeVisible();
      await scanDialog(house, 'ask.sheet', 'hp-ask-sheet hp-sheet .sheet', `moments, ${lang}`);
      // the scan of a dialog leaves it closed
      await openAsk(house);
      await sendQuestion(house, lang === 'fr' ? QUESTION_DOOR_NONE_FR : QUESTION_DOOR_NONE);
      await expect(house.root().locator('hp-ask-sheet #ask-moments')).toHaveCount(0);
      await expect(house.root().locator('hp-ask-sheet #ask-summary')).toBeVisible();
      await scanDialog(house, 'ask.sheet', 'hp-ask-sheet hp-sheet .sheet', `no moments, ${lang}`);
    });

    test("the Ask sheet opened on a room by Climate's Ask about, and the room's sheet with its button, have no serious or critical finding", async ({
      house,
    }) => {
      await withAsk(house);
      await house.tab('climate');
      await house
        .root()
        .locator('#pane-climate hp-dashboard-pane hp-device-tile[data-key="bedroom"] button.tap')
        .click({position: {x: 16, y: 16}});
      const ask = house.root().locator('#pane-climate hp-climate-pane hp-sheet hp-ask-about button');
      await expect(ask).toBeVisible();
      await scan(house, `climate.detail with Ask about (${lang})`);
      await ask.click();
      await expect(house.root().locator('hp-ask-sheet #ask-scope')).toBeVisible();
      await expect(house.root().locator('hp-ask-sheet #ask-summary')).toBeVisible();
      await scanDialog(house, 'ask.sheet', 'hp-ask-sheet hp-sheet .sheet', `scoped, ${lang}`);
    });
  });
}

// The Ask sheet's total: the figure and its bars, over the house with its energy meters named.
for (const lang of ['en', 'fr'] as const) {
  test.describe(`house with the Ask sheet's total, ${lang}`, () => {
    test.use({
      houseOpts: {cfg: {...TOTAL_CFG, names: KEEP_ENGLISH_NAMES}, lang, aiTask: AI_TASK, time: AFTERNOON},
    });

    test('the Ask sheet with a total has no serious or critical finding', async ({house}) => {
      await withAsk(house);
      await openAsk(house);
      await sendQuestion(house, lang === 'fr' ? QUESTION_TOTAL_FR : QUESTION_TOTAL);
      await expect(house.root().locator('hp-ask-sheet #ask-total')).toBeVisible();
      await chartDrawn(house);
      await scanDialog(house, 'ask.sheet', 'hp-ask-sheet hp-sheet .sheet', `total, ${lang}`);
    });

    test('the Ask sheet with a comparison has no serious or critical finding', async ({house}) => {
      await withAsk(house);
      await openAsk(house);
      await sendQuestion(house, lang === 'fr' ? QUESTION_COMPARE_FR : QUESTION_COMPARE);
      await expect(house.root().locator('hp-ask-sheet #ask-second')).toBeVisible();
      await chartDrawn(house);
      await scanDialog(house, 'ask.sheet', 'hp-ask-sheet hp-sheet .sheet', `comparison, ${lang}`);
    });
  });
}

// The glass recipe (ADR 0042) makes the content layer translucent, so what the text sits on depends on the theme and on the person's own settings:
// every shown tab in the dark theme, and with More Contrast on, where the surfaces are solid.
test.describe('full house, dark', () => {
  test.use({houseOpts: {cfg: FULL_CFG, theme: 'dark'}});

  test('no serious or critical finding on any shown tab, in the dark', async ({house}) => {
    // a scan of every tab, the Review's year of statistics among them, outgrows one test's 30 s on a busy runner
    test.slow();
    await everyTab(house);
  });
});

test.describe('full house, More Contrast', () => {
  for (const theme of ['light', 'dark'] as const) {
    test.describe(theme, () => {
      test.use({houseOpts: {cfg: FULL_CFG, theme}});

      test('no serious or critical finding on any shown tab, with More Contrast', async ({house}) => {
        // a scan of every tab, the Review's year of statistics among them, outgrows one test's 30 s on a busy runner
        test.slow();
        await house.page.emulateMedia({contrast: 'more'});
        await everyTab(house);
      });
    });
  }
});

test.describe('bare house', () => {
  test.use({houseOpts: {house: 'bare'}});

  test('every shown tab has no serious or critical finding', async ({house}) => {
    await everyTab(house);
  });

  test('the settings popup has no serious or critical finding', async ({house}) => {
    await settingsPopup(house);
  });

  test('the More page has no serious or critical finding', async ({house}) => {
    await morePage(house);
  });
});

/**
 * Waits until the page has stopped growing buttons. The panes draw in steps (their chunks arrive, then their layout, which is held hidden for up to half a second, `data-unsettled`, then the stack and the tiles
 * as each reports), and a hidden button is out of the Tab order: a Tab and a Shift+Tab pressed in the middle of it meet a different next stop each. Chromium's page is done before the first key; WebKit's, slower to
 * load, is not (#1001). So the walk waits for what a Tab can reach to have stayed the same for as long as the longest pause between two of the steps (0.4 s at the most on a CI runner, so 0.9 s here).
 */
const tabOrderSettled = async (house: House) => {
  await house.page.waitForLoadState('networkidle');
  await expect(house.root().locator('[data-unsettled]')).toHaveCount(0);
  await house.page.evaluate(
    () =>
      new Promise<void>(resolve => {
        const reachable = () => {
          const found: string[] = [];
          const visit = (root: ParentNode) => {
            for (const el of root.querySelectorAll<HTMLElement>('*')) {
              if (el.shadowRoot) visit(el.shadowRoot);
              if (!el.matches('button, a[href], input, select, textarea, [tabindex]')) continue;
              if (el.getAttribute('tabindex') === '-1' || el.matches(':disabled')) continue;
              if (el.checkVisibility({checkVisibilityCSS: true}))
                found.push(`${el.localName}#${el.id}.${el.className}`);
            }
          };
          visit(document);
          return found.join('|');
        };
        let last = reachable();
        let since = performance.now();
        const frame = () => {
          const now = reachable();
          if (now !== last) [last, since] = [now, performance.now()];
          if (performance.now() - since >= 900) resolve();
          else requestAnimationFrame(frame);
        };
        requestAnimationFrame(frame);
      }),
  );
};

// The section tabs are a WAI-ARIA tabs widget (#493): one tab stop (the selected tab's), the arrow keys, Home and End move focus and wrap, Enter selects, and each
// tab names its pane (aria-controls) while the pane names its tab (role tabpanel, aria-labelledby). The dock (the tablet's and the phone's), Material's rail and
// Material's bar share the markup, so one walk serves all four.
const walkTabs = async (house: House, next: string, previous: string, orientation: 'horizontal' | 'vertical') => {
  await tabOrderSettled(house);
  await expect(house.root().locator('#rail [role="tablist"]')).toHaveAttribute('aria-orientation', orientation);
  const tabs = house.root().locator('#rail .rtab:visible');
  const names = await tabs.evaluateAll(l => l.map(e => e.id));
  expect(names.length).toBeGreaterThan(2);
  const focused = () => house.root().locator('#rail .rtab:focus');
  const at = async () => focused().getAttribute('id');
  // one tab stop: the selected tab holds it, every other tab on screen is out of the Tab order
  await expect(house.root().locator('#rail .rtab[tabindex="0"]')).toHaveCount(1);
  await expect(house.root().locator('#rail .rtab[tabindex="0"]')).toHaveAttribute('aria-selected', 'true');
  await expect(house.root().locator('#rail .rtab:visible:not([tabindex="0"])')).toHaveCount(names.length - 1);
  await house.root().locator('#rail .rtab[tabindex="0"]').focus();
  const first = names.indexOf((await at())!);
  // Tab leaves the list at once
  await house.page.keyboard.press('Tab');
  expect(await focused().count()).toBe(0);
  await house.page.keyboard.press('Shift+Tab');
  expect(await at()).toBe(names[first]);
  // the next key walks every tab on screen in order and wraps; the previous key goes back
  const seen: (string | null)[] = [];
  for (let i = 1; i <= names.length; i++) {
    await house.page.keyboard.press(next);
    seen.push(await at());
  }
  expect(seen).toEqual(names.map((_, i) => names[(first + 1 + i) % names.length]));
  await house.page.keyboard.press(previous);
  expect(await at()).toBe(names[(first - 1 + names.length) % names.length]);
  await house.page.keyboard.press('Home');
  expect(await at()).toBe(names[0]);
  await house.page.keyboard.press('End');
  expect(await at()).toBe(names.at(-1));
  // focus moving selected nothing
  await expect(house.root().locator('#rail .rtab[aria-selected="true"]:visible')).toHaveCount(1);
};

/** each tab on screen that has a pane names it, and the pane names the tab back */
const wiredToPanes = async (house: House) => {
  const pairs = await house
    .root()
    .locator('#rail .rtab[aria-controls]:visible')
    .evaluateAll(l => l.map(e => [e.id, e.getAttribute('aria-controls')]));
  expect(pairs.length).toBeGreaterThan(3);
  for (const [tab, pane] of pairs) {
    await expect(house.root().locator(`#${pane}`)).toHaveAttribute('role', 'tabpanel');
    // the room view is one pane for every room and is named by the room (its aria-label), so the pane keeps its own name
    if (pane === 'pane-room') await expect(house.root().locator(`#${pane}`)).toHaveAttribute('aria-label', /\S/);
    else await expect(house.root().locator(`#${pane}`)).toHaveAttribute('aria-labelledby', tab!);
  }
};

const enterSelects = async (house: House, key: string) => {
  const target = house.root().locator(`#rail .rtab[data-tab="${key}"]`);
  await target.focus();
  await house.page.keyboard.press('Enter');
  await expect(target).toHaveAttribute('aria-selected', 'true');
  await expect(target).toHaveAttribute('tabindex', '0');
  await expect(house.root().locator(`#pane-${key}`)).toBeVisible();
};

test.describe('the section tabs keyboard pattern', () => {
  test.describe('Liquid Glass dock', () => {
    test.use({houseOpts: {cfg: FULL_CFG}});

    test('the tablet’s dock: one tab stop, Left and Right, Home and End, Enter selects, panes are wired', async ({
      house,
    }) => {
      tabletOnly();
      await walkTabs(house, 'ArrowRight', 'ArrowLeft', 'horizontal');
      await wiredToPanes(house);
      await enterSelects(house, 'lights');
      // the dock scrolls past eight buttons: a walk to the ninth, and to More, brings each into the pill
      await house.root().locator('#rail [data-tab="auto"]').focus();
      const [button, pill] = [
        await house.root().locator('#rail [data-tab="auto"]').boundingBox(),
        await house.root().locator('#rail').boundingBox(),
      ];
      expect(button!.x + button!.width).toBeLessThanOrEqual(pill!.x + pill!.width);
    });

    test('More is a tab that shows its page, and is the walk’s last stop', async ({house}) => {
      tabletOnly();
      const entry = house.root().locator('#rail #moretab');
      await expect(entry).not.toHaveAttribute('aria-haspopup');
      await expect(entry).not.toHaveAttribute('aria-controls', /./);
      await house.root().locator('#rail .rtab[tabindex="0"]').focus();
      await house.page.keyboard.press('End');
      await expect(entry).toBeFocused();
      await house.page.keyboard.press('Enter');
      await expect(house.root().locator('#pane-more')).toBeVisible();
      await expect(entry).toHaveAttribute('aria-selected', 'true');
      await expect(entry).toHaveAttribute('aria-controls', 'pane-more');
      await wiredToPanes(house);
    });

    test('More names the room pane while a room shows, and no pane when neither shows', async ({house}) => {
      tabletOnly();
      const entry = house.root().locator('#rail #moretab');
      await expect(entry).not.toHaveAttribute('aria-controls', /./);
      await openRoom(house, 'office');
      await expect(entry).toHaveAttribute('aria-selected', 'true');
      await expect(entry).toHaveAttribute('aria-controls', 'pane-room');
      await wiredToPanes(house);
    });

    test('Up and Down are no keys of the dock: they move nothing', async ({house}) => {
      tabletOnly();
      const stop = house.root().locator('#rail .rtab[tabindex="0"]');
      await stop.focus();
      for (const key of ['ArrowDown', 'ArrowUp']) {
        await house.page.keyboard.press(key);
        await expect(stop).toBeFocused();
      }
    });

    test('a key with Alt, Ctrl or Cmd is left to the browser', async ({house}) => {
      tabletOnly();
      const stop = house.root().locator('#rail .rtab[tabindex="0"]');
      await stop.focus();
      for (const mod of ['Alt', 'Control', 'Meta']) await house.page.keyboard.press(`${mod}+ArrowRight`);
      await expect(stop).toBeFocused();
    });

    test("a pane behind another tab's sheet is no tab panel", async ({house}) => {
      phoneOnly(); // Home's Air tile opens Air's detail as a sheet, the Air pane staying in the page behind it
      await house.tab('home');
      await expect(house.root().locator('#pane-air')).toHaveAttribute('role', 'tabpanel');
      await house.root().locator('[data-opens="air.detail"]').first().click();
      await expect(house.root().locator('#pane-air.behind')).toHaveCount(1);
      await expect(house.root().locator('#pane-air')).not.toHaveAttribute('role', /./);
      await expect(house.root().locator('#pane-air')).not.toHaveAttribute('aria-labelledby', /./);
    });

    test('the bar on the phone: More holds the tab stop while a tab under it is open', async ({house}) => {
      phoneOnly();
      await walkTabs(house, 'ArrowRight', 'ArrowLeft', 'horizontal');
      await openTab(house, 'weather'); // under More
      await expect(house.root().locator('#rail #moretab')).toHaveAttribute('aria-selected', 'true');
      await expect(house.root().locator('#rail .rtab[tabindex="0"]')).toHaveAttribute('id', 'moretab');
      await house.root().locator('#moretab').focus();
      await house.page.keyboard.press('Enter');
      await expect(house.root().locator('#pane-more')).toBeVisible();
    });
  });

  test.describe('Material rail and bar', () => {
    test.use({houseOpts: {cfg: FULL_CFG, design: 'material'}});

    test('the rail on the tablet', async ({house}) => {
      tabletOnly();
      await walkTabs(house, 'ArrowDown', 'ArrowUp', 'vertical');
      await wiredToPanes(house);
      await enterSelects(house, 'lights');
    });

    test('Left and Right are no keys of the rail: they move nothing', async ({house}) => {
      tabletOnly();
      const stop = house.root().locator('#rail .rtab[tabindex="0"]');
      await stop.focus();
      for (const key of ['ArrowRight', 'ArrowLeft']) {
        await house.page.keyboard.press(key);
        await expect(stop).toBeFocused();
      }
    });

    test('the bar on the phone: Left and Right, with More in the set', async ({house}) => {
      phoneOnly();
      await walkTabs(house, 'ArrowRight', 'ArrowLeft', 'horizontal');
      await house.page.keyboard.press('End');
      await expect(house.root().locator('#rail #moretab')).toBeFocused();
      await wiredToPanes(house);
      await enterSelects(house, 'lights');
    });
  });

  test.describe('bare house', () => {
    test.use({houseOpts: {house: 'bare'}});

    test('a tab the house does not show is passed over', async ({house}) => {
      await walkTabs(house, 'ArrowRight', 'ArrowLeft', 'horizontal');
    });
  });
});

// the Québec grid has a tab only in a house with the package's sensors (spec 55): its own house, the clock at the feeds' end, the page and its chart sheet
test.describe('the Québec grid house', () => {
  test.use({houseOpts: {house: 'quebec-grid', time: '2026-12-13T23:20:00-05:00', frozen: true}});

  test('the Québec grid page has no serious or critical finding', async ({house}) => {
    await openTab(house, 'quebec');
    await expect(
      house.root().locator('#pane-quebec hp-quebec-item[data-key="quebec:day"] svg[role="img"]'),
    ).toBeVisible();
    await scan(house, 'quebec');
  });

  test('the Québec grid chart sheet has no serious or critical finding', async ({house}) => {
    await openTab(house, 'quebec');
    await house.root().locator('#pane-quebec hp-quebec-item[data-key="quebec:mix"] button.qg-tap').click();
    await expect(house.root().locator('hp-quebec-pane hp-quebec-chart svg[role="img"]')).toBeVisible();
    await scanDialog(house, 'quebec.chart', 'hp-quebec-pane hp-sheet .sheet');
  });
});
