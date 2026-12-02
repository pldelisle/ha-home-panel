// loadTile: a load of the house (the water heater, the car's charger, the room heating, the rest of the home) as the words and flags of a figure tile: its name, a line under it, its power now, the icon and the object it wears.
// Pattern: a pure view function over the inputs (Meszaros, the humble object's other half): `<hp-energy-item>` hands what it returns to `<hp-device-tile>` and holds none of it, so what each tile says is a table test in Node (ADR 0005).
// A load is lit while it draws more than the flow's own threshold (`LIVE_KW`), the same rule the rings of the power flow follow; a reading the sensor does not give is the kit's word for none, never a zero.
// Must not: import Lit or the DOM, read an entity (`readEnergy` did), read the clock, or word a string but through `deps.t` and the formatters.
import type {MessageKey} from '../../core/i18n/en.ts';
import {power, temperature, type Formatters} from '../../core/i18n/format.ts';
import type {Translate} from '../../core/i18n/messages.ts';
import {chargerStatusKey} from '../../providers/wallbox.ts';
import type {Tone} from '../../ui/device-tile-view.ts';
import type {IconName} from '../../ui/icons.ts';
import type {ObjectKey} from '../../ui/object-keys.ts';
import type {LoadId} from './dashboard.ts';
import {LIVE_KW} from './flow-layout.ts';
import type {EnergyInputs} from './inputs.ts';

/** What a figure tile of a load says and wears. */
export interface LoadTile {
  id: LoadId;
  name: string;
  /** The line over the name: the state of the load in words. */
  kind: string;
  /** The power now, written with its unit; the kit's word for no reading while the sensor says nothing. */
  state: string;
  /** The load draws power now. */
  active: boolean;
  icon: IconName;
  tone: Tone;
  object: ObjectKey;
}

/** What each load is called, the badge it takes, the object it is drawn as and its tone. */
const LOOK: Record<LoadId, {name: MessageKey; icon: IconName; object: ObjectKey; tone: Tone}> = {
  wh: {name: 'energy.water.title', icon: 'drop', object: 'waterHeater', tone: 'energy'},
  ev: {name: 'energy.tile.ev', icon: 'car', object: 'charger', tone: 'energy'},
  heat: {name: 'energy.tile.heat', icon: 'lflame', object: 'radiator', tone: 'energy'},
  // what is left of the meter is no device: it stays grey, as it is in the flow and the charts
  rest: {name: 'energy.flow.rest', icon: 'house', object: 'plug', tone: 'neutral'},
};

/** The badge a load's tile and sheet wear. */
export const loadIcon = (id: LoadId): IconName => LOOK[id].icon;

/** The load's name as the library and a screen reader say it. */
export const loadName = (id: LoadId, t: Translate): string => t(LOOK[id].name);

/** The load's power now, in kW; null when the house has no reading of it. */
export function loadPower(inputs: EnergyInputs, id: LoadId): number | null {
  const {power: now, wallbox} = inputs;
  switch (id) {
    case 'wh':
      return inputs.water.power;
    case 'ev':
      return wallbox.power ?? now.ev;
    case 'heat':
      return now.rooms.length ? now.heat : null;
    case 'rest':
      return now.rest;
  }
}

/** The line over a load's name: the heater's tank and whether it heats, the charger's status, how many rooms are heating, or what the rest is. */
function kindOf(
  id: LoadId,
  inputs: EnergyInputs,
  kw: number | null,
  {t, fmt}: {t: Translate; fmt: Formatters},
): string {
  switch (id) {
    case 'wh': {
      const state = t(kw !== null && kw > LIVE_KW ? 'energy.heating' : 'energy.idle');
      const {temperature: tank} = inputs.water;
      return tank === null ? state : t('energy.tile.waterLine', {temperature: temperature(fmt, tank), state});
    }
    case 'ev': {
      const {status} = inputs.wallbox;
      if (status === null) return t('energy.unavailable');
      const word = chargerStatusKey(status);
      return word ? t(word) : status;
    }
    case 'heat': {
      const {rooms} = inputs.power;
      return t('energy.roomsOn', {on: rooms.filter(room => room.heating).length, total: rooms.length});
    }
    case 'rest':
      return t('energy.tile.restLine');
  }
}

/** The figure tile of a load for these inputs. */
export function loadTile(id: LoadId, inputs: EnergyInputs, deps: {t: Translate; fmt: Formatters}): LoadTile {
  const kw = loadPower(inputs, id);
  const {name, icon, object, tone} = LOOK[id];
  return {
    id,
    name: deps.t(name),
    kind: kindOf(id, inputs, kw, deps),
    state: kw === null ? deps.t('common.noReading') : power(deps.fmt, kw * 1000),
    active: kw !== null && kw > LIVE_KW,
    icon,
    tone,
    object,
  };
}
