// readBrief: what the Morning brief's rules read of the house at the wake, composed from the providers (spec 34, ADR 0062).
// Pattern: a composition of readers at one place (ADR 0025), a smaller `readStack`: today's forecast row (`foldForecastDays`), the two temperatures, the car, the Hilo challenge
// and Hydro-Québec's peak, today's events, the sun at the house, the door sensors (never a motion sensor) and the people's person entities. The one file that knows which providers the brief reads.
// Must not: import another feature, word anything a person reads, read the clock (`now` is passed in), or touch the DOM or `hass`.
import type {ResolvedConfig} from '../../core/config.ts';
import type {HassEntities, PanelHass, Registries} from '../../core/hass.ts';
import type {Formatters} from '../../core/i18n/format.ts';
import type {Names} from '../../core/i18n/names.ts';
import {sunTimes, type SunTimes} from '../../core/sun.ts';
import {todaysEvents} from '../../providers/calendar.ts';
import {doorMotionSensors} from '../../providers/door-motion.ts';
import {foldForecastDays} from '../../providers/environment-canada.ts';
import {findCar, readCar, type CarInputs} from '../../providers/fordpass.ts';
import {hiloChallenge, type HiloChallenge} from '../../providers/hilo.ts';
import {readHomeTemperatures, type HomeTemperatures} from '../../providers/home-temperatures.ts';
import {hydroQuebec, type HydroQuebecInputs} from '../../providers/hydro-quebec.ts';
import {personEntities, type PersonEntity} from '../../providers/people.ts';
import type {ForecastDay, ForecastEntry} from '../../providers/weather-source.ts';

/** One of today's events as the brief says it. */
export interface BriefEvent {
  /** The event's title, else the calendar's name. */
  title: string;
  start: number;
  allDay: boolean;
}

/** A door sensor as the night's rule reads it: its id, whose history is asked, and its display name. */
export interface BriefDoor {
  id: string;
  name: string;
}

export interface BriefInputs {
  /** The instant the brief is read at, in milliseconds. */
  now: number;
  /** Today's row of the daily forecast; null when the forecast has none. */
  today: ForecastDay | null;
  temperatures: HomeTemperatures;
  car: CarInputs | null;
  challenge: HiloChallenge | null;
  hydroQuebec: HydroQuebecInputs | null;
  events: BriefEvent[];
  /** Today's sun at the house. */
  sun: SunTimes;
  /** The door sensors (doors, windows, openings, garage doors), by name. */
  doors: BriefDoor[];
  /** The configured people who have a person entity. */
  people: PersonEntity[];
}

/** What `readBrief` takes besides the states: the instant, the formatters' days, the house's place and the daily forecast. */
export interface BriefReading {
  now: number;
  fmt: Pick<Formatters, 'isoDay' | 'time24'>;
  location: Pick<PanelHass['config'], 'latitude' | 'longitude'>;
  forecast: readonly ForecastEntry[];
}

/** The door sensors the night's rule reads (doors, windows, openings, garage doors: never a motion sensor), by name. */
const briefDoors = (states: HassEntities, registries: Registries, names: Names): BriefDoor[] =>
  doorMotionSensors(states, registries, names)
    .filter(sensor => sensor.kind === 'door')
    .map(({id, name}) => ({id, name}));

/** The entities whose state history While you slept reads: the door sensors and the people's person entities. */
export const sleptSubjects = (
  states: HassEntities,
  registries: Registries,
  config: ResolvedConfig,
  names: Names,
): string[] => [
  ...briefDoors(states, registries, names).map(door => door.id),
  ...personEntities(states, config.people).map(person => person.id),
];

/** The inputs of the house at these states, at `reading.now`. */
export function readBrief(
  states: HassEntities,
  registries: Registries,
  config: ResolvedConfig,
  names: Names,
  {now, fmt, location, forecast}: BriefReading,
): BriefInputs {
  const car = findCar(states);
  const day = fmt.isoDay(now);
  const {latitude = 0, longitude = 0} = location;
  return {
    now,
    today: foldForecastDays([...forecast], fmt.isoDay).find(row => row.dayKey === day) ?? null,
    temperatures: readHomeTemperatures(states, config),
    car: car ? readCar(states, config, names, car) : null,
    challenge: hiloChallenge(states, config),
    hydroQuebec: hydroQuebec(states, config),
    events: todaysEvents(states, registries, now, fmt).map(e => ({
      title: e.message ?? names.name(e.id),
      start: e.start,
      allDay: e.allDay,
    })),
    sun: sunTimes(latitude, longitude, day),
    doors: briefDoors(states, registries, names),
    people: personEntities(states, config.people),
  };
}
