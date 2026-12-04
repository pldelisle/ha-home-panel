// Panel configs for the made-up house (test/houses/, served by harness.html). Nothing here belongs to a real house.
import {REFERENCE_INSTANT} from '../houses/clock.mjs';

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
