// The outages: five named transforms of the full test house, for the sweep (spec 39), the harness and the fake `hass`.
// Pattern: Test Data Builder with named variations (Freeman and Pryce, Growing Object-Oriented Software; Fowler, ObjectMother), kept in a Registry
// (Fowler, Patterns of Enterprise Application Architecture) that the sweep iterates, so one more entry is one more scenario with no new test.
// An outage is `{name, house, config, recorder}`: a pure function from a house to a house, a patch of the panel's config (an outage of a thing the
// full house does not configure, such as the heat pump, turns it on) and whether the recorder answers.
// Must not: delete an entity (a missing entity is the bare house's subject), read a clock, touch the DOM, mutate its input, or import more than build.mjs.
import {builder} from './build.mjs';

/**
 * @typedef {{state: any, attributes: Record<string, any>, [key: string]: any}} HouseState
 * @typedef {{states: Record<string, any>, [key: string]: any}} OutageHouse
 * @typedef {{name: string, house: (h: any) => any, config: (cfg: any) => any, recorder: 'ok' | 'down'}} Outage
 */

/** What Home Assistant keeps of an entity's attributes when it is unavailable: its looks, not its readings. */
const KEPT = ['friendly_name', 'icon', 'device_class', 'unit_of_measurement', 'supported_features'];

/** @param {Record<string, any> | undefined} attributes */
export const keepNames = attributes =>
  Object.fromEntries(Object.entries(attributes ?? {}).filter(([k]) => KEPT.includes(k)));

/**
 * The state, unavailable, as Home Assistant words it. The two dates are copied as they are: a house holds them as markers that `readHouse` resolves.
 * @param {any} state
 */
export const unavailable = state => ({...state, state: 'unavailable', attributes: keepNames(state.attributes)});

/** The house with these states made unavailable; an id the house does not hold is added first (`add`: its attributes), never skipped. */
function down(house, ids, add = {}) {
  const b = builder(house);
  for (const id of ids) if (!b.data.states[id]) b.add(id, 'unknown', add[id] ?? {});
  for (const id of ids) b.data.states[id] = unavailable(b.data.states[id]);
  return {...house, ...b.data};
}

/** The ids of the full house that begin with `prefix`. */
const idsStarting = (house, prefix) => Object.keys(house.states).filter(id => id.startsWith(prefix));

/** The default ids of the energy challenge provider the panel's config resolves (src/core/entities.ts), and the units its rates carry. */
const CHALLENGE = {
  'sensor.hilo_gateway_hilo_rate_current': {unit_of_measurement: '$/kWh'},
  'sensor.hilo_gateway_hilo_rate_low': {unit_of_measurement: '$/kWh'},
  'sensor.hilo_gateway_hilo_rate_medium': {unit_of_measurement: '$/kWh'},
  'sensor.hilo_gateway_hilo_rate_reward_rate': {unit_of_measurement: '$/kWh'},
  'sensor.hilo_gateway_defi_hilo': {},
  'sensor.hilo_gateway_recompenses_hilo': {},
  'sensor.hilo_gateway': {},
};

const HEAT_PUMP = 'climate.heat_pump';

/** @type {Record<string, Outage>} */
export const OUTAGES = {
  // the kitchen's two light groups and the three bulbs they hold
  'lights-unavailable': {
    name: 'lights-unavailable',
    house: h => down(h, idsStarting(h, 'light.kitchen_')),
    config: cfg => cfg,
    recorder: 'ok',
  },
  // the provider's rates, challenge, rewards and gateway: the full house has none, so they are added, then down
  'challenge-offline': {
    name: 'challenge-offline',
    house: h => down(h, Object.keys(CHALLENGE), CHALLENGE),
    config: cfg => cfg,
    recorder: 'ok',
  },
  // the heat pump is not in the full house either: it is added, then down, and the config names it
  'heat-pump-offline': {
    name: 'heat-pump-offline',
    house: h => down(h, [HEAT_PUMP], {[HEAT_PUMP]: {friendly_name: 'Heat pump', supported_features: 385}}),
    config: cfg => ({...cfg, entities: {...cfg.entities, heat_pump: HEAT_PUMP}}),
    recorder: 'ok',
  },
  // the house and the config as they are: the recorder answers every statistics request with an error
  'recorder-down': {
    name: 'recorder-down',
    house: h => ({...h}),
    config: cfg => cfg,
    recorder: 'down',
  },
  // Home Assistant is starting: everything is unavailable but the sun, which the theme's day and night rule and the tests' clock read
  starting: {
    name: 'starting',
    house: h =>
      down(
        h,
        Object.keys(h.states).filter(id => !id.startsWith('sun.') && !id.startsWith('sensor.sun_')),
      ),
    config: cfg => cfg,
    recorder: 'ok',
  },
};

/**
 * The house with the named outage applied: a new house, the input untouched. Throws on a name the registry does not know, listing those it does.
 * @param {string} name
 * @param {any} house
 */
export const applyOutage = (name, house) => {
  if (!Object.hasOwn(OUTAGES, name))
    throw new Error(`unknown outage "${name}"; the known ones are ${Object.keys(OUTAGES).join(', ')}`);
  return OUTAGES[name].house(house);
};
