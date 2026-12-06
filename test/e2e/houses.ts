// Panel configs for the made-up house (test/houses/, served by harness.html). Nothing here belongs to a real house.
import {REFERENCE_INSTANT} from '../houses/clock.mjs';
import {automations as houseAutomations} from '../houses/full.mjs';

// the full test house names its energy devices in the config, the way a real install would
export const FULL_CFG = {
  people: ['Alex', 'Sam'],
  entities: {
    grid_power: 'sensor.house_power',
    water_heater_power: 'sensor.water_heater_power',
    water_heater_temperature: 'sensor.water_heater_temperature',
    ev_charger_power: 'sensor.charger_power',
    ev_charger_status: 'sensor.charger_status',
    ev_charger_current: 'number.charger_max_current',
    ev_charger_pause: 'switch.charger_pause',
    ev_charger_lock: 'lock.charger_lock',
    // off in the full house: the StandBy specs turn it on (spec 46)
    night_mode: 'input_boolean.night_mode',
  },
  scenes: ['scene.dinner', 'scene.movie_night'],
  modes: ['input_boolean.kids_bedtime'],
  car: {color: '#B03A2E'},
  // the Network tab's Devices card (spec 27): two clients the house depends on, the desktop (wired, with a link speed) and the printer
  network: {watch: ['device_tracker.desktop', 'device_tracker.printer']},
};

// The display-name dictionary reads both ways, so the English test house read in French shows Salon, Cuisine, Bureau. The
// French visual baselines keep the English names through the public `names:` seam, so that #134 (a minor change, whose
// acceptance says the visual project passes with no baseline update) re-records none; names.spec.ts covers the translated reading.
export const KEEP_ENGLISH_NAMES = Object.fromEntries(
  ['Living room', 'Kitchen', 'Office', 'Bedroom'].map(name => [name, {fr: name}]),
);

// the kitchen's two groups are linked through a switch; the office is linked to the living room with no switch
export const LINK_CFG = {
  ...FULL_CFG,
  split_light_areas: ['kitchen'],
  light_links: [
    {lights: ['light.kitchen_island', 'light.kitchen_sink'], switch: 'input_boolean.kitchen_lights_linked'},
    ['office', 'living_room'],
  ],
};

// the full test house with four pinned sensors (spec 31, B14): a power reading with statistics and the charger's status, which is text, on Home;
// the water heater's temperature with statistics and the car's plug, which is text, in the office
export const PINS_CFG = {
  ...FULL_CFG,
  pins: [
    {entity: 'sensor.house_power', name: 'Grid'},
    {entity: 'sensor.charger_status'},
    {entity: 'sensor.water_heater_temperature', room: 'office', name: 'Tank'},
    {entity: 'sensor.fordpass_test_elvehplug', room: 'office', name: 'Plug', icon: 'bolt'},
  ],
};

// the tabs each screen shows; a tab hidden on purpose (no car, say) is skipped by the tests
export const TABLET_TABS = [
  'home',
  'lights',
  'climate',
  'weather',
  'car',
  'energy',
  'review',
  'air',
  'media',
  'cams',
  'network',
  'auto',
];
export const PHONE_TABS = ['home', 'lights', 'climate', 'car'];

// the screen sizes of the tablet and phone projects (playwright.config.ts uses these too)
export const VIEWPORTS = {
  tablet: {width: 1180, height: 820},
  phone: {width: 393, height: 852},
  /** a monitor or a television: the panel is 1500 px or more */
  wide: {width: 1600, height: 900},
} as const;

// the fake clock most tests start at (a Saturday afternoon, Toronto time), so greetings, the sun, "ago" texts and the day's calendar never move
// (the unit tests start a house at the same instant: test/houses/clock.mjs holds it)
export const AFTERNOON = REFERENCE_INSTANT;

/**
 * An energy dashboard with solar panels, a battery (the Review, spec 45 Review 14), water and gas (Review 15), in the shape `energy/get_prefs` answers: its statistics are invented (`sensor.review_*`), and the long recorder
 * answers them with an invented house's panels and battery (harness.html, `energyCurve`).
 */
export const SOLAR_BATTERY_PREFS = {
  energy_sources: [
    {
      type: 'grid',
      flow_from: [{stat_energy_from: 'sensor.review_grid_in'}],
      flow_to: [{stat_energy_to: 'sensor.review_grid_out'}],
    },
    {type: 'solar', stat_energy_from: 'sensor.review_solar', stat_rate: 'sensor.review_solar_power'},
    {
      type: 'battery',
      stat_energy_from: 'sensor.review_battery_out',
      stat_energy_to: 'sensor.review_battery_in',
      stat_soc: 'sensor.review_battery_soc',
      stat_rate: 'sensor.review_battery_power',
    },
    {type: 'water', stat_energy_from: 'sensor.review_water'},
    {type: 'gas', stat_energy_from: 'sensor.review_gas'},
  ],
  device_consumption: [],
};

/**
 * The automations of the Automations tab's "Why didn't it run?" house (spec 35): the full house's three, ending each in its own
 * way at a set time today (one finished, one stopped by a state check, one failed with an error), a fourth stopped by a numeric
 * check, and two that should have started at a clock time this morning and did not (one switched off before, one switched on
 * only after). Served through `houseOpts.automations`; the end-to-end tests and the `auto-why-*` baselines read it.
 */
export const WHY_AUTOMATIONS = (() => {
  const [sunrise, evening, door] = houseAutomations as {entity_id: string; config: Record<string, unknown>}[];
  return [
    {...sunrise, run: {at: '07:00'}},
    {
      ...evening,
      run: {
        execution: 'failed_conditions',
        at: '09:00',
        results: {
          'condition/0': {result: false},
          'condition/0/entity_id/0': {result: false, state: 'on', wanted_state: 'off'},
        },
      },
    },
    {
      ...door,
      run: {execution: 'error', at: '10:00', lastStep: 'action/0', error: 'Entity light.living_room_1 is unavailable'},
    },
    {
      entity_id: 'automation.water_heater_boost',
      run: {
        execution: 'failed_conditions',
        at: '11:00',
        results: {
          'condition/0': {result: false},
          'condition/0/entity_id/0': {result: false, state: 52.4, wanted_state_below: 45},
        },
      },
      config: {
        id: 'water_heater_boost',
        alias: 'Water heater - boost when cold',
        triggers: [{trigger: 'state', entity_id: 'sensor.water_heater_temperature'}],
        conditions: [{condition: 'numeric_state', entity_id: 'sensor.water_heater_temperature', below: 45}],
        actions: [{action: 'switch.turn_on', target: {entity_id: 'switch.charger_pause'}}],
        mode: 'single',
      },
    },
    {
      entity_id: 'automation.heating_morning',
      noRun: true,
      off: true,
      changedAt: '00:10',
      config: {
        id: 'heating_morning',
        alias: 'Heating - morning setpoints',
        triggers: [{trigger: 'time', at: '06:00:00'}],
        conditions: [],
        actions: [
          {action: 'climate.set_temperature', target: {entity_id: 'climate.living_room'}, data: {temperature: 21}},
        ],
        mode: 'single',
      },
    },
    {
      entity_id: 'automation.kitchen_morning',
      noRun: true,
      changedAt: '08:30',
      config: {
        id: 'kitchen_morning',
        alias: 'Kitchen - lights at breakfast',
        triggers: [{trigger: 'time', at: '07:30:00'}],
        conditions: [],
        actions: [{action: 'light.turn_on', target: {entity_id: 'light.kitchen_sink'}}],
        mode: 'single',
      },
    },
  ];
})();
