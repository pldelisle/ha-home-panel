// nightModeOn: whether the house is in Night mode (spec 46), the one entity the house keeps on from bedtime to morning; nightModeIds, what the read needs.
// Pattern: a pure rule over states (Bernhardt, functional core); a provider because the idle clock's StandBy and a later Home at night
// both read it (ADR 0025).
// Must not: read the clock, the DOM or `hass` itself, name an entity id, or write the entity (the panel never turns Night mode on or off).
import type {ResolvedConfig} from '../core/config.ts';
import type {HassEntities} from '../core/hass.ts';
import {isAvailable} from '../core/states.ts';

/** The house is in Night mode: the config names the entity, it is available and its state is `on` (a scene's timestamp never is). */
export function nightModeOn(states: HassEntities, config: Pick<ResolvedConfig, 'entities'>): boolean {
  const id = config.entities.night;
  const s = id ? states[id] : undefined;
  return isAvailable(s) && s.state === 'on';
}

/** The ids the read needs: the Night mode entity, or none. */
export function nightModeIds(config: Pick<ResolvedConfig, 'entities'>): string[] {
  return config.entities.night ? [config.entities.night] : [];
}
