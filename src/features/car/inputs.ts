// readCarFeature: the FordPass car and the Wallbox of the house, read into the inputs the model takes.
// Pattern: a composition of readers (ADR 0025): the car from the FordPass provider and the charger from the Wallbox's, so the feature knows no integration's naming;
// a house with no FordPass car reads `car: null`, and the Car tab is hidden for it (the descriptor's `available` asks `findCar`).
// Must not: word anything a person reads, read the clock, or touch the DOM or `hass`.
import type {ResolvedConfig} from '../../core/config.ts';
import type {HassEntities} from '../../core/hass.ts';
import type {Names} from '../../core/i18n/names.ts';
import type {PanelStore} from '../../core/store.ts';
import {findCar, readCar, type CarInputs, type CarRef} from '../../providers/fordpass.ts';
import {hiloChallenge} from '../../providers/hilo.ts';
import {wallbox, type WallboxInputs} from '../../providers/wallbox.ts';

/** The challenge sensor's states in which the grid is being asked to use less: the pre-heat, the reduction itself and `on`. */
const CHALLENGE_RUNNING: ReadonlySet<string> = new Set(['pre_heat', 'reduction', 'on']);
/** The challenge's states that hold the night charge (the EV charging package's rule): its reduction, not its pre-heat. */
const CHALLENGE_HOLDS: ReadonlySet<string> = new Set(['reduction', 'on']);

export interface CarFeatureInputs {
  /** The car's entities, which the commands name; null when the house has no FordPass car. */
  ref: CarRef | null;
  car: CarInputs | null;
  charger: WallboxInputs;
  /** A Hilo challenge is running (its sensor reads `pre_heat`, `reduction` or `on`): turning Charge now on then asks first. */
  challengeRunning: boolean;
  /** The challenge holds the night charge (its sensor reads `reduction` or `on`): the night window is open but the charger may not charge. */
  challengeHolds: boolean;
  /** The charger's power sensor when it is in the states, which the Ask catalog offers as the car's charging energy: what the history sheet's Ask about names (spec 36). */
  charging: string | null;
}

/** The inputs of the house at these states. */
export function readCarFeature(states: HassEntities, config: ResolvedConfig, names: Names): CarFeatureInputs {
  const ref = findCar(states);
  return {
    ref,
    car: ref ? readCar(states, config, names, ref) : null,
    charger: wallbox(states, config),
    challengeRunning: CHALLENGE_RUNNING.has(hiloChallenge(states, config)?.state ?? ''),
    challengeHolds: CHALLENGE_HOLDS.has(hiloChallenge(states, config)?.state ?? ''),
    charging: config.entities.evP && states[config.entities.evP] ? config.entities.evP : null,
  };
}

// the inputs last read for a hass: the page's items each ask whether the house has them, and every item of the page would read the house again for the same hass (Home Assistant hands over a new one for each change)
const memo = new WeakMap<object, {config: object; names: object; inputs: CarFeatureInputs}>();

/**
 * The house's Car inputs as the store has them now, or null before Home Assistant has answered: `readCarFeature` over the store's hass, kept for as long as the hass, the config and the names are the same
 * objects, so a page of eight items that each ask "does the house have this" reads the house once for each change.
 */
export function carOf({hass, config, names}: Pick<PanelStore, 'hass' | 'config' | 'names'>): CarFeatureInputs | null {
  if (!hass) return null;
  const hit = memo.get(hass);
  if (hit && hit.config === config && hit.names === names) return hit.inputs;
  const inputs = readCarFeature(hass.states, config, names);
  memo.set(hass, {config, names, inputs});
  return inputs;
}
