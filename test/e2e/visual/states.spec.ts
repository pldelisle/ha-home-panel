// One screenshot per state a person sees most, beyond the tabs (spec 02, "The matrix": the state rows): the idle clock with its
// stack card, the light sheet, the live-activity popup, the settings popup, the Status checks, the phone's More page, and the
// phone's Media tab (which More lists, so the tabs' matrix never opens it) with the sheets its tiles open.
// Baselines live in test/e2e/__screenshots__/visual/states.spec.ts/ and are recorded only inside the Playwright image (Docker or
// `container`: npm run test:visual:update); a difference is either fixed or approved by updating them in the same pull request.
import {test, expect, fontsLoaded, isPhone, IDLE_AFTER_MS, type House} from '../fixtures';
import {AFTERNOON, FULL_CFG, KEEP_ENGLISH_NAMES, VIEWPORTS} from '../houses';
import {openOfficeSheet} from '../lights';
import {NIGHT, goIdle, pressSleepNow} from '../idle';
import {pill, stopCharging, openFrontDoor, openPopup} from '../live';
import {openSubmenu} from '../settings-controls';
import {openRoom} from '../rooms-nav';
import {settled} from './settle';

// every screenshot shows the bundled Manrope, never the fallback it swaps from (font-display: swap)
test.beforeEach(({house}) => fontsLoaded(house));

// Every shot is exact (ADR 0004). The room views' and the light sheet's flakes (#521, #553, #118) were the page still settling under the
// glass, or Chromium's partial raster (#505): `settled` waits for the page to be at rest, and the visual project runs without partial raster.

// The idle clock draws two things that differ between runs, and neither is a tolerance question:
// - the time: it reads "now", so Date cannot be frozen (`frozen` would show 11:30 pm after five minutes). The test stops the clock
//   a minute on from the load and lets goIdle move it five minutes on, on a phone too, so the time (and the card the stack turns
//   to: the first one, on both viewports) is the same on every run.
// - the position: the idle screen nudges the whole block on every tick so the screen never rests on the same pixels (src/shell/drift.ts,
//   seeded from Math.random when the panel goes idle). Its first place is no nudge at all, whatever the seed; the test still pins
//   Math.random to its middle, before the idle clock starts, so the seed is the same on every run. idle.spec.ts covers the drift.
async function idleClock(house: House) {
  await house.page.evaluate(() => {
    Math.random = () => 0.5;
  });
  await house.clock.pauseAt(new Date(Date.parse(NIGHT) + 60_000));
  await goIdle(house);
}

// The Now Playing scene (spec 47), pinned as the idle clock is (the clock paused a minute on, the drift's seed fixed), waiting for the scene and not the
// stack card, and for the scene's fades to end.
const SPEAKER = 'media_player.living_room_speaker';
const COVER =
  'data:image/svg+xml,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><rect width="64" height="64" fill="#e2683c"/><rect y="32" width="64" height="32" fill="#2b4c7e"/></svg>',
  );
async function nowPlayingScene(house: House) {
  await house.page.evaluate(() => {
    Math.random = () => 0.5;
  });
  await house.clock.pauseAt(new Date(Date.parse(NIGHT) + 60_000));
  await house.clock.fastForward(IDLE_AFTER_MS + 1_000);
  if (isPhone(house)) await pressSleepNow(house);
  await expect(house.root().locator('#inp')).toBeVisible();
  await settled(house, {paused: true});
}

// The phone's Media tab, through More, with its two tiles drawn: the television's and the living room speaker's. A tile is found by
// the name it shows, which says nothing of who draws it.
async function openMedia(house: House) {
  await house.root().locator('#moretab').click();
  await house.root().locator('#morelist hp-stat-tile[key="media"] button').click();
  await expect(mediaTile(house, 'Samsung TV')).toBeVisible();
  await expect(mediaTile(house, 'Living room')).toBeVisible();
}
const mediaTile = (house: House, name: string) =>
  house.root().locator('#pane-media').getByText(name, {exact: true}).filter({visible: true});

// a tap on a tile, away from its switch or play button (its `.tap` button, named for the player), opens its sheet, titled with the player's name
async function openMediaSheet(house: House, key: string, dialog: string) {
  await openMedia(house);
  await house.root().locator(`#pane-media [data-key="${key}"]:visible button.tap`).click();
  await expect(house.root().getByRole('dialog', {name: dialog})).toBeVisible();
}

for (const viewport of ['tablet', 'phone'] as const) {
  test.describe(viewport, () => {
    test.use({viewport: VIEWPORTS[viewport]});

    for (const theme of ['light', 'dark'] as const) {
      test.describe(theme, () => {
        test.describe('idle clock', () => {
          test.use({houseOpts: {cfg: FULL_CFG, theme, time: NIGHT}});
          test('with a stack card', async ({house}) => {
            await idleClock(house);
            await expect(house.page).toHaveScreenshot(`idle-stack-${viewport}-${theme}-en.png`);
          });

          // This screen's other two ways of being asleep (spec 41, D12), a tablet's: the panel under a veil at 70%, and black
          if (viewport === 'tablet')
            for (const asleep of ['dim', 'black'] as const)
              test(`asleep ${asleep}`, async ({house}) => {
                await house.page.evaluate(mode => localStorage.setItem('home-panel-asleep', mode), asleep);
                await house.clock.pauseAt(new Date(Date.parse(NIGHT) + 60_000));
                await house.clock.fastForward(IDLE_AFTER_MS + 1_000);
                await expect(house.root().locator(`#idle.${asleep}`)).toBeVisible();
                // the clock is paused, and so is requestAnimationFrame: settled runs its two frames on that clock (settle.ts)
                await settled(house, {paused: true});
                await expect(house.page).toHaveScreenshot(`asleep-${asleep}-${viewport}-${theme}-en.png`);
              });
        });

        // StandBy (spec 46): the same idle clock with the house's Night mode on, set before the panel goes idle so no fade is caught. Every pixel is a shade
        // of one red on black, the stack card's too, in the light theme as in the dark.
        test.describe('StandBy', () => {
          test.use({houseOpts: {cfg: FULL_CFG, theme, time: NIGHT}});
          test('with a stack card', async ({house}) => {
            await house.setState('input_boolean.night_mode', {state: 'on'});
            await idleClock(house);
            await expect(house.page).toHaveScreenshot(`idle-standby-${viewport}-${theme}-en.png`);
          });
        });

        // Now Playing (spec 47): the same night with This screen's switch on, so the playing speaker takes the idle screen: its cover (a `data:` image, so
        // nothing is fetched and the pixels are the same on every run), the title, the artist and the room, with the brief clock.
        test.describe('now playing', () => {
          test.use({houseOpts: {cfg: FULL_CFG, theme, time: NIGHT, nowPlaying: true}});
          test('with a cover', async ({house}) => {
            await house.setState(SPEAKER, {attributes: {entity_picture: COVER}});
            await nowPlayingScene(house);
            await expect(house.page).toHaveScreenshot(`idle-playing-${viewport}-${theme}-en.png`);
          });
          if (viewport === 'tablet' && theme === 'dark')
            test('with no cover', async ({house}) => {
              await nowPlayingScene(house);
              await expect(house.page).toHaveScreenshot(`idle-playing-nocover-${viewport}-${theme}-en.png`);
            });
          // a door left open ten minutes: its card, the one that needs attention, under the brief clock
          if (viewport === 'tablet' && theme === 'dark')
            test('with a door left open', async ({house}) => {
              await house.setState(SPEAKER, {attributes: {entity_picture: COVER}});
              await house.setStateSince('binary_sensor.front_door', {state: 'on'}, 10 * 60_000);
              await nowPlayingScene(house);
              await expect(house.root().locator('#istk .sc[data-k="door"]')).toBeVisible();
              await settled(house, {paused: true});
              await expect(house.page).toHaveScreenshot(`idle-playing-alert-${viewport}-${theme}-en.png`);
            });
        });

        test.describe('full house', () => {
          test.use({houseOpts: {cfg: FULL_CFG, theme, time: AFTERNOON, frozen: true}});

          test('light sheet', async ({house}) => {
            await openOfficeSheet(house);
            // the tile's press shrink and hover were still easing back under the sheet's glass in a run under load (#118)
            await settled(house);
            await expect(house.page).toHaveScreenshot(`light-sheet-${viewport}-${theme}-en.png`);
          });

          test('live-activity popup', async ({house}) => {
            await openPopup(house);
            await expect(house.page).toHaveScreenshot(`live-popup-${viewport}-${theme}-en.png`);
          });

          // the Lights bar's key once every light is off: Back on (spec 51); the new baselines of the lights key
          if (theme === 'light')
            test('lights key Back on', async ({house}) => {
              await house.tab('lights');
              for (const id of [
                'light.office_1',
                'light.kitchen_island_1',
                'light.kitchen_island_2',
                'light.kitchen_island',
                'light.living_room_1',
              ])
                await house.setState(id, {state: 'off'});
              await expect(house.root().locator('hp-lights-key button[data-l="backon"]')).toBeVisible();
              await settled(house);
              await expect(house.page).toHaveScreenshot(`lights-back-on-${viewport}-light-en.png`);
            });

          // spec 51: a scene tile's dots (what its lights did when it last ran) and the ring of the scene used last
          if (viewport === 'tablet')
            test('scenes look', async ({house}) => {
              await house.setState('scene.dinner', {
                attributes: {friendly_name: 'Dinner', entity_id: ['light.living_room_1', 'light.office_1']},
              });
              await house.setState('scene.movie_night', {
                state: new Date(Date.parse(AFTERNOON) - 3600e3).toISOString(),
              });
              await house.tab('media');
              // the Media pane's row: Home's own scenes row holds the same tiles, hidden on this tab
              await expect(house.root().locator('#pane-media hp-scene-tiles .look i').first()).toBeVisible();
              await settled(house);
              await expect(house.page).toHaveScreenshot(`scenes-look-tablet-${theme}-en.png`);
            });

          // the phone's More list: the sections the bar does not hold, a word under each (spec 14, the More page, ADR 0069)
          if (viewport === 'phone') {
            test('More page', async ({house}) => {
              await house.root().locator('#moretab').click();
              await expect(house.root().locator('#pane-more')).toBeVisible();
              await expect(house.page).toHaveScreenshot(`more-page-${viewport}-${theme}-en.png`);
            });

            // the phone's Media tab: a wide tile per player, the television's with its switch, a speaker's with its play button
            test('Media tiles', async ({house}) => {
              await openMedia(house);
              await expect(house.page).toHaveScreenshot(`media-tiles-${viewport}-${theme}-en.png`);
            });

            // what a tile opens: the television's box, or the speakers' card, in a sheet over the tab
            if (theme === 'light') {
              test('Media sheet of the television', async ({house}) => {
                await openMediaSheet(house, 'media:tv', 'Samsung TV');
                await expect(house.page).toHaveScreenshot(`media-sheet-tv-${viewport}-${theme}-en.png`);
              });

              test('Media sheet of the speakers', async ({house}) => {
                await openMediaSheet(house, 'speaker:media_player.living_room_speaker', 'Living room');
                await expect(house.page).toHaveScreenshot(`media-sheet-speakers-${viewport}-${theme}-en.png`);
              });
            }

            // coming back to More from a section: its tile carries the ring of the one shown
            if (theme === 'light')
              test('More page after a section', async ({house}) => {
                await house.root().locator('#moretab').click();
                // the More page's tile ("Weather 4° · …"); Home's weather card is named "Weather: 4°, …" and is matched by no space after the word
                await house
                  .root()
                  .getByRole('button', {name: /^Weather \d/})
                  .click();
                await expect(house.root().locator('#pane-weather')).toBeVisible();
                await house.root().locator('#moretab').click();
                await expect(house.root().locator('#pane-more')).toBeVisible();
                await expect(house.page).toHaveScreenshot(`more-page-weather-${viewport}-${theme}-en.png`);
              });
          }

          // the Control Center's two submenus (#495): Appearance with its Auto switch, and Text size with its stepped slider, Auto off so the slider shows
          // as it works; the phone's in light only
          if (viewport === 'tablet' || theme === 'light') {
            // and This screen (spec 41, D12), a tablet's
            for (const menu of ['appearance', 'text', ...(viewport === 'tablet' ? ['screen' as const] : [])] as const)
              test(`settings ${menu} submenu`, async ({house}) => {
                await openSubmenu(house, menu);
                if (menu === 'text') {
                  await house
                    .root()
                    .locator('hp-settings-popup')
                    .getByRole('switch', {name: 'Auto'})
                    .dispatchEvent('click');
                  await expect(house.root().locator('hp-settings-popup').getByRole('slider')).toBeEnabled();
                }
                await settled(house);
                await expect(house.page).toHaveScreenshot(`settings-${menu}-${viewport}-${theme}-en.png`, {
                  mask: [house.root().locator('#setpop .ccv')],
                });
              });
          }

          // This screen with Night on, its two time fields, and the house's one motion sensor chosen to wake it (spec 41, D13), scrolled to its foot
          if (viewport === 'tablet')
            test('settings screen submenu, Night and Wake when someone is near', async ({house}) => {
              await openSubmenu(house, 'screen');
              const pop = house.root().locator('hp-settings-popup');
              await pop.getByRole('switch', {name: 'Night'}).dispatchEvent('click');
              await expect(pop.locator('input[data-night="nightFrom"]')).toHaveValue('22:00');
              await pop.getByRole('checkbox', {name: 'Hall motion'}).check();
              await pop.locator('.ccchk').last().scrollIntoViewIfNeeded();
              await settled(house);
              await expect(house.page).toHaveScreenshot(`settings-screen-night-${viewport}-${theme}-en.png`, {
                mask: [house.root().locator('#setpop .ccv')],
              });
            });

          // This screen with Kiosk on (spec 41, D14), scrolled to its foot: the sidebar hidden and the screen kept awake, or the line that this browser cannot
          if (viewport === 'tablet')
            for (const wakeLock of ['grant', 'none'] as const)
              test.describe(`wake lock ${wakeLock}`, () => {
                test.use({houseOpts: {cfg: FULL_CFG, theme, time: AFTERNOON, frozen: true, wakeLock}});

                test('settings screen submenu, Kiosk on', async ({house}) => {
                  await openSubmenu(house, 'screen');
                  const pop = house.root().locator('hp-settings-popup');
                  await pop.getByRole('switch', {name: 'Kiosk'}).dispatchEvent('click');
                  await expect(pop.locator('[data-kiosk="awake"]')).toBeVisible();
                  await pop.locator('.kioskstate').scrollIntoViewIfNeeded();
                  await settled(house);
                  await expect(house.page).toHaveScreenshot(
                    `settings-screen-kiosk-${wakeLock === 'grant' ? 'awake' : 'no-wake-lock'}-${viewport}-${theme}-en.png`,
                    {mask: [house.root().locator('#setpop .ccv')]},
                  );
                });
              });

          if (viewport === 'tablet') {
            // a room view (#506), opened from Home's room card: the dock's Rooms entry selected, the room's name and icon, and its Lights tiles
            test('room view', async ({house}) => {
              await openRoom(house, 'living_room');
              await expect(house.root().locator('#pane-room hp-light-tile')).toBeVisible();
              await settled(house);
              await expect(house.page).toHaveScreenshot(`room-view-${viewport}-${theme}-en.png`);
            });

            // a room with a thermostat (#507): the Lights tiles and the Climate section's tile, with the room's temperature in the header
            if (theme === 'light')
              test('room view with climate', async ({house}) => {
                await openRoom(house, 'living_room');
                await expect(
                  house.root().locator('#pane-room hp-climate-item[data-key^="thermostat:"] hp-device-tile button.tap'),
                ).toBeVisible();
                await settled(house);
                await expect(house.page).toHaveScreenshot(`room-view-climate-${viewport}-${theme}-en.png`);
              });

            // a room with a purifier (#508): the Air card under the lights, and the room's humidity in its header
            test('room view with air', async ({house}) => {
              await openRoom(house, 'office');
              await expect(house.root().locator('#pane-room hp-air-room')).toBeVisible();
              await settled(house);
              await expect(house.page).toHaveScreenshot(`room-view-air-${viewport}-${theme}-en.png`);
            });

            // the Media part of a room view (#509): the speakers' controls over the room, whose own view stays behind the sheet
            test('room view with the speakers sheet over it', async ({house}) => {
              await openRoom(house, 'living_room');
              await house
                .root()
                .locator('#pane-room #hroom > [data-key="speaker:media_player.living_room_speaker"] button.tap')
                .click();
              await expect(house.root().getByRole('dialog', {name: 'Living room'})).toBeVisible();
              await settled(house);
              await expect(house.page).toHaveScreenshot(`room-view-media-sheet-${viewport}-${theme}-en.png`);
            });

            test('settings popup', async ({house}) => {
              await house.root().locator('#gear').click();
              await expect(house.root().locator('#setpop')).toBeVisible();
              // the footer prints the release ("Home panel v2.12.0"), which every release changes; masked, a version bump
              // leaves the baseline alone
              await expect(house.page).toHaveScreenshot(`settings-${viewport}-${theme}-en.png`, {
                mask: [house.root().locator('#setpop .ccv')],
              });
            });
          }
        });
      });
    }
  });
}

test.describe('Status checks', () => {
  test.use({viewport: VIEWPORTS.tablet, houseOpts: {cfg: FULL_CFG, time: AFTERNOON, frozen: true}});
  test('front door open 20 minutes', async ({house}) => {
    await stopCharging(house); // while the car charges, the charging pill wins over the attention pill
    await openFrontDoor(house);
    await expect(pill(house)).toContainText(/needs attention/);
    // the pill, the Car tile and the stack are elements since #268 and follow at once; the waits keep the screenshot after them
    await expect(house.root().locator('#pane-home')).toContainText('unplugged');
    await expect(house.root().locator('#pane-home')).toContainText('Front door open');
    await openPopup(house);
    // the tiles' last lines are masked: CI drew their text a sub-pixel apart from one run to the next (#268), and the Home
    // baselines already show them; this one is about the popup, the pill and the Security card
    await expect(house.page).toHaveScreenshot('status-checks-tablet-light-en.png', {
      mask: [house.root().locator('hp-glance-tile .line')],
    });
  });
});

// The Status checks with Home Assistant's own health (spec 49): a repair, two updates and an overdue backup, each row a link with its chevron.
// The clock is frozen, so "Waiting since …" and "Last good backup on …" are the same on every run.
for (const viewport of ['tablet', 'phone'] as const)
  for (const theme of ['light', 'dark'] as const)
    for (const lang of ['en', 'fr'] as const)
      test.describe(`Status checks with Home Assistant's items, ${viewport}, ${theme}, ${lang === 'en' ? 'English' : 'French'}`, () => {
        test.use({
          viewport: VIEWPORTS[viewport],
          houseOpts: {cfg: FULL_CFG, theme, lang, time: AFTERNOON, frozen: true},
        });
        test('a repair, two updates and a backup overdue', async ({house}) => {
          await stopCharging(house);
          const daysAgo = (days: number) =>
            house.page.evaluate(d => new Date(Date.now() - d * 864e5).toISOString(), days);
          await house.repairs([
            {domain: 'demo', issue_id: 'old_setting', severity: 'warning', created: await daysAgo(3), ignored: false},
          ]);
          await house.setState('update.home_assistant_core_update', {
            state: 'on',
            attributes: {latest_version: '2026.12.1'},
          });
          await house.setState('update.studio_code_server_update', {
            state: 'on',
            attributes: {latest_version: '6.1.0'},
          });
          const old = await daysAgo(9);
          await house.setState('sensor.backup_last_successful_automatic_backup', {state: old});
          await house.setState('sensor.backup_last_attempted_automatic_backup', {state: old});
          await house.setState('sensor.backup_next_scheduled_automatic_backup', {state: await daysAgo(0.25)});
          await expect(pill(house)).toBeVisible();
          await openPopup(house);
          await expect(house.root().locator('#attpop').getByRole('link')).toHaveCount(3);
          await settled(house);
          await expect(house.page).toHaveScreenshot(`status-checks-upkeep-${viewport}-${theme}-${lang}.png`, {
            mask: [house.root().locator('hp-glance-tile .line')],
          });
        });
      });

// The sensor history sheet (spec 17): the door's day, with the strip, the events, the four tiles, and, in French, its times and dates in
// the profile's formats (`12 h`). The harness answers the door with three fixed on-periods, so the sheet is the same on every run.
for (const lang of ['en', 'fr'] as const)
  test.describe(`The sensor history sheet in ${lang === 'en' ? 'English' : 'French'}`, () => {
    test.use({
      viewport: VIEWPORTS.tablet,
      houseOpts: {cfg: {...FULL_CFG, names: KEEP_ENGLISH_NAMES}, lang, time: AFTERNOON, frozen: true},
    });
    test('tablet, light', async ({house}) => {
      await house.tab('cams');
      await house
        .root()
        .locator('#pane-cams #hdash-cams > [data-key="door:binary_sensor.front_door"]')
        .getByRole('button', {name: /^Front door/})
        .click();
      await expect(house.root().locator('hp-sensor-history .sevents li')).toHaveCount(3);
      await expect(house.page).toHaveScreenshot(`sensor-history-tablet-light-${lang}.png`);
    });
  });

// The More page in French: its title, its sections and the word under each are French from the first paint.
test.describe('The More page in French', () => {
  test.use({
    viewport: VIEWPORTS.phone,
    houseOpts: {cfg: {...FULL_CFG, names: KEEP_ENGLISH_NAMES}, lang: 'fr', time: AFTERNOON, frozen: true},
  });
  test('phone, light', async ({house}) => {
    await house.root().locator('#moretab').click();
    await expect(house.root().locator('#pane-more')).toBeVisible();
    await expect(house.page).toHaveScreenshot('more-page-phone-light-fr.png');
  });
});

// The phone's Media tiles in French: the names, and the state under each, from the first paint.
test.describe('The Media tiles in French', () => {
  test.use({
    viewport: VIEWPORTS.phone,
    houseOpts: {cfg: {...FULL_CFG, names: KEEP_ENGLISH_NAMES}, lang: 'fr', time: AFTERNOON, frozen: true},
  });
  test('phone, light', async ({house}) => {
    await openMedia(house);
    await expect(house.page).toHaveScreenshot('media-tiles-phone-light-fr.png');
  });
});

// The Car's charging history sheet (#422): the 30 days' chart on its card, the Sessions card and the last plug-in, over the Car page. Twelve sessions twelve hours apart, from the frozen clock, so the dates are the same on every run.
test.describe('Car charging history sheet', () => {
  test.use({
    viewport: VIEWPORTS.tablet,
    houseOpts: {
      cfg: FULL_CFG,
      time: AFTERNOON,
      frozen: true,
      charges: {
        id: 'sensor.charger_power',
        runs: Array.from({length: 12}, (_, i) => ({hoursAgo: 20 + 12 * i, hours: 3, kw: 7.2})),
      },
    },
  });
  test('tablet, light', async ({house}) => {
    await house.tab('car');
    const pane = house.root().locator('#pane-car hp-car-pane');
    const card = house.root().locator('#pane-car hp-car-item[data-key="car:history"] button.tap');
    await expect(card).toHaveAccessibleName(/kWh/);
    await card.click();
    await expect(pane.locator('hp-car-history-sheet .daily hp-chart .apexcharts-bar-area').first()).toBeVisible();
    await expect(house.page).toHaveScreenshot('car-history-sheet-tablet-light-en.png');
  });
});

// The config-error card (spec 13): an admin's Home tab for a config with one problem of each kind the checker reports, in both
// languages. The tablet in the light theme is the pinned look (spec 13 asks for exactly these two baselines); the phone and the
// dark theme are covered by config-error.spec.ts's behaviour and were looked at by hand.
const BROKEN_CFG = {
  ...FULL_CFG,
  peoples: ['Alex'], // unknownKeyHint
  gizmo: true, // unknownKey
  entities: {...FULL_CFG.entities, fuel_level: 'sensor.x'}, // unknownEntity
  car: {color: '#B03A2E', battery_kwh: 'big'}, // wrongType
  rooms: [{climate: 'climate.office', icon: 'couch'}, {name: 'Den'}], // notOneOf, missingKey
  light_links: [['office']], // notAPair
  idle_stack: {reminders: [{at: '8pm'}]}, // notATime
};
for (const lang of ['en', 'fr'] as const) {
  test.describe(`The config error card in ${lang === 'en' ? 'English' : 'French'}`, () => {
    test.use({viewport: VIEWPORTS.tablet, houseOpts: {cfg: BROKEN_CFG, lang, time: AFTERNOON, frozen: true}});
    test('Home tab', async ({house}) => {
      await house.tab('home');
      await expect(house.root().locator('.cfgerr li')).toHaveCount(8);
      await expect(house.page).toHaveScreenshot(`config-error-tablet-light-${lang}.png`);
    });
  });
}

// Rooms on the phone and under Material (#511): a room view on the phone, with its Back button, in light and dark; and the same view on Material's
// tablet in light, where the rail selects no tab; and the phone's Home scrolled to its Rooms row. Material's tablet Home and the phone's More page,
// which now list the rooms, are the matrix's and material.spec.ts's own shots, re-recorded.
for (const theme of ['light', 'dark'] as const) {
  test.describe(`room view on the phone, ${theme}`, () => {
    test.use({viewport: VIEWPORTS.phone, houseOpts: {cfg: FULL_CFG, theme, time: AFTERNOON, frozen: true}});
    // Home's Rooms row sits under the six tiles, below the first screen: scrolled to
    test('Home Rooms row', async ({house}) => {
      await house.tab('home');
      await house.root().locator('#hrooms').scrollIntoViewIfNeeded();
      await settled(house);
      await expect(house.root().locator('#hrooms .hroom')).toHaveCount(5);
      await expect(house.page).toHaveScreenshot(`home-rooms-row-phone-${theme}-en.png`);
    });

    test('room view', async ({house}) => {
      await house.tab('home');
      await house.root().locator('#hrooms .hroom', {hasText: 'Living room'}).click();
      await expect(house.root().locator('#pane-room hp-light-tile')).toBeVisible();
      await settled(house);
      await expect(house.page).toHaveScreenshot(`room-view-phone-back-${theme}-en.png`);
    });
  });
}

test.describe('room view under Material, tablet, light', () => {
  test.use({
    viewport: VIEWPORTS.tablet,
    houseOpts: {cfg: FULL_CFG, theme: 'light', design: 'material', time: AFTERNOON, frozen: true},
  });
  test('room view', async ({house}) => {
    await house.tab('home');
    await house.root().locator('#hrooms .hroom', {hasText: 'Living room'}).click();
    await expect(house.root().locator('#pane-room hp-light-tile')).toBeVisible();
    await settled(house);
    await expect(house.page).toHaveScreenshot('room-view-material-tablet-light-en.png');
  });
});
