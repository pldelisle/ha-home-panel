// quebecIds: the entity ids the Québec grid page reads, so the store tells it only when one of them changes.
// Pattern: the union of what the reads need (the value sensors, the three feeds, the weather entity the demand chart's temperature comes from), with no id twice, after the store's per-element subscription (ADR 0012); it takes the store's public
// members and names no sensor itself: the provider says which they are.
// Must not: read a state's value or the clock, import another feature or the shell, or name an entity id (the provider and the config do).
import type {PanelStore} from '../../core/store.ts';
import {quebecGridIds} from '../../providers/quebec-grid.ts';

/** The package's sensors and the config's weather entity, once each. */
export function quebecIds({config}: Pick<PanelStore, 'config'>): string[] {
  return [...new Set([...quebecGridIds(), ...(config.entities.weather ? [config.entities.weather] : [])])];
}
