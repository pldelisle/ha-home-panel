// The registry of the thirteen subjects (src/shell/features.ts): the order of the rail, the phone's bar, the catalog labels and
// the tab that gives way to Home. Pure data and one pure function, tested with literal inputs.
import {describe, expect, test} from 'vitest';
import {resolveBlur} from '../../src/core/blur.ts';
import {en} from '../../src/core/i18n/en.ts';
import {fr} from '../../src/core/i18n/fr.ts';
import {resolveConfig} from '../../src/core/config.ts';
import {createStore} from '../../src/core/store.ts';
import {airFeature} from '../../src/features/air/index.ts';
import {automationsFeature} from '../../src/features/automations/index.ts';
import {climateFeature} from '../../src/features/climate/index.ts';
import {devicesFeature} from '../../src/features/devices/index.ts';
import {lightsFeature} from '../../src/features/lights/index.ts';
import {energyFeature} from '../../src/features/energy/index.ts';
import {mediaFeature} from '../../src/features/media/index.ts';
import {securityFeature} from '../../src/features/security/index.ts';
import {weatherFeature} from '../../src/features/weather/index.ts';
import * as bare from '../houses/bare.mjs';
import * as full from '../houses/full.mjs';
import {FULL_CFG} from '../e2e/houses.ts';
import {entity, fakeHass} from './fake-hass.ts';
import {FEATURES, UNDER_MORE, isFeatureKey, visibleTab} from '../../src/shell/features.ts';
import {roomList} from '../../src/shell/rooms.ts';
import {FR_MAP} from '../../src/i18n/fr.js';

describe('the registry', () => {
  test('lists the thirteen subjects in dock order: the twelve tabs, and Devices after Media, which has a tab only for a device with no room', () => {
    expect(FEATURES.map(f => f.key)).toEqual([
      'home',
      'lights',
      'climate',
      'weather',
      'car',
      'energy',
      'review',
      'air',
      'media',
      'devices',
      'cams',
      'network',
      'auto',
    ]);
  });

  test('puts Home, Lights, Climate and Car on the phone bar and the rest under More', () => {
    expect(FEATURES.filter(f => f.phoneBar).map(f => f.key)).toEqual(['home', 'lights', 'climate', 'car']);
  });

  test('names each subject by its colour token and a catalog title', () => {
    expect(FEATURES.map(f => f.color)).toEqual([
      'var(--c-grid)',
      'var(--warn)',
      'var(--c-heat)',
      'var(--m-blue)',
      'var(--c-ev)',
      'var(--c-grid)',
      'var(--c-home)',
      'var(--ok)',
      'var(--c-home)',
      'var(--m-blue)',
      'var(--m-purple)',
      'var(--m-teal)',
      'var(--c-heat)',
    ]);
    for (const f of FEATURES) expect(f.title).toBe(f.key === 'cams' ? 'security.title' : `${f.key}.title`);
  });

  // the rail's labels were English words the French layer rewrote with its map; they are catalog messages now and must
  // read the same
  test('reads the rail in French as the rewrite map did', () => {
    const labels: [keyof typeof en, string][] = [
      // Devices has no rail label yet (spec 31, B16), the Review came after the map (spec 45) and so did Network (spec 27): the map never knew them
      ...FEATURES.filter(f => f.key !== 'devices' && f.key !== 'review' && f.key !== 'network').map(
        f => [f.title, en[f.title]] as [keyof typeof en, string],
      ),
    ];
    // the More sheet's Close button, which the sheet draws from the catalog (its title, line and the bar's More left the map
    // after a byte comparison; the French baseline of the sheet holds them)
    labels.push(['more.close', en['more.close']]);
    for (const [key, english] of labels) expect(fr[key], key).toBe(FR_MAP[english]);
  });

  test('says More as the rewrite map did, on the bar and in the sheet', () => {
    expect(fr['more.title']).toBe('Plus');
    expect(fr['nav.more']).toBe(fr['more.title']);
  });

  test('lists under More the subjects the phone bar does not hold (Devices is hidden there by its `available`)', () => {
    expect(UNDER_MORE.map(f => f.key)).toEqual([
      'weather',
      'energy',
      'review',
      'air',
      'media',
      'devices',
      'cams',
      'network',
      'auto',
    ]);
  });
});

describe('isFeatureKey', () => {
  test('knows the thirteen keys and nothing else', () => {
    expect(FEATURES.every(f => isFeatureKey(f.key))).toBe(true);
    expect(isFeatureKey('phone')).toBe(false);
    expect(isFeatureKey('')).toBe(false);
  });
});

describe('visibleTab', () => {
  test('shows the tab asked for when the house shows it', () => {
    expect(visibleTab('car', {car: true})).toBe('car');
  });

  test('counts a subject nobody answered for as shown', () => {
    expect(visibleTab('weather', {})).toBe('weather');
  });

  test('falls back to Home when the house hides the tab', () => {
    expect(visibleTab('car', {car: false, climate: true})).toBe('home');
  });

  test('falls back to Home for a tab the panel does not have', () => {
    expect(visibleTab('phone', {})).toBe('home');
    expect(visibleTab('', {})).toBe('home');
  });
});

describe('the Weather descriptor', () => {
  const store = (house?: ReturnType<typeof fakeHass.fromHouse>) => {
    const s = createStore({defaultTimeZone: 'America/Toronto', resolve: resolveConfig});
    if (house) s.setHass(house);
    return s;
  };
  const weather = FEATURES.find(f => f.key === 'weather')!;

  test("is the registry's own, always shown, keeps its pane behind its two sheets, and binds the pane to the sheet host's answers: the request of the card sheet that is open, and whether the Radar is", () => {
    expect(weather).toBe(weatherFeature);
    expect(weather.available).toBeUndefined();
    expect(weather.detailSheet).toBeUndefined();
    expect(weather.overSheets).toEqual(['weather.sheet', 'weather.radar']);
    const pane = (open: string | null, detail?: unknown) =>
      weather.pane({
        store: store(),
        sheetOpen: id => id === open,
        sheetDetail: id => (id === open ? detail : undefined),
        attention: 0,
      });
    expect(pane(null).values).toEqual([undefined, false]);
    expect(pane('weather.sheet', {kind: 'wind', day: '2026-11-08'}).values).toEqual([
      {kind: 'wind', day: '2026-11-08', chart: undefined},
      false,
    ]);
    expect(pane('weather.radar').values).toEqual([undefined, true]);
    // a request that names no kind of the table opens nothing the pane could draw
    expect(pane('weather.sheet', {kind: 'rain'}).values).toEqual([undefined, false]);
  });

  test('says the temperature and the condition under More, and nothing before the house has been heard', () => {
    expect(
      weather.summary?.({
        store: store(fakeHass.fromHouse(full)),
        sheetOpen: () => false,
        sheetDetail: () => undefined,
        attention: 0,
      }),
    ).toBe('4.2° · Mainly sunny');
    expect(
      weather.summary?.({store: store(), sheetOpen: () => false, sheetDetail: () => undefined, attention: 0}),
    ).toBeNull();
  });
});

describe('the Media descriptor', () => {
  const env = (hass?: ReturnType<typeof fakeHass.fromHouse>) => {
    const store = createStore({defaultTimeZone: 'America/Toronto', resolve: resolveConfig});
    if (hass) store.setHass(hass);
    return {
      store,
      sheetOpen: () => false,
      sheetDetail: () => undefined,
      attention: 0,
    };
  };

  test("is the registry's own and always shown", () => {
    expect(FEATURES.find(f => f.key === 'media')).toBe(mediaFeature);
    expect(mediaFeature.available).toBeUndefined();
  });

  // the More sheet's baselines read the legacy line, which leaves the input out: the brief, not the pane's sub-line
  test('says the television and the speakers that play under More, and nothing before the house has been heard', () => {
    expect(mediaFeature.summary?.(env(fakeHass.fromHouse(full)))).toBe('TV on · 1 playing');
    expect(mediaFeature.summary?.(env())).toBeNull();
  });
});

describe('the Air descriptor', () => {
  const env = (hass?: ReturnType<typeof fakeHass.fromHouse>) => {
    const store = createStore({defaultTimeZone: 'America/Toronto', resolve: resolveConfig});
    if (hass) store.setHass(hass);
    return {
      store,
      sheetOpen: () => false,
      sheetDetail: () => undefined,
      room: null,
      attention: 0,
    };
  };

  test("is the registry's own and always shown, and binds its pane to the sheet host's answers: the detail's and the outside air's `open`, and the reading whose history is open", () => {
    expect(FEATURES.find(f => f.key === 'air')).toBe(airFeature);
    expect(airFeature.available).toBeUndefined();
    // a dashboard: its three sheets are over the screen on every shape, and none is the tab's detail
    expect(airFeature.detailSheet).toBeUndefined();
    expect(airFeature.overSheets).toEqual(['air.detail', 'air.history', 'air.outside']);
    expect(airFeature.dashboard).toBeDefined();
    expect(airFeature.items?.map(kind => kind.prefix)).toEqual([
      'air:room:',
      'air:metric:',
      'air:outside',
      'air:pollen:',
    ]);
    const pane = (open: string | null, detail?: unknown) =>
      airFeature.pane({...env(), sheetOpen: id => id === open, sheetDetail: id => (id === open ? detail : undefined)});
    const request = {metric: 'co2', room: 'fan.office_purifier'};
    expect(pane(null).values).toEqual([false, false, undefined]);
    expect(pane('air.detail').values).toEqual([true, false, undefined]);
    expect(pane('air.outside').values).toEqual([false, true, undefined]);
    // the request the tile sent is handed on as it is, the same object, so the pane is not asked to draw it again
    expect(pane('air.history', request).values[2]).toBe(request);
    // a request that names no reading of the table, or no room, opens nothing the pane could draw
    expect(pane('air.history', {metric: 'temperature', room: 'fan.office_purifier'}).values[2]).toBeUndefined();
    expect(pane('air.history', {metric: 'co2'}).values[2]).toBeUndefined();
  });

  test("has a room part: the areas of its purifiers, the room's humidity for the header, and nothing before the house has been heard", () => {
    expect(airFeature.room?.areas(env())).toEqual([]);
    expect(airFeature.room?.areas(env(fakeHass.fromHouse(full)))).toEqual(['office']);
    expect(airFeature.room?.chip?.(env(fakeHass.fromHouse(full)), 'office')).toBe('38 %');
    expect(airFeature.room?.chip?.(env(fakeHass.fromHouse(full)), 'kitchen')).toBeNull();
    expect(airFeature.room?.chip?.(env(), 'office')).toBeNull();
  });

  // the More sheet's baselines read the legacy word ("Moderate"), not the pane's sub-line ("1 purifier · Moderate"): `airBrief` words the first, the pane the second
  test("says the worst room's level under More, and nothing before the house has been heard", () => {
    expect(airFeature.summary?.(env(fakeHass.fromHouse(full)))).toBe('Moderate');
    expect(airFeature.summary?.(env())).toBeNull();
  });
});

describe('the Energy descriptor', () => {
  const env = (open: string | null = null, hass?: ReturnType<typeof fakeHass.fromHouse>) => {
    const store = createStore({defaultTimeZone: 'America/Toronto', resolve: resolveConfig});
    store.setPanelConfig(FULL_CFG);
    if (hass) store.setHass(hass);
    return {store, sheetOpen: (id: string) => id === open, sheetDetail: () => undefined, attention: 0};
  };

  test("is the registry's own and always shown, has no detail sheet, and binds its pane to the sheet host's answers: the history's `open`, then the water heater's, Hilo's and a load's", () => {
    expect(FEATURES.find(f => f.key === 'energy')).toBe(energyFeature);
    expect(energyFeature.available).toBeUndefined();
    expect(energyFeature.detailSheet).toBeUndefined();
    expect(energyFeature.overSheets).toEqual([
      'energy.detail',
      'energy.water',
      'energy.hilo',
      'energy.load',
      'energy.rings',
    ]);
    const flags = (open: string | null) => {
      const values = energyFeature.pane(env(open)).values;
      return [values[0], values[2], values[3], values[4], values[6]];
    };
    expect(flags(null)).toEqual([false, false, false, false, false]);
    expect(flags('energy.detail')).toEqual([true, false, false, false, false]);
    expect(flags('energy.water')).toEqual([false, true, false, false, false]);
    expect(flags('energy.hilo')).toEqual([false, false, true, false, false]);
    expect(flags('energy.load')).toEqual([false, false, false, true, false]);
    expect(flags('energy.rings')).toEqual([false, false, false, false, true]);
  });

  // the More sheet's baselines read the legacy word ("3.24 kW now"), not the pane's sub-line; watts under a kilowatt
  test("says the grid's power now under More, and nothing before the house has been heard", () => {
    const house = fakeHass.fromHouse(full);
    expect(energyFeature.summary?.(env(null, house))).toBe('3.2\u00a0kW now');
    house.states['sensor.house_power'] = {...house.states['sensor.house_power'], state: '850'};
    expect(energyFeature.summary?.(env(null, fakeHass.fromHouse(full, {states: house.states})))).toBe('850\u00a0W now');
    delete house.states['sensor.house_power'];
    expect(energyFeature.summary?.(env(null, fakeHass.fromHouse(full, {states: house.states})))).toBeNull();
    expect(energyFeature.summary?.(env())).toBeNull();
  });
});

describe('the Security descriptor', () => {
  const env = (hass?: ReturnType<typeof fakeHass.fromHouse>) => {
    const store = createStore({defaultTimeZone: 'America/Toronto', resolve: resolveConfig});
    if (hass) store.setHass(hass);
    return {store, sheetOpen: () => false, sheetDetail: () => undefined, attention: 0};
  };

  // the short word ("Closed · motion"), not the pane's line
  test('says the doors and the motion under More, and nothing before the house has been heard', () => {
    const house = fakeHass.fromHouse(full);
    expect(securityFeature.summary?.(env(house))).toBe('Closed · motion');
    house.states['binary_sensor.front_door'] = {...house.states['binary_sensor.front_door'], state: 'on'};
    house.states['binary_sensor.hall_motion'] = {...house.states['binary_sensor.hall_motion'], state: 'off'};
    expect(securityFeature.summary?.(env(fakeHass.fromHouse(full, {states: house.states})))).toBe('1 open');
    expect(securityFeature.summary?.(env())).toBeNull();
  });

  // spec 31: an alarm going off, or a leak sensor that is wet, makes the Security entry glow and say it
  test('says the alarm is going off, and nothing while it is not or before the house has been heard', () => {
    const house = fakeHass.fromHouse(full);
    expect(securityFeature.alert?.(env(house))).toBeNull();
    house.states['alarm_control_panel.house_alarm'] = {
      ...house.states['alarm_control_panel.house_alarm'],
      state: 'triggered',
    };
    expect(securityFeature.alert?.(env(fakeHass.fromHouse(full, {states: house.states})))).toBe('Alarm triggered');
    expect(securityFeature.alert?.(env())).toBeNull();
  });

  test('says a leak while a sensor is wet, and the alarm first when both', () => {
    const house = fakeHass.fromHouse(full);
    house.states['binary_sensor.kitchen_sink_leak'] = {
      ...house.states['binary_sensor.kitchen_sink_leak'],
      state: 'on',
    };
    expect(securityFeature.alert?.(env(house))).toBe('Water leak');
    house.states['alarm_control_panel.house_alarm'] = {
      ...house.states['alarm_control_panel.house_alarm'],
      state: 'triggered',
    };
    expect(securityFeature.alert?.(env(fakeHass.fromHouse(full, {states: house.states})))).toBe('Alarm triggered');
  });
});

describe('the Automations descriptor', () => {
  const env = (open: string | null) => {
    const store = createStore({defaultTimeZone: 'America/Toronto', resolve: resolveConfig});
    store.setPanelConfig(FULL_CFG);
    return {store, sheetOpen: (id: string) => id === open, sheetDetail: () => undefined, attention: 0};
  };

  // a phone's row opens that automation's flow in a sheet the pane draws; the pane stays the tab, so there is no `overSheets`
  test("binds its pane to the sheet host's answer for the flow's sheet", () => {
    expect(FEATURES.find(f => f.key === 'auto')).toBe(automationsFeature);
    expect(automationsFeature.pane(env(null)).values).toEqual([false]);
    expect(automationsFeature.pane(env('automations.flow')).values).toEqual([true]);
  });

  // the Blur setting gives way to Light in this pane, on WebKit, where a live blur ghosts the flow charts (spec 30, ADR 0042): the rule names the pane by the
  // registry's key, so a key that moved would turn the protection off without a test of the rule alone noticing
  test('is the one section whose key makes WebKit draw Light in place of Live', () => {
    const context = {reducedTransparency: false, webkit: true};
    const drawn = FEATURES.filter(f => resolveBlur('live', {...context, section: f.key}) === 'light').map(f => f.key);
    expect(drawn).toEqual([automationsFeature.key]);
    expect(resolveBlur('live', {...context, webkit: false, section: automationsFeature.key})).toBe('live');
  });
});

describe('the rooms of the registry', () => {
  const env = (house?: ReturnType<typeof fakeHass.fromHouse>) => {
    const store = createStore({defaultTimeZone: 'America/Toronto', resolve: resolveConfig});
    if (house) store.setHass(house);
    return {store, sheetOpen: () => false, sheetDetail: () => undefined, room: null};
  };

  test('Lights, Climate, Air, Media, Devices and Security have a room part; Lights and Media give no reading for the header', () => {
    expect(FEATURES.filter(f => f.room).map(f => f.key)).toEqual([
      'lights',
      'climate',
      'air',
      'media',
      'devices',
      'cams',
    ]);
    expect(lightsFeature.room).not.toHaveProperty('chip');
    expect(mediaFeature.room).not.toHaveProperty('chip');
    expect(climateFeature.room).toHaveProperty('chip');
  });

  test('Climate lists the areas of its thermostats and reads a room’s temperature, and neither before the house has been heard', () => {
    expect(climateFeature.room?.areas(env())).toEqual([]);
    expect(climateFeature.room?.chip?.(env(), 'office')).toBeNull();
    const e = env(fakeHass.fromHouse(full));
    expect([...(climateFeature.room?.areas(e) ?? [])].sort()).toEqual(['bedroom', 'garage', 'living_room', 'office']);
    expect(climateFeature.room?.chip?.(e, 'office')).toBe('20.4°');
    expect(climateFeature.room?.chip?.(e, 'kitchen')).toBeNull();
  });

  test('Media lists the areas of its speakers and of its television, and draws its sheet over a room view', () => {
    expect(mediaFeature.room?.areas(env())).toEqual([]);
    expect(mediaFeature.room?.areas(env(fakeHass.fromHouse(full)))).toEqual(['living_room']);
    expect(mediaFeature.overSheets).toEqual(['media.controls']);
  });

  test('Lights lists the areas of its lights, and none before the house has been heard', () => {
    expect(lightsFeature.room?.areas(env())).toEqual([]);
    expect(lightsFeature.room?.areas(env(fakeHass.fromHouse(full)))).toEqual(['kitchen', 'living_room', 'office']);
  });

  test("the test house's rooms are the areas of its lights and thermostats, by display name", () => {
    const e = env(fakeHass.fromHouse(full));
    expect(roomList(FEATURES, e, e.store.names, 'en-CA')).toEqual([
      {areaId: 'bedroom', name: 'Bedroom'},
      {areaId: 'garage', name: 'Garage'},
      {areaId: 'kitchen', name: 'Kitchen'},
      {areaId: 'living_room', name: 'Living room'},
      {areaId: 'office', name: 'Office'},
    ]);
  });
});

describe('the Security part of a room view', () => {
  const env = (house?: ReturnType<typeof fakeHass.fromHouse>) => {
    const store = createStore({defaultTimeZone: 'America/Toronto', resolve: resolveConfig});
    if (house) store.setHass(house);
    return {store, sheetOpen: () => false, sheetDetail: () => undefined, room: null};
  };

  test('lists the areas of the door and motion sensors, then of the locks, and none before the house has been heard', () => {
    expect(securityFeature.room?.areas(env())).toEqual([]);
    expect(securityFeature.room?.areas(env(fakeHass.fromHouse(full)))).toEqual([
      'living_room',
      'office',
      'kitchen',
      'garage',
    ]);
  });
});

describe('the Devices part of a room view', () => {
  const env = (house?: ReturnType<typeof fakeHass.fromHouse>) => {
    const store = createStore({defaultTimeZone: 'America/Toronto', resolve: resolveConfig});
    if (house) {
      store.setPanelConfig(FULL_CFG);
      store.setHass(house);
    }
    return {store, sheetOpen: () => false, sheetDetail: () => undefined, room: null, rooms: [], roomCards: false};
  };

  test('lists the areas of the devices no other subject places (the garage door is Security’s), shown with no tab', () => {
    expect(devicesFeature.room?.areas(env())).toEqual([]);
    expect(devicesFeature.room?.areas(env(fakeHass.fromHouse(full)))).toEqual([
      'living_room',
      'bedroom',
      'kitchen',
      'office',
      'garage',
    ]);
    expect(devicesFeature.room?.shown?.(env())).toBe(true);
    expect(devicesFeature.overSheets).toEqual([
      'devices.cover',
      'devices.fan',
      'devices.vacuum',
      'devices.humidifier',
      'devices.waterHeater',
      'devices.valve',
      'devices.timer',
      'devices.todo',
      'devices.calendar',
      'devices.battery',
    ]);
  });

  test('its tab shows only while a device has no other home: none in the test house, the bare house or before the house answers', () => {
    expect(devicesFeature.available?.(env())).toBe(false);
    expect(devicesFeature.available?.(env(fakeHass.fromHouse(full)))).toBe(false);
    expect(devicesFeature.available?.(env(fakeHass.fromHouse(bare)))).toBe(false);
  });

  test('a plug, a blind or a vacuum with no area brings the tab; a lock, a calendar, a battery or a helper with no area does not', () => {
    const house = fakeHass.fromHouse(full);
    const withState = (id: string, state: string, attributes: Record<string, unknown> = {}) =>
      fakeHass({
        ...house,
        states: {...house.states, [id]: entity(id, state, attributes)},
        entities: {...house.entities, [id]: {entity_id: id, platform: 'test'}},
      });
    expect(devicesFeature.available?.(env(withState('switch.shed_plug', 'on')))).toBe(true);
    expect(devicesFeature.available?.(env(withState('cover.shed_blind', 'open', {device_class: 'blind'})))).toBe(true);
    expect(devicesFeature.available?.(env(withState('vacuum.shed', 'docked')))).toBe(true);
    // a garage door is Security's, a lock is Security's, a calendar, a list and a battery are Home's, and a helper with no area does not count at all
    expect(devicesFeature.available?.(env(withState('cover.shed_door', 'open', {device_class: 'garage'})))).toBe(false);
    expect(devicesFeature.available?.(env(withState('lock.shed', 'locked')))).toBe(false);
    expect(devicesFeature.available?.(env(withState('calendar.shed', 'off')))).toBe(false);
    expect(devicesFeature.available?.(env(withState('input_boolean.shed', 'on')))).toBe(false);
  });

  test('its rooms are in the house’s list though it has no tab', () => {
    const e = env(fakeHass.fromHouse(full));
    const rooms = roomList([devicesFeature], e, e.store.names, 'en').map(r => r.areaId);
    expect(rooms).toEqual(['bedroom', 'garage', 'kitchen', 'living_room', 'office']);
  });
});

describe('the dock actions of the registry (spec 50)', () => {
  const env = () => {
    const store = createStore({defaultTimeZone: 'America/Toronto', resolve: resolveConfig});
    store.setHass(fakeHass.fromHouse(full));
    return {store, sheetOpen: () => false, sheetDetail: () => undefined, attention: 0} as unknown as Parameters<
      NonNullable<typeof lightsFeature.dockActions>
    >[0];
  };

  test('only Lights and Media declare them', () => {
    expect(FEATURES.filter(f => f.dockActions).map(f => f.key)).toEqual(['lights', 'media']);
  });

  test("Lights answers All off, then the test house's scenes alphabetically (its config lists no scenes:)", () => {
    expect(lightsFeature.dockActions?.(env()).map(a => a.id)).toEqual([
      'lights.allOff',
      'scene.scene.dinner',
      'scene.scene.movie_night',
    ]);
  });

  test('Media answers Pause Living room', () => {
    expect(mediaFeature.dockActions?.(env()).map(a => a.label)).toEqual(['Pause Living room']);
  });
});
