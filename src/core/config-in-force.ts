// What is in force: the value each option of the config has as the panel reads it, so that House settings can draw an option the config leaves out
// as it is (a switch that is on by default drawn on, a sensor the panel finds by itself named) and not as an empty control.
// Pattern: a table of lenses over the resolved config (a path to a pure getter), beside the descriptor table; the resolver stays the one place a default is decided
// (Fowler, "Special Case" is avoided: no second copy of a default lives here but the comfort pair's, which the comfort module owns).
// Must not: decide a default (`resolveConfig` and `comfortRanges` do), touch the DOM or a global, mutate the draft, or word anything.
import {comfortRanges, type TemperatureUnit} from './comfort.ts';
import {ENTITY_ALIAS, resolveConfig, type ConfigStates, type ResolvedConfig} from './config.ts';

/** A decimal hour (22, 6.5) as the config writes a time of day (`22:00`, `06:30`). */
const timeOf = (hour: number): string => {
  const minutes = Math.round(hour * 60);
  return `${String(Math.floor(minutes / 60) % 24).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
};

type Read = (r: ResolvedConfig, unit: TemperatureUnit) => unknown;

/** The options that have a value while the config says nothing of them, each by its descriptor's path. An option not listed has none: left out, it is simply absent. */
const READS: Readonly<Record<string, Read>> = {
  wallpaper: r => r.wallpaper,
  home_sentence: r => r.homeSentence,
  anomaly_notes: r => r.anomalyNotes,
  'comfort.temperature_low': (r, unit) => comfortRanges(r.comfort, unit).temperature[0],
  'comfort.temperature_high': (r, unit) => comfortRanges(r.comfort, unit).temperature[1],
  'comfort.humidity_low': (r, unit) => comfortRanges(r.comfort, unit).humidity[0],
  'comfort.humidity_high': (r, unit) => comfortRanges(r.comfort, unit).humidity[1],
  'lights_key.bring_back': r => r.lightsKey.bringBack,
  'lights_key.remember_hours': r => r.lightsKey.rememberMs / 3_600_000,
  'devices.battery_low': r => r.devices.batteryLow,
  'idle_stack.enabled': r => r.stack.on,
  'idle_stack.sunrise_lights_off': r => r.stack.sunriseOff,
  'morning_brief.enabled': r => r.brief.on,
  'morning_brief.sleep_from': r => timeOf(r.brief.sleepFrom),
  'review.open_meteo': r => r.review.openMeteo,
  'review.max_hour_kwh': r => r.review.maxHourKwh,
  'review.year_start': r => r.review.yearStart,
  'upkeep.enabled': r => r.upkeep.enabled,
  'upkeep.backup_overdue_days': r => r.upkeep.backupOverdueDays,
};

const ENTITIES = 'entities.';

/**
 * The value in force at a descriptor's path for this draft, in this house: what the draft says where it says something, else the default, else (for a sensor)
 * the entity the panel finds by itself when Home Assistant has it. Undefined for an option that has no value unless written.
 */
export function inForce(
  draft: unknown,
  states: ConfigStates | null | undefined,
  unit: TemperatureUnit,
): (path: string) => unknown {
  const resolved = resolveConfig(draft, states);
  return path => {
    if (path.startsWith(ENTITIES)) {
      const name = path.slice(ENTITIES.length);
      const id = resolved.entities[ENTITY_ALIAS[name] || name];
      // a default id Home Assistant does not have is not in force: the card that reads it shows nothing
      return typeof id === 'string' && states?.[id] ? id : undefined;
    }
    return READS[path]?.(resolved, unit);
  };
}
