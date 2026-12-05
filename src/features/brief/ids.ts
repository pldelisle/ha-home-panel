// briefIds: the entity ids the Morning brief reads, so the store tells its sheet only when one changes.
// Pattern: the union of what `readBrief` reads (the two temperatures' sensors, the car's entities, the challenge and the peaks, the calendars, the door sensors and the person
// entities) with no id twice, after the store's per-element subscription (ADR 0012), as `stackIds` is.
// Must not: read a state's value or the clock, import a feature or the shell, or name an entity id (the providers and the house do).
import {registriesOf} from '../../core/registry.ts';
import type {PanelStore} from '../../core/store.ts';
import {doorMotionSensors} from '../../providers/door-motion.ts';
import {carEntityIds, findCar} from '../../providers/fordpass.ts';
import {homeTemperatureIds} from '../../providers/home-temperatures.ts';
import {personEntities} from '../../providers/people.ts';

/** The sensors read by config key: the Hilo challenge, and Hydro-Québec's five (any of them says the house has the integration; two are its peaks). */
const CONFIG_KEYS = ['defi', 'hq', 'hqPeak', 'hqUpcoming', 'hqProjected', 'hqBill'] as const;

/** The ids the brief reads; none before Home Assistant's first states. */
export function briefIds({hass, config, names}: Pick<PanelStore, 'hass' | 'config' | 'names'>): string[] {
  if (!hass) return [];
  const registries = registriesOf(hass);
  const car = findCar(hass.states);
  const ids = [
    ...homeTemperatureIds(config),
    ...CONFIG_KEYS.map(key => config.entities[key]),
    ...(car ? carEntityIds(car) : []),
    ...Object.keys(hass.states).filter(id => id.startsWith('calendar.')),
    ...doorMotionSensors(hass.states, registries, names)
      .filter(sensor => sensor.kind === 'door')
      .map(sensor => sensor.id),
    ...personEntities(hass.states, config.people).map(person => person.id),
  ];
  return [...new Set(ids.filter((id): id is string => !!id))];
}
