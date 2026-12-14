// readGrid, gridOf and quebecIds: the Québec grid of a house composed into the inputs the model takes, the one memo the page's items share and the ids the page subscribes to.
// Pattern: example-based tests over literal houses (Meszaros, xUnit Test Patterns): a house with no demand sensor has no grid; the weather entity is read only when the house has it; the memo is by the grid's state objects, the config and the formatters.
import {describe, expect, test} from 'vitest';
import {quebecIds} from '../../../../src/features/quebec-grid/ids.ts';
import {gridOf, readGrid} from '../../../../src/features/quebec-grid/inputs.ts';
import {quebecGridIds} from '../../../../src/providers/quebec-grid.ts';
import {entity} from '../../fake-hass.ts';
import {houseOf, storeOf} from '../media/support.ts';

const DEMAND = entity('sensor.quebec_grid_demand', '21271', {unit_of_measurement: 'MW'});
const WEATHER = entity('weather.springfield_forecast', 'cloudy', {temperature: -4});

describe('the inputs', () => {
  test('are none for a house with no demand sensor', () => {
    const store = storeOf(houseOf([], [WEATHER]));
    expect(gridOf(store)).toBeNull();
  });

  test('are none before Home Assistant has answered', () => {
    const store = storeOf(houseOf([], [DEMAND]));
    expect(gridOf({...store, hass: null})).toBeNull();
  });

  test('read the demand and the house’s weather entity', () => {
    const store = storeOf(houseOf([], [DEMAND, WEATHER]));
    const inputs = gridOf(store);
    expect(inputs?.reading.demand).toBe(21271);
    expect(inputs?.weather).toBe('weather.springfield_forecast');
  });

  test('have no weather when the config names an entity the house lacks, or none', () => {
    const hass = houseOf([], [DEMAND]);
    const store = storeOf(hass, {entities: {weather: 'weather.gone'}});
    expect(readGrid(hass.states, store.fmt, store.config)?.weather).toBeNull();
    const none = {entities: {...store.config.entities, weather: null}};
    expect(readGrid(hass.states, store.fmt, none)?.weather).toBeNull();
  });

  test('are read once for a hass, a config and its formatters', () => {
    const store = storeOf(houseOf([], [DEMAND]));
    expect(gridOf(store)).toBe(gridOf(store));
    const other = storeOf(houseOf([], [DEMAND]));
    expect(gridOf(other)).not.toBe(gridOf(store));
    // another config over the same hass reads again
    const again = {...store, config: {...store.config}};
    expect(gridOf(again)).not.toBe(gridOf(store));
  });

  test('are not read again for a new hass whose grid states are the same objects, and are when one of them changed', () => {
    const store = storeOf(houseOf([], [DEMAND]));
    const first = gridOf(store);
    const elsewhere = {...store.hass!, states: {...store.hass!.states, 'light.kitchen': entity('light.kitchen', 'on')}};
    expect(gridOf({...store, hass: elsewhere})).toBe(first);
    const moved = {...store.hass!, states: {...store.hass!.states, [DEMAND.entity_id]: {...DEMAND, state: '21300'}}};
    expect(gridOf({...store, hass: moved})?.reading.demand).toBe(21300);
  });
});

describe('the ids', () => {
  test('are the package’s sensors and the weather entity, once each', () => {
    const store = storeOf(houseOf([], [DEMAND, WEATHER]));
    const ids = quebecIds(store);
    expect(ids).toEqual([...quebecGridIds(), 'weather.springfield_forecast']);
    expect(new Set(ids).size).toBe(ids.length);
  });

  test('are the package’s alone for a house with no weather', () => {
    const store = storeOf(houseOf([], [DEMAND]), {entities: {weather: null}});
    expect(quebecIds(store)).toEqual(quebecGridIds());
  });
});
