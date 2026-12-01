// The house's leak sensors (spec 31, ticket B11): what the entity-kinds provider counts, and what each tile says.
// Pattern: inputs read by a provider (ADR 0025) and pure view functions over them (ADR 0044), table-tested in Node. The tile says Dry, or Leak
// in the alarm's red with the attention glow until the sensor is dry; a tap does nothing and there is no sheet. A wet sensor is also the Security
// entry's alert in the dock, a line and a glow on Home's Security card, and a red Status check in the live pill.
// Must not: send a command, read the clock or the DOM, or word a sensor that is not wet as an alert.
import type {ResolvedConfig} from '../core/config.ts';
import type {PanelHass} from '../core/hass.ts';
import type {Translate} from '../core/i18n/messages.ts';
import type {Names} from '../core/i18n/names.ts';
import {registriesOf} from '../core/registry.ts';
import {isAvailable} from '../core/states.ts';
import {entityKinds} from '../providers/entity-kinds.ts';
import type {TileModel} from '../ui/device-tile-view.ts';

/** One leak sensor as the tiles and the live pill read it. */
export interface LeakInputs {
  id: string;
  name: string;
  areaId: string | null;
  /** The sensor says `on` and can be reached: there is water. */
  wet: boolean;
  available: boolean;
}

/** The leak sensors that count (entity-kinds), with their names and whether they are wet. */
export function readLeaks(
  hass: Pick<PanelHass, 'states' | 'entities' | 'devices' | 'areas'>,
  config: ResolvedConfig,
  names: Names,
): LeakInputs[] {
  const {states} = hass;
  return entityKinds(states, registriesOf(hass), config).leak.map(({id, areaId, nameOwner}) => ({
    id,
    name: names.name(nameOwner),
    areaId,
    wet: states[id].state === 'on',
    available: isAvailable(states[id]),
  }));
}

/** The leak sensors of one area. */
export const leaksInArea = (leaks: readonly LeakInputs[], areaId: string): LeakInputs[] =>
  leaks.filter(leak => leak.areaId === areaId);

/** The ids the leak sensors read: each sensor. */
export const leakIds = (leaks: readonly LeakInputs[]): string[] => leaks.map(leak => leak.id);

/** The sensors that are wet now: Security's alert, Home's glow and the live pill say so for as long as there is one. */
export const wetLeaks = (leaks: readonly LeakInputs[]): LeakInputs[] => leaks.filter(leak => leak.wet);

export interface LeakTile {
  id: string;
  model: TileModel;
}

/** A leak sensor's tile: Dry, or Leak in the alarm's red with the attention glow. A tap does nothing. */
export function leakTile(leak: LeakInputs, t: Translate): LeakTile {
  return {
    id: leak.id,
    model: {
      kind: t('devices.leak.kind'),
      name: leak.name,
      state: t(leak.wet ? 'devices.leak.wet' : 'devices.leak.dry'),
      tone: leak.wet ? 'bad' : 'neutral',
      active: leak.wet,
      attention: leak.wet,
      icon: 'drop',
      unavailable: !leak.available,
    },
  };
}
