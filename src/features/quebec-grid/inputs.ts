// readGrid: the Québec grid of the house, the package's sensors read into the inputs the model takes, with the feeds' times in the house's zone.
// Pattern: a composition of readers (ADR 0025): the sensors and the feeds from the Québec grid provider, the weather entity (whose temperature the demand chart draws on its own axis) from the config; the feature names no sensor.
// Must not: rate or word anything (the model does), read the clock, or touch the DOM or `hass`.
import type {ResolvedConfig} from '../../core/config.ts';
import type {HassEntities} from '../../core/hass.ts';
import type {PanelStore} from '../../core/store.ts';
import {readQuebecGrid, type GridClock, type QuebecGrid} from '../../providers/quebec-grid.ts';

export interface GridInputs extends QuebecGrid {
  /** The house's weather entity, whose temperature history the demand chart draws on its own axis; null when it has none. */
  weather: string | null;
}

/** The inputs at these states, or null when the house has no demand sensor. */
export function readGrid(
  states: HassEntities,
  clock: GridClock,
  config: Pick<ResolvedConfig, 'entities'>,
): GridInputs | null {
  const grid = readQuebecGrid(states, clock);
  return (
    grid && {
      ...grid,
      weather: config.entities.weather && states[config.entities.weather] ? config.entities.weather : null,
    }
  );
}

// the inputs last read for a hass: the page's items each ask whether the house has them, and every item would read the feeds again for the same hass
const memo = new WeakMap<object, {config: object; fmt: object; inputs: GridInputs | null}>();

/** The house's grid as the store has it now, or null before Home Assistant has answered or for a house with no demand sensor: `readGrid` over the store's hass, kept for as long as the hass, the config and the formatters are the same objects. */
export function gridOf({hass, config, fmt}: Pick<PanelStore, 'hass' | 'config' | 'fmt'>): GridInputs | null {
  if (!hass) return null;
  const hit = memo.get(hass);
  if (hit && hit.config === config && hit.fmt === fmt) return hit.inputs;
  const inputs = readGrid(hass.states, fmt, config);
  memo.set(hass, {config, fmt, inputs});
  return inputs;
}
