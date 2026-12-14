// readGrid: the Québec grid of the house, the package's sensors read into the inputs the model takes, with the feeds' times in the house's zone.
// Pattern: a composition of readers (ADR 0025): the sensors and the feeds from the Québec grid provider, the weather entity (whose temperature the demand chart draws on its own axis) from the config; the feature names no sensor.
// Must not: rate or word anything (the model does), read the clock, or touch the DOM or `hass`.
import type {ResolvedConfig} from '../../core/config.ts';
import type {HassEntities} from '../../core/hass.ts';
import type {PanelStore} from '../../core/store.ts';
import {readQuebecGrid, type GridClock, type QuebecGrid} from '../../providers/quebec-grid.ts';
import {quebecIds} from './ids.ts';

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

// the inputs last read, by the state objects they were read from: Home Assistant hands a new hass at every change anywhere in the house, but a state object of the grid's ids is the same object until that entity changes,
// so the feeds' ~200 rows each are parsed again only when one of the package's sensors (or the weather entity) has moved; the availability, the More word, the bar and every item ask for the same answer
let last: {states: readonly unknown[]; config: object; fmt: object; inputs: GridInputs | null} | null = null;

/** The house's grid as the store has it now, or null before Home Assistant has answered or for a house with no demand sensor: `readGrid` over the store's hass, kept for as long as the grid's state objects, the config and the formatters are the same. */
export function gridOf({hass, config, fmt}: Pick<PanelStore, 'hass' | 'config' | 'fmt'>): GridInputs | null {
  if (!hass) return null;
  const states = quebecIds({config}).map(id => hass.states[id]);
  if (
    last &&
    last.config === config &&
    last.fmt === fmt &&
    last.states.length === states.length &&
    states.every((state, index) => state === last!.states[index])
  )
    return last.inputs;
  const inputs = readGrid(hass.states, fmt, config);
  last = {states, config, fmt, inputs};
  return inputs;
}
