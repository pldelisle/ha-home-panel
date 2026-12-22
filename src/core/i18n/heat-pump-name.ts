// The name a heat pump is shown under: "Heat pump" for a house's only one, else the name the house gave it, its area's, or Home Assistant's own.
// Pattern: a pure function at the language seam (ADR 0013), as `roomName` beside it: the inputs come from a provider, the names from the resolver and the words from `t`.
// Must not: read the states or the registry, take a language from anywhere but the caller, or word anything but through `t`.
import type {Names} from './names.ts';
import type {Translate} from './messages.ts';

/** What the rule reads of a heat pump: the provider's `HeatPumpInputs` has these. */
export interface HeatPumpNameInputs {
  /** The climate entity's id, which the config's `names:` block may name. */
  id: string;
  /** The entity's `friendly_name`; `''` when it has none. */
  friendlyName: string;
  /** The area the unit sits in; `''` when it has none. */
  areaId: string;
}

/**
 * `all` is every heat pump of the house. Of several, a unit is the name the `names:` block gives it, else its area's ("Living room heat pump") when no other unit sits there,
 * else Home Assistant's name for it: a maker's model says less to a household than the room does.
 */
export function heatPumpName(
  pump: HeatPumpNameInputs,
  all: readonly HeatPumpNameInputs[],
  {names, t}: {names: Names; t: Translate},
): string {
  if (all.length < 2) return t('climate.heatPump');
  const {id, friendlyName, areaId} = pump;
  const named = names.name(id);
  if (named !== (friendlyName || id)) return named;
  if (areaId && all.every(other => other.id === id || other.areaId !== areaId))
    return t('room.heatPump', {name: names.name(areaId)});
  return named;
}
