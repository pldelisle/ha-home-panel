// The two test houses (test/houses/): they load, the full house has what the e2e specs name, the bare house lacks
// what the optional sections need, and the reader resolves times the same way wherever the test runs.
// Pattern: example-based tests over the house data (Meszaros, xUnit Test Patterns).
// Must not: hold a state literal; a house is data in test/houses/.
import {describe, expect, test} from 'vitest';
import {fakeHass} from './fake-hass';
import * as full from '../houses/full.mjs';
import * as bare from '../houses/bare.mjs';
import {REFERENCE_MS, dayStart, fromNow, nextAt, resolveTimes, sunState} from '../houses/clock.mjs';
import {FRENCH_AREA_NAMES, readHouse} from '../houses/read.mjs';
import {AFTERNOON, FULL_CFG, LINK_CFG} from '../e2e/houses';

const ids = h => Object.keys(h.states);
const TOWN_ZONE = 'America/Toronto';

describe('the houses load', () => {
  test.each([
    ['full', full],
    ['bare', bare],
  ])('%s: plain data, with the four maps and the house object', (_, h) => {
    expect(h.house).toEqual({
      states: h.states,
      entities: h.entities,
      devices: h.devices,
      areas: h.areas,
      automations: h.automations,
      calendars: h.calendars,
      todos: h.todos,
      repairs: h.repairs,
      config: h.config,
      user: h.user,
      users: h.users,
      services: h.services,
    });
    expect(ids(h).length).toBeGreaterThan(0);
    expect(Object.keys(h.areas)).toEqual(['living_room', 'office', 'bedroom', 'garage', 'kitchen']);
    // plain data: it survives a JSON round trip unchanged, so the browser and Node read the same thing
    expect(JSON.parse(JSON.stringify(h.house))).toEqual(h.house);
    for (const [id, s] of Object.entries(h.states)) expect(s.entity_id).toBe(id);
  });

  test('the full house is the bare house and more, and does not change it', () => {
    for (const id of ids(bare)) expect(full.states[id], id).toEqual(bare.states[id]);
    expect(ids(full).slice(0, ids(bare).length)).toEqual(ids(bare));
    expect(ids(bare)).toEqual([
      'sun.sun',
      'sensor.sun_next_setting',
      'sensor.sun_next_rising',
      'sensor.sun_next_dawn',
      'weather.springfield_forecast',
      'light.living_room_1',
    ]);
    expect(full.automations.map(a => a.entity_id)).toEqual([
      'automation.lights_off_at_sunrise',
      'automation.heating_evening',
      'automation.front_door_light',
    ]);
    expect(bare.automations).toEqual([]);
  });
});

describe('fakeHass.fromHouse(full)', () => {
  const hass = fakeHass.fromHouse(full);

  test('has the entity ids the e2e fixtures name', () => {
    const named = [
      ...Object.values(FULL_CFG.entities),
      ...FULL_CFG.scenes,
      ...FULL_CFG.modes,
      ...LINK_CFG.light_links.flatMap(l => (Array.isArray(l) ? [] : [...l.lights, l.switch])),
      ...['living_room', 'office', 'bedroom', 'garage'].map(k => `climate.${k}`),
      'light.living_room_1',
      'light.office_1',
      'sensor.fordpass_test_soc',
      'binary_sensor.front_door',
      'person.alex',
      'person.sam',
      'media_player.living_room_speaker',
    ];
    for (const id of named) expect(hass.states[id], id).toBeDefined();
    // the rooms the link config names exist as areas
    for (const area of [...LINK_CFG.split_light_areas, ...LINK_CFG.light_links.filter(Array.isArray).flat()])
      expect(hass.areas[area], area).toBeDefined();
  });

  test('has the zone, the registries and the states of a Home Assistant hass', () => {
    expect(hass.config).toMatchObject({time_zone: TOWN_ZONE, latitude: 43.65, longitude: -79.38});
    expect(hass.entities['light.living_room_1']).toEqual({
      entity_id: 'light.living_room_1',
      area_id: 'living_room',
      platform: 'hue',
      device_id: 'l1',
    });
    expect(hass.devices.l1.name).toBe('Living room lamp');
    expect(hass.states['climate.office'].attributes.friendly_name).toBe('Office');
    expect(hass.states['climate.office'].context).toBeDefined();
  });

  test('reads the clock at the reference instant: nothing is left as a marker, and the sun is where it should be', () => {
    expect(JSON.stringify(hass.states)).not.toMatch(/\$time|\$sun/);
    expect(REFERENCE_MS).toBe(Date.parse(AFTERNOON));
    // 14:00 in Toronto: the sun is up (it sets at 16:45, today), whichever zone the machine is in
    expect(hass.states['sun.sun'].state).toBe('above_horizon');
    expect(hass.states['sensor.sun_next_setting'].state).toBe('2026-11-07T21:45:00.000Z');
    expect(hass.states['sensor.sun_next_rising'].state).toBe('2026-11-08T12:00:00.000Z');
    expect(hass.states['sensor.sun_next_dawn'].state).toBe('2026-11-08T11:30:00.000Z');
    expect(hass.states['sensor.house_power'].last_changed).toBe(new Date(REFERENCE_MS - 3600e3).toISOString());
    expect(hass.states['sensor.springfield_observation_time'].state).toBe(
      new Date(REFERENCE_MS - 1800e3).toISOString(),
    );
  });

  test('is the same house on every build, and a new instant moves its clock', () => {
    expect(fakeHass.fromHouse(full).states).toEqual(hass.states);
    const night = fakeHass.fromHouse(full, {now: Date.parse('2026-11-07T23:30:00-05:00')});
    expect(night.states['sun.sun'].state).toBe('below_horizon');
    expect(night.states['sensor.sun_next_setting'].state).toBe('2026-11-08T21:45:00.000Z');
  });

  // spec 35: an automation may say how its run ended; with no `run` key every run finishes as it always did (above)
  test('an automation’s run that did not finish, and a missed one’s state', () => {
    const [, heating, door] = full.automations;
    const automations = [
      {
        ...heating,
        run: {
          execution: 'failed_conditions',
          at: '06:00',
          results: {'condition/0': {result: false}, 'condition/0/entity_id/0': {result: false, state: 'on'}},
        },
      },
      {...door, run: {execution: 'error', lastStep: 'action/1', error: 'Lost'}},
      {...full.automations[0], noRun: true, off: true, changedAt: '05:30'},
    ];
    const h = readHouse(full.house, {now: REFERENCE_MS, timeZone: TOWN_ZONE, automations});
    const [stopped, failed] = h.ws({type: 'trace/list'});
    expect([stopped.script_execution, stopped.last_step, stopped.timestamp.start]).toEqual([
      'failed_conditions',
      'condition/0',
      '2026-11-07T11:00:00.000Z',
    ]);
    const trace = h.ws({type: 'trace/get', item_id: 'heating_evening', run_id: 'r0'}).trace;
    expect(Object.keys(trace)).toEqual(['trigger/0', 'condition/0', 'condition/0/entity_id/0']);
    expect(trace['condition/0/entity_id/0'][0].result).toEqual({result: false, state: 'on'});
    expect(h.states['automation.heating_evening'].attributes.last_triggered).toBeNull();
    expect([failed.script_execution, failed.last_step, failed.error]).toEqual(['error', 'action/1', 'Lost']);
    const steps = h.ws({type: 'trace/get', item_id: 'front_door_light', run_id: 'r1'}).trace;
    expect(Object.keys(steps)).toEqual(['trigger/0', 'condition/0', 'action/0', 'action/1']);
    expect(steps['action/1'][0].error).toBe('Lost');
    expect(h.states['automation.lights_off_at_sunrise']).toMatchObject({
      state: 'off',
      last_changed: '2026-11-07T10:30:00.000Z',
    });
  });

  test('answers the registry and recorder calls the harness answers', async () => {
    const runs = await hass.callWS({type: 'trace/list'});
    expect(runs.map(r => r.item_id)).toEqual(['lights_off_at_sunrise', 'heating_evening', 'front_door_light']);
    // one run each, today, hours apart from midnight in the house's zone
    const midnight = Date.parse('2026-11-07T00:00:00-05:00');
    expect(runs.map(r => Date.parse(r.timestamp.start) - midnight)).toEqual([7, 12, 17].map(h => h * 3600e3));
    expect(hass.states['automation.heating_evening'].attributes.last_triggered).toBe(runs[1].timestamp.start);
    const run = await hass.callWS({type: 'trace/get', item_id: 'heating_evening', run_id: 'r1'});
    expect(Object.keys(run.trace)).toEqual(['trigger/0', 'condition/0', 'action/0']);
    expect((await hass.callWS({type: 'automation/config', entity_id: 'automation.heating_evening'})).config.id).toBe(
      'heating_evening',
    );
    const stats = await hass.callWS({
      type: 'recorder/statistics_during_period',
      statistic_ids: ['sensor.office_temperature', 'sensor.not_in_the_house'],
      period: 'hour',
    });
    expect(Object.keys(stats)).toEqual(['sensor.office_temperature']);
    expect(stats['sensor.office_temperature']).toHaveLength(171);
    expect(stats['sensor.office_temperature'].at(-1).end).toBe(REFERENCE_MS + 36e5);
    expect(await hass.callWS({type: 'lovelace/resources'})).toEqual([]);
    expect(await hass.callWS({type: 'something/else'})).toEqual({});
  });

  test('has one Mila purifier and the outdoor station, the way the panel discovers them, and the bare house has none', async () => {
    const mila = Object.values(hass.entities).filter(e => e.platform === 'mila');
    const byDevice = Object.groupBy(mila, e => e.device_id);
    expect(Object.keys(byDevice).sort()).toEqual(['air0', 'air1']);
    // the purifier: a fan (Automagic, 40 %) and thirteen sensors by suffix; the station's device has no fan
    expect(byDevice.air1.filter(e => e.entity_id.startsWith('fan.'))).toHaveLength(1);
    expect(byDevice.air1.filter(e => e.entity_id.startsWith('sensor.'))).toHaveLength(13);
    expect(hass.states['fan.office_purifier'].attributes).toMatchObject({preset_mode: 'Automagic', percentage: 40});
    expect(byDevice.air0.some(e => e.entity_id.startsWith('fan.'))).toBe(false);
    expect(byDevice.air0.map(e => e.entity_id)).toContain('sensor.outdoor_aqi');
    // the recorder draws the charts: the purifier's four pollutants and the station's index
    const ask = statistic_ids =>
      hass.callWS({type: 'recorder/statistics_during_period', statistic_ids, period: 'hour'});
    const ids = ['pm2_5', 'co2', 'voc', 'humidity']
      .map(k => `sensor.office_purifier_${k}`)
      .concat('sensor.outdoor_aqi');
    expect(Object.keys(await ask(ids))).toEqual(ids);
    expect(fakeHass.fromHouse(bare).entities).toEqual({'light.living_room_1': expect.anything()});
  });

  test('keeps the fake hass behaviour: a test may still override a reply, and next() hands over a new hass', async () => {
    const h = fakeHass.fromHouse(full);
    h.replies.set('trace/list', () => []);
    expect(await h.callWS({type: 'trace/list'})).toEqual([]);
    const next = h.next({'light.living_room_1': {state: 'off'}});
    expect(next.states['light.living_room_1'].state).toBe('off');
    expect(h.states['light.living_room_1'].state).toBe('on');
    expect(next.areas).toBe(h.areas);
  });

  test('takes other automations, French area names and a profile override', async () => {
    const one = [
      {entity_id: 'automation.only_one', config: {id: 'only_one', alias: 'Only one', mode: 'single', actions: []}},
    ];
    const h = fakeHass.fromHouse(full, {
      automations: one,
      frenchAreas: true,
      user: {name: 'Sam Example', is_admin: false},
    });
    expect(Object.keys(h.states).filter(id => id.startsWith('automation.'))).toEqual(['automation.only_one']);
    expect(h.areas.living_room.name).toBe('Salon');
    expect(h.states['climate.living_room'].attributes.friendly_name).toBe('Salon');
    expect(h.states['climate.garage'].attributes.friendly_name).toBe('Garage');
    expect(h.user.is_admin).toBe(false);
    expect(Object.values(FRENCH_AREA_NAMES)).toContain(h.areas.kitchen.name);
  });

  test('has an automation with no run stored when the house says so', async () => {
    const h = fakeHass.fromHouse(full, {
      automations: [{noRun: true, entity_id: 'automation.idle', config: {id: 'idle', alias: 'Idle', mode: 'single'}}],
    });
    expect(h.states['automation.idle'].attributes.last_triggered).toBeNull();
    expect(await h.callWS({type: 'trace/list'})).toEqual([]);
  });
});

describe('fakeHass.fromHouse(bare)', () => {
  const hass = fakeHass.fromHouse(bare);

  test('lacks the climate and car entities, so every optional section stays hidden', () => {
    for (const id of Object.keys(hass.states)) {
      expect(id, 'a bare house has no thermostat').not.toMatch(/^climate\./);
      expect(id, 'a bare house has no car').not.toMatch(/fordpass/);
    }
    expect(Object.keys(hass.states).filter(id => id.startsWith('light.'))).toEqual(['light.living_room_1']);
    expect(Object.keys(hass.states).filter(id => id.startsWith('weather.'))).toEqual(['weather.springfield_forecast']);
    expect(hass.states['sun.sun']).toBeDefined();
    expect(Object.keys(hass.entities)).toEqual(['light.living_room_1']);
  });
});

describe('the clock markers', () => {
  const at = iso => Date.parse(iso);

  test('resolve against the instant they are given, not the machine', () => {
    const now = REFERENCE_MS;
    expect(resolveTimes(fromNow(-60e3), now)).toBe('2026-11-07T18:59:00.000Z');
    expect(resolveTimes({a: [fromNow(1000)], b: 'plain', c: null, d: 4}, now)).toEqual({
      a: ['2026-11-07T19:00:01.000Z'],
      b: 'plain',
      c: null,
      d: 4,
    });
    // the same instant is another wall-clock time in another zone, so the next 07:00 is another instant
    expect(resolveTimes(nextAt(7, 0), now, TOWN_ZONE)).toBe('2026-11-08T12:00:00.000Z');
    expect(resolveTimes(nextAt(7, 0), now, 'Asia/Tokyo')).toBe('2026-11-07T22:00:00.000Z');
    expect(resolveTimes(nextAt(7, 0, -1800e3), now, TOWN_ZONE)).toBe('2026-11-08T11:30:00.000Z');
  });

  test('"next" is today when it is still ahead or exactly now, tomorrow when it has passed', () => {
    const sevenSharp = at('2026-11-07T07:00:00-05:00');
    expect(resolveTimes(nextAt(7, 0), sevenSharp, TOWN_ZONE)).toBe('2026-11-07T12:00:00.000Z');
    expect(resolveTimes(nextAt(7, 0), sevenSharp + 1, TOWN_ZONE)).toBe('2026-11-08T12:00:00.000Z');
  });

  test('the sun is up between sunrise and sunset', () => {
    const sun = sunState([7, 0], [16, 45]);
    const state = iso => resolveTimes(sun, at(iso), TOWN_ZONE);
    expect(state('2026-11-07T06:59:00-05:00')).toBe('below_horizon');
    expect(state('2026-11-07T07:01:00-05:00')).toBe('above_horizon');
    expect(state('2026-11-07T16:44:00-05:00')).toBe('above_horizon');
    expect(state('2026-11-07T16:46:00-05:00')).toBe('below_horizon');
  });

  test('a day starts at local midnight, also on the day the clocks go back', () => {
    expect(new Date(dayStart(REFERENCE_MS, TOWN_ZONE)).toISOString()).toBe('2026-11-07T05:00:00.000Z');
    // 1 November 2026: daylight saving time ends at 02:00; midnight is still on summer time, and the day has 25 hours
    expect(new Date(dayStart(at('2026-11-01T12:00:00-05:00'), TOWN_ZONE)).toISOString()).toBe(
      '2026-11-01T04:00:00.000Z',
    );
    expect(new Date(dayStart(at('2026-11-02T00:30:00-05:00'), TOWN_ZONE)).toISOString()).toBe(
      '2026-11-02T05:00:00.000Z',
    );
    // and the next 07:00 after that night is 07:00 on the winter clock
    expect(resolveTimes(nextAt(7, 0), at('2026-11-01T12:00:00-05:00'), TOWN_ZONE)).toBe('2026-11-02T12:00:00.000Z');
    expect(resolveTimes(nextAt(7, 0), at('2026-11-01T00:30:00-04:00'), TOWN_ZONE)).toBe('2026-11-01T12:00:00.000Z');
  });
});

describe('readHouse', () => {
  test('does not change the house it reads', () => {
    const before = structuredClone(full.house);
    readHouse(full.house, {now: REFERENCE_MS, timeZone: TOWN_ZONE, frenchAreas: true});
    expect(full.house).toEqual(before);
  });

  // Home Assistant's recorder writes an hour's row at the top of the hour and a five-minute row at a multiple of five minutes, whatever the minute it is asked at
  test('the recorder’s rows start on their period’s boundary, at a clock that is not on one', async () => {
    const asked = Date.parse('2026-11-07T08:23:41-05:00');
    const {ws} = readHouse(full.house, {now: asked, timeZone: TOWN_ZONE});
    const rows = async period =>
      (await ws({type: 'recorder/statistics_during_period', statistic_ids: ['sensor.office_temperature'], period}))[
        'sensor.office_temperature'
      ];
    expect((await rows('hour')).every(row => row.start % 36e5 === 0)).toBe(true);
    expect((await rows('5minute')).every(row => row.start % 3e5 === 0)).toBe(true);
    expect((await rows('hour')).at(-1).start).toBe(Date.parse('2026-11-07T08:00:00-05:00'));
  });
});

// spec 31: one of each kind of device, so every later ticket has something to draw; the bare house keeps none
describe('the devices of every kind', () => {
  const hass = fakeHass.fromHouse(full);
  const KINDS = [
    'lock',
    'cover',
    'switch',
    'input_boolean',
    'fan',
    'vacuum',
    'alarm_control_panel',
    'humidifier',
    'water_heater',
    'valve',
    'timer',
    'calendar',
    'todo',
  ];
  const ofDomain = (h, domain) => Object.keys(h.states).filter(id => id.startsWith(domain + '.'));
  const ofClass = (h, domain, deviceClass) =>
    ofDomain(h, domain).filter(id => h.states[id].attributes.device_class === deviceClass);

  test('the full house has the devices the spec lists, each in a known area', () => {
    expect(ofDomain(hass, 'lock')).toEqual([
      'lock.charger_lock',
      'lock.fordpass_test_doorlock',
      'lock.front_door',
      'lock.back_door',
    ]);
    expect(hass.states['lock.front_door'].attributes.supported_features & 1).toBe(1); // the latch
    expect(hass.states['lock.back_door'].state).toBe('jammed');
    expect(ofDomain(hass, 'cover')).toEqual(['cover.garage_door', 'cover.living_room_blind', 'cover.bedroom_blind']);
    expect(hass.states['cover.garage_door'].attributes.device_class).toBe('garage');
    expect(hass.states['cover.bedroom_blind'].attributes.supported_features & 128).toBe(128); // tilt to a position
    expect(hass.states['sensor.reading_lamp_plug_power'].attributes.device_class).toBe('power');
    expect(hass.entities['sensor.reading_lamp_plug_power'].device_id).toBe(
      hass.entities['switch.reading_lamp_plug'].device_id,
    );
    expect(ofDomain(hass, 'vacuum').map(id => hass.states[id].state)).toEqual(['cleaning', 'error']);
    expect(hass.states['alarm_control_panel.house_alarm'].attributes).toMatchObject({
      code_arm_required: true,
      code_format: 'number',
    });
    expect(hass.states['timer.kitchen_timer'].attributes.finishes_at).toBe(
      new Date(REFERENCE_MS + 6 * 60e3).toISOString(),
    );
    const batteries = ofClass(hass, 'sensor', 'battery').map(id => Number(hass.states[id].state));
    expect(batteries).toHaveLength(5);
    expect(batteries.filter(level => level <= 20)).toEqual([12]);
    expect(ofClass(hass, 'binary_sensor', 'moisture').map(id => hass.states[id].state)).toEqual(['off', 'off']);
    expect(ofDomain(hass, 'calendar')).toEqual(['calendar.family', 'calendar.recycling']);
    expect(ofDomain(hass, 'todo')).toEqual(['todo.shopping_list', 'todo.chores']);
    for (const domain of KINDS.filter(d => !['calendar', 'todo'].includes(d)))
      for (const id of ofDomain(hass, domain).filter(
        id => !/charger|fordpass|adaptive_lighting|kids_bedtime|night_mode|kitchen_lights_linked/.test(id),
      ))
        expect(hass.areas[hass.entities[id]?.area_id], id).toBeDefined();
  });

  test('the full house has the entities that must not count: a configuration switch and a light’s relay', () => {
    expect(hass.entities['switch.reading_lamp_plug_child_lock'].entity_category).toBe('config');
    const relay = hass.entities['switch.office_ceiling_relay'].device_id;
    expect(Object.values(hass.entities).some(e => e.device_id === relay && e.entity_id.startsWith('light.'))).toBe(
      true,
    );
  });

  test('no new device shares a device with an entity the panel already shows', () => {
    const before = new Set(['l1', 'l2', 's1', 's2', 'tv1', 'air0', 'air1']);
    for (const id of KINDS.flatMap(d => ofDomain(hass, d)))
      if (!['switch.office_ceiling_relay', 'fan.office_purifier'].includes(id))
        expect(before.has(hass.entities[id]?.device_id), id).toBe(false);
  });

  test('a calendar’s state is its next event, never today, so the smart stack shows what it showed', () => {
    for (const id of ofDomain(hass, 'calendar'))
      expect(Date.parse(hass.states[id].attributes.start_time), id).toBeGreaterThanOrEqual(
        Date.parse('2026-11-08T05:00:00Z'),
      );
  });

  test('the calendars push their week, by start, on `calendar/event/subscribe`', () => {
    const {subscription} = readHouse(full.house, {now: REFERENCE_MS, timeZone: TOWN_ZONE});
    const week = id =>
      subscription({
        type: 'calendar/event/subscribe',
        entity_id: id,
        start: '2026-11-07T05:00:00.000Z',
        end: '2026-11-14T05:00:00.000Z',
      }).events;
    const family = week('calendar.family');
    expect(family.map(e => e.summary)).toEqual([
      'Swimming lesson',
      'Dentist',
      'Parent-teacher meeting',
      'Soccer practice',
      'Dinner with friends',
    ]);
    // the next event is the one the entity's state names
    expect(family[0].start).toBe(hass.states['calendar.family'].attributes.start_time);
    expect(family[0]).toMatchObject({start: '2026-11-08T14:00:00.000Z', end: '2026-11-08T15:00:00.000Z'});
    // an all-day event has local dates, its end the day after
    expect(week('calendar.recycling')[0]).toMatchObject({
      summary: 'Recycling pickup',
      start: '2026-11-09',
      end: '2026-11-10',
    });
    // only what falls in the window
    expect(
      subscription({
        type: 'calendar/event/subscribe',
        entity_id: 'calendar.family',
        start: '2026-11-09T00:00:00Z',
        end: '2026-11-10T00:00:00Z',
      }).events.map(e => e.summary),
    ).toEqual(['Dentist']);
    expect(week('calendar.unknown')).toEqual([]);
  });

  test('the to-do lists answer `todo/item/list` and push the same items on `todo/item/subscribe`', async () => {
    const {items} = await hass.callWS({type: 'todo/item/list', entity_id: 'todo.shopping_list'});
    expect(items.map(i => i.summary)).toEqual(['Milk', 'Eggs', 'Coffee beans', 'Bread']);
    expect(items.filter(i => i.status === 'needs_action')).toHaveLength(
      Number(hass.states['todo.shopping_list'].state),
    );
    expect(items[2].due).toBe('2026-11-08');
    const heard = [];
    await hass.connection.subscribeMessage(msg => heard.push(msg), {
      type: 'todo/item/subscribe',
      entity_id: 'todo.chores',
    });
    expect(heard).toHaveLength(1);
    expect(heard[0].items.filter(i => i.status === 'needs_action')).toHaveLength(
      Number(hass.states['todo.chores'].state),
    );
    // a subscription the house does not push hears nothing
    await hass.connection.subscribeMessage(msg => heard.push(msg), {type: 'weather/subscribe_forecast'});
    expect(heard).toHaveLength(1);
  });

  test('the bare house gains none', async () => {
    const h = fakeHass.fromHouse(bare);
    for (const domain of KINDS) expect(ofDomain(h, domain), domain).toEqual([]);
    expect(bare.calendars).toEqual({});
    expect(bare.todos).toEqual({});
    expect(await h.callWS({type: 'todo/item/list', entity_id: 'todo.shopping_list'})).toEqual({items: []});
  });
});
