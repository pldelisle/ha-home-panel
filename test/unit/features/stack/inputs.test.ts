// readStack and stackIds: what the rules are given and what the stack listens to. The test house gives today's reading; literal
// players, calendars and an Away switch give the corners it does not exercise.
import {describe, expect, test} from 'vitest';
import {registriesOf} from '../../../../src/core/registry.ts';
import {readStack, type StackReading} from '../../../../src/features/stack/inputs.ts';
import {stackIds} from '../../../../src/features/stack/ids.ts';
import {entity, type FakeHass} from '../../fake-hass.ts';
import {FULL_CFG} from '../../../e2e/houses.ts';
import {fullHouse, houseOf, NOW, storeOf} from '../media/support.ts';

const read = (hass: FakeHass, config: unknown = {}, over: Partial<StackReading> = {}) => {
  const store = storeOf(hass, config);
  return readStack(hass.states, registriesOf(hass), store.config, store.names, {
    now: NOW,
    fmt: store.fmt,
    location: {},
    forecast: [],
    history: null,
    admin: false,
    outages: [],
    ...over,
  });
};

describe('readStack', () => {
  test('the test house: its front door, three light tiles, its car, two people, the speaker playing, no Away', () => {
    const inputs = read(fullHouse, FULL_CFG, {location: fullHouse.config});
    expect(inputs.doors.map(d => d.id)).toEqual(['binary_sensor.front_door']);
    expect(inputs.lights.map(l => [l.name, l.on, l.unavailable])).toEqual([
      ['Kitchen', true, []],
      ['Living room', true, []],
      ['Office', true, []],
    ]);
    expect(inputs.people.map(p => p.name)).toEqual(['Alex', 'Sam']);
    expect(inputs.playing).toEqual({place: 'Living room', picture: null, title: 'Test tone', artist: 'Nobody'});
    expect(inputs.away).toBeNull();
    expect(inputs.sun.tomorrow.rise! - inputs.sun.today.rise!).toBeGreaterThan(23 * 36e5);
  });

  test('a light tile lists its unavailable lights with when they stopped', () => {
    const hass = houseOf([['light.lamp', 'unavailable', {}, {area_id: 'den'}]], [], {den: 'Den'});
    expect(read(hass).lights).toEqual([
      {
        name: 'Den',
        unavailable: [{id: 'light.lamp', since: Date.parse(hass.states['light.lamp'].last_changed)}],
        on: false,
      },
    ]);
  });

  test('the television is never the speaker; a Samsung set is preferred; a player in an unnamed area goes by its own name', () => {
    const hass = houseOf(
      [
        ['media_player.tv_a', 'playing', {device_class: 'tv'}, {platform: 'cast', area_id: 'den'}],
        ['media_player.tv_b', 'playing', {device_class: 'tv'}, {platform: 'samsungtv', area_id: 'den'}],
        ['media_player.pod', 'playing', {friendly_name: 'Pod', app_name: 'Radio'}, {platform: 'cast', area_id: 'loft'}],
      ],
      [],
      {den: 'Den'},
    );
    // tv_a is not Samsung, so it is a speaker for the rule, as the legacy `tv()` left it
    expect(read(hass).playing).toMatchObject({place: 'Den'});
    const quiet = houseOf(
      [
        ['media_player.tv', 'playing', {device_class: 'tv'}, {area_id: 'den'}],
        ['media_player.pod', 'playing', {friendly_name: 'Pod', app_name: 'Radio'}, {platform: 'cast', area_id: 'loft'}],
      ],
      [],
      {den: 'Den'},
    );
    expect(read(quiet).playing).toEqual({place: 'Pod', picture: null, title: null, artist: 'Radio'});
  });

  test('events are titled by their message or their calendar; Away reads its switch; tonight is the night entry of today', () => {
    const at = (h: number) => new Date(NOW + h * 36e5);
    // Home Assistant's calendar times have no zone and are read in the house's (the formatters'): written here in it, not the process's own
    const {fmt} = storeOf(fullHouse);
    const local = (d: Date) => `${fmt.isoDay(d)} ${fmt.time24(d)}:00`;
    const hass = houseOf(
      [],
      [
        entity('calendar.family', 'on', {friendly_name: 'Family', start_time: local(at(1)), end_time: local(at(2))}),
        entity('input_boolean.away', 'on'),
      ],
    );
    const forecast = [
      {datetime: NOW, temperature: 5, condition: 'sunny'},
      {datetime: NOW + 6 * 36e5, is_daytime: false, temperature: -2, condition: 'clear-night'},
    ];
    const inputs = read(hass, {entities: {away: 'input_boolean.away'}}, {forecast});
    expect(inputs.events).toEqual([{title: 'Family', start: at(1).getTime(), allDay: false}]);
    expect(inputs.away).toEqual({on: true, since: Date.parse(hass.states['input_boolean.away'].last_changed)});
    expect(inputs.tonight).toBe('clear-night');
    expect(inputs.forecast[0]).toMatchObject({hi: 5, lo: -2});
    expect(read(hass, {entities: {away: 'input_boolean.missing'}}).away).toBeNull();
  });
});

describe('Home Assistant’s backup (spec 49)', () => {
  test('a non-admin, or a house with upkeep off, reads none; an admin over the test house reads a healthy backup', () => {
    expect(read(fullHouse, FULL_CFG, {location: fullHouse.config}).upkeep).toBeNull();
    expect(read(fullHouse, {...FULL_CFG, upkeep: {enabled: false}}, {admin: true}).upkeep).toBeNull();
    const {upkeep} = read(fullHouse, {...FULL_CFG, upkeep: {backup_overdue_days: 10}}, {admin: true});
    expect(upkeep).toMatchObject({overdueDays: 10, backup: {running: false}});
    expect(upkeep?.backup?.lastSuccess).toBe(NOW - 20 * 3600e3);
  });

  test('the stack listens to the backup’s four sensors, and not the updates', () => {
    const ids = stackIds(storeOf(fullHouse, FULL_CFG));
    expect(ids).toContain('sensor.backup_next_scheduled_automatic_backup');
    expect(ids).not.toContain('update.home_panel_update');
    expect(stackIds(storeOf(fullHouse, {...FULL_CFG, upkeep: {enabled: false}}))).not.toContain(
      'sensor.backup_next_scheduled_automatic_backup',
    );
  });
});

describe('the internet', () => {
  test('the test house gives its bridge, its healthy Internet scope and the gateway’s line latency', () => {
    const inputs = read(fullHouse, FULL_CFG, {location: fullHouse.config});
    expect(inputs.health?.scopes.internet).toMatchObject({state: 'healthy'});
    expect(inputs.health?.internet?.lines.map(l => [l.group, l.up])).toEqual([
      ['WAN', true],
      ['WAN2', false],
    ]);
    expect(inputs.latency.map(l => [l.line, l.ms])).toEqual([
      ['primary', 11],
      ['primary', 13],
      ['backup', 38],
    ]);
    expect(inputs.outages).toEqual([]);
    // the firmware the UniFi integration lists: the test house has one waiting on the gateway and the switch up to date
    expect(inputs.updates.map(u => [u.id, u.available])).toEqual([
      ['update.gateway_firmware', true],
      ['update.switch_firmware', false],
    ]);
  });

  test('a house with neither the bridge nor UniFi gives nothing, and the outages are what the history derived', () => {
    const outages = [{from: NOW - 20 * 60_000, to: NOW - 10 * 60_000}];
    const inputs = read(houseOf([], []), {}, {outages});
    expect(inputs.health).toBeNull();
    expect(inputs.latency).toEqual([]);
    expect(inputs.updates).toEqual([]);
    expect(inputs.outages).toBe(outages);
  });
});

describe('stackIds', () => {
  test('follow what the internet’s state reads: the bridge’s Internet sensors and the line latency; the speed and the plan are the speed card’s, the firmware the filler’s', () => {
    const ids = stackIds(storeOf(fullHouse, FULL_CFG));
    for (const id of [
      'sensor.home_health_internet',
      'sensor.home_health_issues',
      'sensor.network_web_v4',
      'sensor.network_web_v6',
      'sensor.network_lines',
      'sensor.network_lines_priority',
      'sensor.network_rtt_cloudflare',
      'sensor.network_rtt_google',
    ])
      expect(ids).toContain(id);
    expect(ids).toEqual(expect.arrayContaining(['sensor.gateway_wan_cloudflare', 'sensor.gateway_wan2_cloudflare']));
    for (const id of [
      'sensor.network_speedtest_download',
      'sensor.network_speedtest_upload',
      'sensor.network_speedtest_ping',
      'sensor.network_speedtest_at',
      'sensor.network_plan_download',
      'sensor.network_plan_upload',
      'update.gateway_firmware',
      'update.switch_firmware',
    ])
      expect(ids).toContain(id);
    // the line's speed now and the drops are the Network page's alone
    for (const id of ['sensor.network_download', 'sensor.network_drops_month']) expect(ids).not.toContain(id);
    // another scope of the bridge is the header's and the Network page's, not the stack's
    expect(ids).not.toContain('sensor.home_health_dns');
  });

  test('follow every heat pump of the house', () => {
    const config = {...FULL_CFG, entities: {heat_pump: ['climate.hvac', 'climate.attic']}};
    expect(stackIds(storeOf(fullHouse, config))).toEqual(expect.arrayContaining(['climate.hvac', 'climate.attic']));
  });

  test('lists what the rules read, once each, and nothing before Home Assistant answers', () => {
    const ids = stackIds(storeOf(fullHouse, FULL_CFG));
    for (const id of [
      'binary_sensor.front_door',
      'light.office_1',
      'media_player.living_room_speaker',
      'person.alex',
      'sensor.house_power',
    ])
      expect(ids).toContain(id);
    expect(new Set(ids).size).toBe(ids.length);
    const tracked = houseOf(
      [],
      [entity('person.alex', 'home', {friendly_name: 'Alex', source: 'device_tracker.alex_phone'})],
    );
    expect(stackIds(storeOf(tracked, {people: ['Alex']}))).toContain('device_tracker.alex_phone');
    expect(stackIds({...storeOf(fullHouse), hass: null})).toEqual([]);
  });
});
