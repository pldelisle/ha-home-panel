// readEnergy: the live power, Hilo, Hydro-Québec, the Wallbox and the water heater of the house, read into the inputs the model takes.
// Pattern: a composition of readers (ADR 0025): the flow, the tier and the charger from the providers, the water heater from the config's two
// sensors and its switch (the provider finds it on their device, so the registries come along), so the feature knows no integration's naming; the water heater's name is the resolver's, picked by the rule of the legacy `whName` (deleted in #239).
// `energyOf` is the store's reading of it, kept for one hass (what the dashboard's items ask).
// Must not: word anything a person reads, read the clock, or touch the DOM or `hass`.
import type {ResolvedConfig} from '../../core/config.ts';
import type {HassEntities, Registries} from '../../core/hass.ts';
import type {Names} from '../../core/i18n/names.ts';
import {registriesOf} from '../../core/registry.ts';
import type {PanelStore} from '../../core/store.ts';
import {hasState, kilowattsOf, numberOf, textAttributeOf} from '../../core/states.ts';
import {hiloChallenge, hiloPresent, hiloRates, hiloRewards, type HiloRates} from '../../providers/hilo.ts';
import {hydroQuebec, type HydroQuebecInputs} from '../../providers/hydro-quebec.ts';
import {powerNow, type PowerNow} from '../../providers/power.ts';
import {wallbox, type WallboxInputs} from '../../providers/wallbox.ts';
import {waterHeaterSwitch, type WaterHeaterSwitch} from '../../providers/water-heater-switch.ts';
import type {RingKey} from './rings.ts';

/** The water heater's own name is its sensor's, without the measurement ("Tank Temperature" is "Tank"): the legacy `whName`'s rule, deleted in #239. */
const MEASUREMENT = /\s*(water heater\s*)?(temperature|température|power|puissance)$/i;

export interface WaterInputs {
  /** The tank's temperature; null when its sensor is unset or reads nothing. */
  temperature: number | null;
  /** The heater's power in kW; null when its sensor is unset or reads nothing. */
  power: number | null;
  /** What the sensor is called without its measurement; empty when neither sensor has a name. */
  name: string;
  /** The house has a water heater: either sensor is in the states, whatever it reads. */
  present: boolean;
  /** What its sheet's Ask about names (spec 36): its energy meter when the house has one, else its power as a measure; null with neither. */
  ask: {entity: string; kind: 'meter' | 'measure'} | null;
  /** The switch that turns it on and off (the config's, else the one on its power sensor's device); null when it has none. */
  switch: WaterHeaterSwitch | null;
}

export interface EnergyInputs {
  power: PowerNow;
  /** The house has a meter: the grid sensor (or its live one) is in the states, whatever it reads, so an unavailable meter is still the page's hero saying "No reading". */
  metered: boolean;
  hilo: HiloRates;
  /** The house has Hilo: its current-rate sensor is in the states. */
  hiloPresent: boolean;
  challenge: {state: string; active: boolean} | null;
  rewards: number | null;
  /** Read for the header and the live pill (spec 22, 24); the card words none of it. */
  hydroQuebec: HydroQuebecInputs | null;
  wallbox: WallboxInputs;
  water: WaterInputs;
  /** The uses an energy ring is drawn for (spec 38): those whose power sensor is in the states (a room's, the water heater's, the charger's), whatever it reads. */
  rings: Record<RingKey, boolean>;
  /** The house's energy meter (`entities.energy_total`) when it is in the states: what the detail sheet's Ask about names (spec 36); null without one. */
  meter: string | null;
}

/** The inputs of the house at these states; the registries find the water heater's switch on its sensors' device (without them, only the config's). */
export function readEnergy(
  states: HassEntities,
  config: ResolvedConfig,
  names: Names,
  registries: Registries = {},
): EnergyInputs {
  const {whT, whP, whE, energy} = config.entities;
  // the first of the two sensors that has a friendly name, resolved: a name in the `names:` block wins
  const named = [whT, whP].find((id): id is string => !!textAttributeOf(states, id, 'friendly_name'));
  return {
    power: powerNow(states, config),
    metered: hasState(states, config.entities.gridLive) || hasState(states, config.entities.grid),
    hilo: hiloRates(states, config),
    hiloPresent: hiloPresent(states, config),
    challenge: hiloChallenge(states, config),
    rewards: hiloRewards(states, config),
    hydroQuebec: hydroQuebec(states, config),
    wallbox: wallbox(states, config),
    water: {
      temperature: numberOf(states, whT),
      power: kilowattsOf(states, whP),
      name: named ? names.name(named).replace(MEASUREMENT, '').trim() : '',
      present: hasState(states, whT) || hasState(states, whP),
      ask:
        whE && hasState(states, whE)
          ? {entity: whE, kind: 'meter'}
          : whP && hasState(states, whP)
            ? {entity: whP, kind: 'measure'}
            : null,
      switch: waterHeaterSwitch(states, registries, config),
    },
    rings: {
      heat: config.rooms.some(room => hasState(states, room.power)),
      wh: hasState(states, whP),
      ev: hasState(states, config.entities.evP),
    },
    meter: energy && hasState(states, energy) ? energy : null,
  };
}

// the inputs last read for a hass: the page's items each ask whether the house has them, and every item of the page would read the house again for the same hass (Home Assistant hands over a new one for each change)
const memo = new WeakMap<object, {config: object; names: object; inputs: EnergyInputs}>();

/**
 * The house's Energy inputs as the store has them now, or null before Home Assistant has answered: `readEnergy` over the store's hass, kept for as long as the hass, the config and the names are the same objects,
 * so a page of a dozen items that each ask "does the house have this" reads the house once for each change.
 */
export function energyOf({hass, config, names}: Pick<PanelStore, 'hass' | 'config' | 'names'>): EnergyInputs | null {
  if (!hass) return null;
  const hit = memo.get(hass);
  if (hit && hit.config === config && hit.names === names) return hit.inputs;
  const inputs = readEnergy(hass.states, config, names, registriesOf(hass));
  memo.set(hass, {config, names, inputs});
  return inputs;
}
