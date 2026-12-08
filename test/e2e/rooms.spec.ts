// Room views (#506, ADR 0039, ADR 0043; spec 44, Dashboards 13): under Liquid Glass a tablet's Home shows a card for each room that has a tile and the dock's More shows the More page, which lists them (ADR 0074), a card opens that
// room's view, a dashboard of the room's tiles under its bar: the lights' tile switches the room and opens the room's sheet over the view, and a remembered room the house no longer has shows Home. Driven as a person
// drives it: the cards, the bulb, the tile; what is read back is the screen's roles, text and the calls Home Assistant got. The bar, the default layout and the photo are room-dashboard.spec's.
import {test, expect, expectCall, tabletOnly, phoneOnly, fontsLoaded, type House} from './fixtures';
import {AFTERNOON, FULL_CFG} from './houses';
import {addPorchCamera} from './room-camera';
import {openRoom} from './rooms-nav';

test.beforeEach(({house}) => fontsLoaded(house));

const pane = (house: House) => house.root().locator('#pane-room');
// the room's bar and the items of its grid, in order
const title = (house: House) => pane(house).locator('hp-header-bar h1');
const itemKeys = (house: House) =>
  pane(house)
    .locator('#hroom > [data-key]')
    .evaluateAll(els => els.map(e => e.getAttribute('data-key')));
// a subject that lists no items of its own is one block of the room (`card:part.<subject>`)
const block = (house: House, subject: string) => pane(house).locator(`#hroom > [data-key="card:part.${subject}"]`);
// More of the tablet's dock, the way to the rooms (ADR 0074): selected while a room view shows
const roomsEntry = (house: House) => house.root().locator('#rail #moretab');

test.describe('the rooms of the full house', () => {
  test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON, frozen: true}});

  test('Home’s room cards list the rooms that have a light or a thermostat, sorted by name; the dock lists none of them', async ({
    house,
  }) => {
    tabletOnly();
    await house.tab('home');
    await expect(house.root().locator('#hhome hp-room-card')).toHaveCount(5);
    expect(
      await house
        .root()
        .locator('#hhome hp-room-card')
        .evaluateAll(cards => cards.map(c => c.getAttribute('area-id'))),
    ).toEqual(['bedroom', 'garage', 'kitchen', 'living_room', 'office']);
    // the Other tile (no area) is not a room; the rail has no row for a room, only More
    await expect(house.root().locator('#rail [data-room]')).toHaveCount(0);
    await expect(roomsEntry(house)).toHaveCount(1);
  });

  test('a room card says what plays there: a note and a TV for the living room, nothing for the office, and a tap still opens the room', async ({
    house,
  }) => {
    tabletOnly();
    await house.tab('home');
    const card = (area: string) => house.root().locator(`#hhome hp-room-card[area-id="${area}"]`);
    const name = (area: string) => card(area).getByRole('button');
    await expect(name('living_room')).toHaveAccessibleName(/Music playing, TV on/);
    await expect(card('living_room').locator('.rc-now svg')).toHaveCount(2);
    await expect(card('office').locator('.rc-now')).toHaveCount(0);
    await expect(name('office')).not.toHaveAccessibleName(/Music playing|TV on/);
    // the glyph goes with the music, without a reload
    await house.setState('media_player.living_room_speaker', {state: 'paused'});
    await expect(name('living_room')).not.toHaveAccessibleName(/Music playing/);
    await expect(name('living_room')).toHaveAccessibleName(/TV on/);
    await expect(card('living_room').locator('.rc-now svg')).toHaveCount(1);
    await house.setState('media_player.living_room_tv', {state: 'off'});
    await expect(card('living_room').locator('.rc-now')).toHaveCount(0);
    // a tap anywhere on the card opens the room
    await card('living_room').click();
    await expect(title(house)).toHaveText('Living room');
  });

  test('a card opens its room: the name, the tiles and the room remembered', async ({house}) => {
    tabletOnly();
    await openRoom(house, 'office');
    await expect(roomsEntry(house)).toHaveAttribute('aria-selected', 'true');
    // no section is the selected one, and no other pane shows
    await expect(house.root().locator('#rail [data-tab="home"]')).toHaveAttribute('aria-selected', 'false');
    await expect(house.root().locator('#pane-home')).toBeHidden();
    await expect(title(house)).toHaveText('Office');
    // the Office has a light, a thermostat, a purifier, a vacuum and the hall motion sensor: a tile each, in the room's order, the subjects with no tiles of their own as blocks at the end
    expect(await itemKeys(house)).toEqual([
      'light:office',
      'thermostat:office',
      'device:vacuum.office_vacuum',
      'climate:room-chart:office',
      'card:part.air',
      'card:part.cams',
    ]);
    await expect(pane(house).locator('hp-light-item .name')).toHaveText(['Office']);
    expect(await house.page.evaluate(() => localStorage.getItem('home-panel-tab'))).toBe('room:office');
    // another card, then a section, takes the room's place
    await openRoom(house, 'kitchen');
    await expect(pane(house).locator('hp-light-item .name')).toHaveText(['Kitchen']);
    await house.tab('lights');
    await expect(pane(house)).toBeHidden();
    await expect(roomsEntry(house)).toHaveAttribute('aria-selected', 'false');
  });

  test("the bulb switches the room through the Lights tab's commands", async ({house}) => {
    tabletOnly();
    await openRoom(house, 'office');
    await pane(house).locator('hp-light-item .lbulb').click();
    await expect
      .poll(() => house.calls.some(c => /^light\.turn_off .*office_1/.test(c)), house.calls.join('; '))
      .toBe(true);
  });

  test('a tile opens the Lights room sheet over the room, and the room stays', async ({house}) => {
    tabletOnly();
    await openRoom(house, 'office');
    await pane(house).locator('hp-light-item hp-device-tile .tap').click();
    await expect(house.root().locator('#sh-light')).toBeVisible();
    // the tab did not change: the room's view is still the one selected, and the Lights pane is in the page only behind the sheet
    await expect(roomsEntry(house)).toHaveAttribute('aria-selected', 'true');
    await expect(pane(house)).toBeVisible();
    await expect(house.root().locator('#rail [data-tab="lights"]')).toHaveAttribute('aria-selected', 'false');
    await expect(house.root().locator('#pane-lights')).toHaveClass(/behind/);
    await house.page.keyboard.press('Escape');
    await expect(house.root().locator('#sh-light')).toBeHidden();
    await expect(pane(house)).toBeVisible();
  });

  test("choosing a section while the room's sheet is open closes the sheet", async ({house}) => {
    tabletOnly();
    await openRoom(house, 'office');
    await pane(house).locator('hp-light-item hp-device-tile .tap').click();
    await expect(house.root().locator('#sh-light')).toBeVisible();
    // the sheet's backdrop covers the rail, so the row is chosen as the keyboard or a script would
    await house.root().locator('#rail [data-tab="climate"]').dispatchEvent('click');
    await expect(house.root().locator('#pane-climate')).toBeVisible();
    await expect(house.root().locator('#sh-light')).toBeHidden();
    await expect(house.root().locator('#pane-lights')).not.toHaveClass(/behind/);
  });
});

// a browser that remembers a room the house does not have
const rememberedAttic = test.extend({
  page: async ({page}, use) => {
    await page.addInitScript(() => localStorage.setItem('home-panel-tab', 'room:attic'));
    await use(page);
  },
});

rememberedAttic.describe('a remembered room the house does not have', () => {
  rememberedAttic.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON, frozen: true}});

  rememberedAttic('shows Home and selects no room', async ({house}) => {
    tabletOnly();
    await expect(house.root().locator('#pane-home')).toBeVisible();
    await expect(house.root().locator('#rail [data-tab="home"]')).toHaveAttribute('aria-selected', 'true');
    await expect(pane(house)).toBeHidden();
    await expect(roomsEntry(house)).toHaveAttribute('aria-selected', 'false');
  });
});

// Climate's part of a room view (#507): the room's thermostat as the Climate tab's tile (`w`), its temperature in the bar, and a tap that opens
// Climate's detail for that room over the room, on a tablet as well
test.describe('the climate of a room', () => {
  test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON, frozen: true}});

  const tile = (house: House) => pane(house).locator('hp-climate-item[data-key^="thermostat:"] hp-device-tile');
  const sheet = (house: House) => house.root().locator('#pane-climate hp-climate-pane hp-sheet');

  test('the room shows its thermostat’s tile and its temperature', async ({house}) => {
    tabletOnly();
    await openRoom(house, 'living_room');
    await expect(tile(house)).toHaveCount(1);
    await expect(tile(house)).toContainText('Living room');
    await expect(tile(house)).toContainText('Heating · 1.2 kW');
    await expect(tile(house)).toContainText('20.0°');
    await expect(pane(house).locator('hp-header-bar .chip')).toHaveText([/^20\.0°/]);
    // the whole house and the heat pump are the tab's, and a room without a thermostat has no thermostat tile and no reading
    await openRoom(house, 'kitchen');
    await expect(pane(house).locator('hp-climate-item')).toHaveCount(0);
    await expect(pane(house).locator('hp-header-bar .chip')).toHaveCount(0);
  });

  test('a tap opens the detail of that room over the room, and Close returns to it', async ({house}) => {
    tabletOnly();
    await openRoom(house, 'office');
    await tile(house).click();
    await expect(sheet(house).getByRole('dialog')).toBeVisible();
    await expect(sheet(house).locator('hp-climate-detail h3')).toHaveText('Office');
    // the tab did not change: the room is still the one selected, and the Climate pane is in the page only behind the sheet
    await expect(roomsEntry(house)).toHaveAttribute('aria-selected', 'true');
    await expect(house.root().locator('#rail [data-tab="climate"]')).toHaveAttribute('aria-selected', 'false');
    await expect(house.root().locator('#pane-climate')).toHaveClass(/behind/);
    await expect(pane(house)).toBeVisible();
    await sheet(house).getByRole('button', {name: 'Close'}).click();
    await expect(sheet(house).getByRole('dialog')).toBeHidden();
    await expect(pane(house)).toBeVisible();
    await expect(roomsEntry(house)).toHaveAttribute('aria-selected', 'true');
  });
});

// Air's part of a room view (#508): the room's purifier card, its humidity in the header, and the Air sheets over the view. The test house has one
// purifier, in the office; the kitchen has lights and no purifier.
test.describe('the Air part of a room', () => {
  test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON, frozen: true}});

  const air = (house: House) => block(house, 'air');
  const card = (house: House) => air(house).locator('hp-air-room');
  const MANUAL = /^fan\.set_preset_mode \{"entity_id":"fan\.office_purifier","preset_mode":"Manual"\}$/;

  test('a room with a purifier shows its card after the lights, and the humidity in the header; one without has neither', async ({
    house,
  }) => {
    tabletOnly();
    await openRoom(house, 'office');
    // the purifier's card is the block of Air, after the tiles
    expect((await itemKeys(house)).slice(-2)).toEqual(['card:part.air', 'card:part.cams']);
    await expect(pane(house).locator('hp-header-bar .chip')).toHaveText([/^20\.4°/, /^38 %/]);
    await expect(card(house)).toHaveCount(1);
    await expect(card(house).locator('h3')).toHaveText('Office');
    await expect(card(house).getByRole('radio', {name: 'Automagic'})).toHaveAttribute('aria-checked', 'true');
    await expect(card(house).locator('.tile .k')).toHaveText(['PM2.5', 'CO₂', 'VOC', 'CO', 'PM1', 'PM10', 'Humidity']);
    await openRoom(house, 'kitchen');
    await expect(air(house)).toHaveCount(0);
    await expect(pane(house).locator('hp-header-bar .chip')).toHaveCount(0);
  });

  test('the mode control sends the same call as on the Air tab and shows the choice at once', async ({house}) => {
    tabletOnly();
    await openRoom(house, 'office');
    await card(house).getByRole('radio', {name: 'Manual'}).click();
    await expectCall(house, MANUAL);
    await expect(card(house).getByRole('radio', {name: 'Manual'})).toHaveAttribute('aria-checked', 'true');
    await expect(card(house).getByRole('button', {name: 'Faster'})).toBeVisible();
  });

  test('the humidity follows the sensor', async ({house}) => {
    tabletOnly();
    await openRoom(house, 'office');
    await house.setState('sensor.office_purifier_humidity', {state: '45'});
    await expect(pane(house).locator('hp-header-bar .chip')).toHaveText([/^20\.4°/, /^45 %/]);
  });

  test('a tile opens its history over the room, and the room stays', async ({house}) => {
    tabletOnly();
    await openRoom(house, 'office');
    await card(house).getByRole('button', {name: /^CO₂/}).click();
    await expect(house.root().locator('hp-air-history hp-sheet')).toHaveAttribute('open', '');
    await expect(roomsEntry(house)).toHaveAttribute('aria-selected', 'true');
    await expect(house.root().locator('#pane-air')).toHaveClass(/behind/);
    await house.page.keyboard.press('Escape');
    await expect(house.root().locator('hp-air-history')).toHaveCount(0);
    await expect(pane(house)).toBeVisible();
  });

  test('the detail opens as a sheet over the room on a tablet, and the room stays', async ({house}) => {
    tabletOnly();
    await openRoom(house, 'office');
    await air(house).getByRole('button', {name: 'Every room and the outside air'}).click();
    const sheet = house.root().locator('#pane-air hp-air-pane hp-sheet');
    await expect(sheet).toHaveAttribute('open', '');
    await expect(sheet.locator('h2[slot="title"]')).toHaveText('Air quality');
    await expect(sheet.locator('hp-air-detail hp-air-room')).toHaveCount(1);
    await expect(roomsEntry(house)).toHaveAttribute('aria-selected', 'true');
    await expect(house.root().locator('#rail [data-tab="air"]')).toHaveAttribute('aria-selected', 'false');
    await expect(house.root().locator('#pane-air')).toHaveClass(/behind/);
    await house.page.keyboard.press('Escape');
    await expect(sheet).toHaveCount(0); // the pane draws a sheet only while it is open
    await expect(pane(house)).toBeVisible();
    await expect(house.root().locator('#pane-air')).not.toHaveClass(/behind/);
  });

  test('a room that goes away while the detail is open over it takes the sheet with it, and Home shows', async ({
    house,
  }) => {
    tabletOnly();
    await openRoom(house, 'office');
    await air(house).getByRole('button', {name: 'Every room and the outside air'}).click();
    await expect(house.root().locator('#pane-air hp-air-pane hp-sheet')).toHaveAttribute('open', '');
    // the office's area is deleted in Home Assistant: its light and its purifier are in no room any more
    await house.removeArea('office');
    await expect(roomsEntry(house)).toHaveAttribute('aria-selected', 'false');
    await expect(house.root().locator('hp-sheet[open]')).toHaveCount(0);
    await expect(house.root().locator('#pane-home')).toBeVisible();
    await expect(pane(house)).toBeHidden();
    // nothing is left open in the host either: another room does not find the detail's sheet open over it
    await openRoom(house, 'kitchen');
    await expect(house.root().locator('hp-sheet[open]')).toHaveCount(0);
    await expect(house.root().locator('#pane-air')).not.toHaveClass(/behind/);
  });
});

// The Media part (#509): the room's speakers and, when it sits there, the television, as the Media page's cards (a speaker's `l` while it plays, the television's `w`); the controls open over the room.
test.describe('Media in a room view', () => {
  test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON, frozen: true}});

  const SPEAKER = 'speaker:media_player.living_room_speaker';
  const card = (house: House, key: string) => pane(house).locator(`#hroom > [data-key="${key}"]`);

  test("the living room has the speaker's card and the television's, in the media place after the lights", async ({
    house,
  }) => {
    tabletOnly();
    await openRoom(house, 'living_room');
    expect((await itemKeys(house)).slice(0, 3)).toEqual(['light:living_room', SPEAKER, 'media:tv']);
    await expect(card(house, SPEAKER)).toHaveAttribute('data-size', 'l');
    await expect(card(house, 'media:tv')).toHaveAttribute('data-size', 'w');
    await expect(card(house, SPEAKER).locator('hp-media-card')).toContainText('Test tone');
    // a room with no player has no Media card (the kitchen's tiles are its lights, its vacuum and its timer)
    await openRoom(house, 'kitchen');
    await expect(pane(house).locator('hp-media-item')).toHaveCount(0);
  });

  test("the play button pauses the speaker at once through the Media tab's command", async ({house}) => {
    tabletOnly();
    await openRoom(house, 'living_room');
    const speaker = card(house, SPEAKER);
    await speaker.getByRole('button', {name: 'Pause', exact: true}).click();
    await expect(speaker.getByRole('button', {name: 'Play', exact: true})).toBeEnabled();
    await expect
      .poll(
        () => house.calls.some(c => /^media_player\.media_pause .*living_room_speaker/.test(c)),
        house.calls.join('; '),
      )
      .toBe(true);
    await expect(house.root().getByRole('dialog')).toHaveCount(0);
  });

  test('a tap opens the controls sheet over the room, and the room stays', async ({house}) => {
    tabletOnly();
    await openRoom(house, 'living_room');
    await card(house, SPEAKER).locator('button.tap').click();
    const sheet = house.root().getByRole('dialog', {name: 'Living room'});
    await expect(sheet).toBeVisible();
    // the card is slotted, so it is the sheet element's child and not the panel's
    await expect(house.root().locator('#pane-media hp-sheet hp-speaker-pod')).toHaveCount(1);
    // the history leads, the controls follow
    await expect(house.root().locator('#pane-media hp-sheet .inner').first().locator('hp-chart')).toHaveCount(1);
    // the tab did not change: the room's view is still the one selected, and the Media pane is in the page only behind the sheet
    await expect(roomsEntry(house)).toHaveAttribute('aria-selected', 'true');
    await expect(pane(house)).toBeVisible();
    await expect(house.root().locator('#rail [data-tab="media"]')).toHaveAttribute('aria-selected', 'false');
    await expect(house.root().locator('#pane-media')).toHaveClass(/behind/);
    await house.page.keyboard.press('Escape');
    await expect(sheet).toBeHidden();
    await expect(pane(house)).toBeVisible();
  });

  test("the television's card opens its box in the sheet over the room", async ({house}) => {
    tabletOnly();
    await openRoom(house, 'living_room');
    await card(house, 'media:tv').locator('button.tap').click();
    await expect(house.root().getByRole('dialog', {name: 'Samsung TV'})).toBeVisible();
    await expect(
      house.root().locator('#pane-media hp-sheet').getByRole('button', {name: 'Turn the TV off'}),
    ).toBeVisible();
    await expect(roomsEntry(house)).toHaveAttribute('aria-selected', 'true');
  });

  test("the room's Scenes row runs a scene of the room, and no other", async ({house}) => {
    tabletOnly();
    await openRoom(house, 'living_room');
    const row = card(house, 'scenes.room:living_room');
    await expect(row.locator('.scenetile')).toHaveCount(1);
    await row.getByRole('button', {name: /^Dinner/}).click();
    await expectCall(house, /^scene\.turn_on \{"entity_id":"scene\.dinner"\}$/);
    await expect(house.root().getByRole('dialog')).toHaveCount(0);
    // the movie night is the house's, not the room's; and a room with no scene has no row
    await expect(row.getByRole('button', {name: /Movie/})).toHaveCount(0);
    await openRoom(house, 'office');
    await expect(pane(house).locator('.hscenes')).toHaveCount(0);
  });
});

// The Security part of a room view (#510): the room's cameras, then its door and motion sensors, as the Security tab draws them; a camera
// opens its live sheet and a sensor its history over the room. The test house has the front door in the living room, the hall motion sensor in
// the office and no camera: the porch camera is added to the living room the way Home Assistant adds an entity, with its registry row.
test.describe('the Security part of a room', () => {
  test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON, frozen: true}});

  const section = (house: House) => block(house, 'cams');

  test('a room with a door sensor and a camera shows the camera, then the sensor, and no other room', async ({
    house,
  }) => {
    tabletOnly();
    await addPorchCamera(house, 'living_room');
    await openRoom(house, 'living_room');
    await expect(section(house).locator('hp-camera-card .camlbl b')).toHaveText(['Porch']);
    await expect(section(house).locator('hp-sensor-card hp-device-tile .name')).toHaveText(['Front door']);
    // the room's alarm comes first (the house's), then its leak sensors (none here), then its locks (its front door's), then its garage doors (none), then the cameras' card, then the sensors'
    const order = await section(house)
      .locator('hp-security-room > *')
      .evaluateAll(cards => cards.map(c => c.localName));
    expect(order).toEqual([
      'hp-alarm-tiles',
      'hp-leak-tiles',
      'hp-lock-tiles',
      'hp-cover-tiles',
      'hp-camera-card',
      'hp-sensor-card',
    ]);
    // a door that opens is a later state change: the camera keeps its registry row, so it stays in the room
    await house.setState('binary_sensor.front_door', {state: 'on'});
    await expect(section(house).locator('hp-sensor-card hp-device-tile[tone="warn"] .state .now')).toHaveText('Open');
    await expect(section(house).locator('hp-camera-card .camlbl b')).toHaveText(['Porch']);
  });

  test('a room with only a sensor draws no cameras card, not even the tab empty state', async ({house}) => {
    tabletOnly();
    await openRoom(house, 'office');
    await expect(section(house).locator('hp-sensor-card hp-device-tile .name')).toHaveText(['Hall motion']);
    await expect(section(house).locator('hp-camera-card')).toHaveCount(0);
  });

  test('a camera opens its sheet over the room, and the room stays', async ({house}) => {
    tabletOnly();
    await addPorchCamera(house, 'living_room');
    await openRoom(house, 'living_room');
    await section(house)
      .getByRole('button', {name: /^Porch/})
      .click();
    const sheet = house.root().locator('hp-camera-sheet');
    await expect(sheet.locator('hp-sheet h2')).toHaveText('Porch');
    await expect(sheet.locator('.camlive img')).toHaveAttribute(
      'src',
      '/api/camera_proxy_stream/camera.porch?token=tok',
    );
    await expect(roomsEntry(house)).toHaveAttribute('aria-selected', 'true');
    await expect(pane(house)).toBeVisible();
    await house.page.keyboard.press('Escape');
    await expect(sheet).toHaveCount(0);
    await expect(pane(house)).toBeVisible();
  });

  test('a sensor opens its history over the room, and the room stays', async ({house}) => {
    tabletOnly();
    await openRoom(house, 'living_room');
    await section(house)
      .locator('hp-sensor-card')
      .getByRole('button', {name: /^Front door/})
      .click();
    await expect(house.root().locator('hp-sensor-history hp-sheet h2')).toHaveText('Front door');
    await expect(roomsEntry(house)).toHaveAttribute('aria-selected', 'true');
    await house.page.keyboard.press('Escape');
    await expect(house.root().locator('hp-sensor-history')).toHaveCount(0);
    await expect(pane(house)).toBeVisible();
  });

  test('leaving the room takes its cards, and their snapshots, out of the page', async ({house}) => {
    tabletOnly();
    await addPorchCamera(house, 'living_room');
    await openRoom(house, 'living_room');
    await expect(section(house).locator('hp-camera-card .cam img')).toHaveCount(1);
    await house.tab('lights');
    await expect(house.root().locator('hp-security-room')).toHaveCount(0);
  });
});

// Rooms where there are no room cards (#511): the phone's Home draws a Rooms row of chips and its More page lists the rooms; Material's tablet has the
// row too; the Liquid Glass tablet has the cards instead, so no row. A room view on the phone has a Back button to Home.
const chips = (house: House) => house.root().locator('#hrooms .hroom');
const selectedTabs = (house: House) => house.root().locator('#rail .rtab[aria-selected="true"]');
// where focus is, through every shadow root, as the element's chain of ancestors up to the document: does it sit inside the selector's element
const focusIn = (house: House, selector: string) =>
  house.page.evaluate(sel => {
    let el: Element | null = document.activeElement;
    while (el?.shadowRoot?.activeElement) el = el.shadowRoot.activeElement;
    for (let node: Node | null = el; node; node = node.parentNode ?? (node as ShadowRoot).host ?? null) {
      if (node instanceof Element && node.matches(sel)) return true;
    }
    return false;
  }, selector);

test.describe('rooms on the phone, Liquid Glass', () => {
  test.use({houseOpts: {cfg: FULL_CFG, time: AFTERNOON, frozen: true}});

  test("Home's Rooms row opens a room, and Back returns to Home", async ({house}) => {
    phoneOnly();
    await house.tab('home');
    await expect(chips(house).locator('span')).toHaveText(['Bedroom', 'Garage', 'Kitchen', 'Living room', 'Office']);
    await expect(house.root().locator('#hrooms')).toHaveAccessibleName('Rooms');
    await chips(house).filter({hasText: 'Office'}).click();
    await expect(pane(house)).toBeVisible();
    await expect(pane(house).locator('hp-header-bar h1')).toHaveText('Office');
    await expect(house.root().locator('#pane-home')).toBeHidden();
    // the bar selects no tab while a room shows
    await expect(selectedTabs(house)).toHaveCount(0);
    expect(await house.page.evaluate(() => localStorage.getItem('home-panel-tab'))).toBe('room:office');
    await pane(house).getByRole('button', {name: 'Home'}).click();
    await expect(house.root().locator('#pane-home')).toBeVisible();
    await expect(pane(house)).toBeHidden();
    await expect(house.root().locator('#rail [data-tab="home"]')).toHaveAttribute('aria-selected', 'true');
  });

  test('focus follows the person: Enter on a chip lands in the room, Back lands on Home, and a row of More lands in the room', async ({
    house,
  }) => {
    phoneOnly();
    await house.tab('home');
    await chips(house).filter({hasText: 'Office'}).focus();
    await house.page.keyboard.press('Enter');
    await expect(pane(house)).toBeVisible();
    await expect.poll(() => focusIn(house, '#pane-room')).toBe(true);
    expect(
      await pane(house)
        .locator('hp-header-bar h1')
        .evaluate(e => e.matches(':focus')),
    ).toBe(true);
    await pane(house).getByRole('button', {name: 'Home'}).focus();
    await house.page.keyboard.press('Enter');
    await expect(house.root().locator('#pane-home')).toBeVisible();
    await expect.poll(() => focusIn(house, '#pane-home')).toBe(true);
    await house.root().locator('#moretab').click();
    await house.root().locator('hp-more-page #morerooms .arow', {hasText: 'Kitchen'}).click();
    await expect(pane(house)).toBeVisible();
    await expect.poll(() => focusIn(house, '#pane-room')).toBe(true);
  });

  test('the row sits under the six tiles and scrolls sideways when the chips outgrow it', async ({house}) => {
    phoneOnly();
    await house.tab('home');
    const tiles = await house.root().locator('#hhome hp-glance-tile').last().boundingBox();
    const row = await house.root().locator('#hrooms').boundingBox();
    expect(row!.y).toBeGreaterThanOrEqual(tiles!.y + tiles!.height);
    expect(
      await house
        .root()
        .locator('#hrooms')
        .evaluate(e => getComputedStyle(e).overflowX),
    ).toBe('auto');
  });

  test('the More page lists the rooms below its sections, and a row shows the room in its place', async ({house}) => {
    phoneOnly();
    await house.root().locator('#moretab').click();
    const sheet = house.root().locator('hp-more-page');
    await expect(sheet.getByRole('heading', {name: 'Rooms'})).toBeVisible();
    await expect(sheet.locator('#morerooms .arow b')).toHaveText([
      'Bedroom',
      'Garage',
      'Kitchen',
      'Living room',
      'Office',
    ]);
    await sheet.locator('#morerooms .arow', {hasText: 'Kitchen'}).click();
    await expect(house.root().locator('#pane-more')).toBeHidden();
    await expect(pane(house).locator('hp-header-bar h1')).toHaveText('Kitchen');
    await expect(selectedTabs(house)).toHaveCount(0);
  });

  test('a room view on a tablet has no Back button, and the Home pane no row beside its room cards', async ({
    house,
  }) => {
    tabletOnly();
    await expect(house.root().locator('#hrooms')).toHaveCount(0);
    await openRoom(house, 'office');
    await expect(pane(house).getByRole('button', {name: 'Home'})).toHaveCount(0);
  });
});

test.describe('rooms on the phone, in French', () => {
  test.use({houseOpts: {cfg: FULL_CFG, lang: 'fr', time: AFTERNOON, frozen: true}});

  test('the chips show whole, the row is named Pièces and Back says Accueil', async ({house}) => {
    phoneOnly();
    await house.tab('home');
    await expect(house.root().locator('#hrooms')).toHaveAccessibleName('Pièces');
    const cut = await chips(house)
      .locator('span')
      .evaluateAll(spans => spans.filter(e => e.scrollWidth > e.clientWidth).map(e => e.textContent));
    expect(cut, 'chip names cut').toEqual([]);
    await chips(house).first().click();
    await expect(pane(house).getByRole('button', {name: 'Accueil'})).toBeVisible();
  });
});

test.describe('rooms under Material', () => {
  test.use({houseOpts: {cfg: FULL_CFG, design: 'material', time: AFTERNOON, frozen: true}});

  test("the tablet's Home shows the Rooms row, its rail has no More, and a chip opens a room the rail does not select", async ({
    house,
  }) => {
    tabletOnly();
    await expect(chips(house).locator('span')).toHaveText(['Bedroom', 'Garage', 'Kitchen', 'Living room', 'Office']);
    // right under the row of the smart stack and the Security card, which sit under the six tiles (the 2.x layout)
    const boxes = await Promise.all(
      ['card:stack', 'card:security'].map(key => house.root().locator(`#hhome > [data-key="${key}"]`).boundingBox()),
    );
    const above = Math.max(...boxes.map(b => b!.y + b!.height));
    const row = await house.root().locator('#hrooms').boundingBox();
    expect(row!.y).toBeGreaterThanOrEqual(above);
    expect(row!.y).toBeLessThan(above + 40);
    await expect(house.root().locator('#rail #moretab')).toBeHidden();
    // the assist chip: 32 px high, with a 48 px hit area: a tap 6 px above its edge still opens the room
    const chip = chips(house).first();
    expect((await chip.boundingBox())?.height).toBe(32);
    const hit = await chip.evaluate(e => {
      const after = getComputedStyle(e, '::after');
      return {top: after.top, bottom: after.bottom, position: after.position};
    });
    expect(hit).toEqual({top: '-8px', bottom: '-8px', position: 'absolute'});
    await chip.click({position: {x: 20, y: -6}});
    await expect(pane(house).locator('hp-header-bar h1')).toHaveText('Bedroom');
    await expect(selectedTabs(house)).toHaveCount(0);
    await expect(pane(house).getByRole('button', {name: 'Home'})).toHaveCount(0);
  });

  test("the phone's Home row, More list and Back work as under Liquid Glass", async ({house}) => {
    phoneOnly();
    await house.tab('home');
    await chips(house).filter({hasText: 'Living room'}).click();
    await expect(pane(house).locator('hp-header-bar h1')).toHaveText('Living room');
    await pane(house).getByRole('button', {name: 'Home'}).click();
    await expect(house.root().locator('#pane-home')).toBeVisible();
    await house.root().locator('#moretab').click();
    await expect(house.root().locator('hp-more-page #morerooms .arow')).toHaveCount(5);
  });
});
