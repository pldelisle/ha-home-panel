// readStack: what the smart stack's rules read of the house, composed from the providers at one instant.
// Pattern: a composition of readers at one place (ADR 0025), as `readLive` is for the header: the door sensors, the light areas, the
// weather alerts and forecast, the car, who's home and the frozen trackers, the sun, the peaks, the power, the speakers, today's events,
// Away, the rooms' air, the internet's state (the bridge and the UniFi line latency), the last speed test and the plan (the bridge), the UniFi firmware, Home Assistant's backup and the stack's own history. This is the one file that knows which providers the stack reads.
// Must not: import another feature, word anything a person reads, read the clock (`now` is passed in), or touch the DOM or `hass`.
import type {ResolvedConfig} from '../../core/config.ts';
import type {HassEntities, PanelHass, Registries} from '../../core/hass.ts';
import type {Formatters} from '../../core/i18n/format.ts';
import type {Names} from '../../core/i18n/names.ts';
import {sunTimes, type SunTimes} from '../../core/sun.ts';
import {DAY_MS} from '../../core/figures.ts';
import {isAvailable} from '../../core/states.ts';
import {rateRoom, type RoomRating} from '../../providers/air-quality.ts';
import {todaysEvents} from '../../providers/calendar.ts';
import {doorMotionSensors, type SensorInputs} from '../../providers/door-motion.ts';
import {foldForecastDays, readAlerts} from '../../providers/environment-canada.ts';
import {findCar, readCar, type CarInputs} from '../../providers/fordpass.ts';
import {hiloChallenge, type HiloChallenge} from '../../providers/hilo.ts';
import {homeHealth, type HealthInputs, type Outage} from '../../providers/home-health.ts';
import {hydroQuebec, type HydroQuebecInputs} from '../../providers/hydro-quebec.ts';
import {lightAreas} from '../../providers/light-areas.ts';
import {milaRooms} from '../../providers/mila.ts';
import {readNowPlaying, type NowPlaying as ProvidedNowPlaying} from '../../providers/now-playing.ts';
import {frozenPresence, presence, type FrozenTracker, type Person} from '../../providers/people.ts';
import {powerNow, type PowerNow} from '../../providers/power.ts';
import type {FlowRow, MeterTotals} from '../../providers/power-history.ts';
import {upkeepBackup, type UpkeepBackup} from '../../providers/upkeep.ts';
import {unifiUpdates, wanLatency, type UnifiInputs} from '../../providers/unifi-network.ts';
import {forecastTime, type ForecastDay, type ForecastEntry, type WeatherAlert} from '../../providers/weather-source.ts';

/** One light tile as the stack reads it: its name, its lights that stopped answering and since when, and whether any is on. */
export interface StackLightArea {
  name: string;
  /** The tile's lights that are `unavailable`, each with its `last_changed` in milliseconds. */
  unavailable: {id: string; since: number}[];
  on: boolean;
}

/** The speaker that is playing, as the now-playing card shows it: the four fields of the provider's read it draws. */
export type NowPlaying = Pick<ProvidedNowPlaying, 'place' | 'picture' | 'title' | 'artist'>;

/** One of today's events as the agenda card shows it. */
export interface StackEvent {
  /** The event's title, else the calendar's name. */
  title: string;
  start: number;
  allDay: boolean;
}

/** What the stack's history gives the Energy-today filler: today's hours of the flow and the meter's total for today. */
export interface StackHistoryData {
  /** When it was derived. */
  at: number;
  flow: FlowRow[];
  totals: MeterTotals;
}

export interface StackInputs {
  /** The instant the rules are read at, in milliseconds. */
  now: number;
  stack: ResolvedConfig['stack'];
  /** The Morning brief is on (`morning_brief.enabled`): its card takes a turn in the morning. */
  brief: boolean;
  /** The door sensors (not the motion ones), by name. */
  doors: SensorInputs[];
  lights: StackLightArea[];
  alerts: WeatherAlert[];
  car: CarInputs | null;
  people: Person[];
  frozen: FrozenTracker[];
  /** Today's and tomorrow's sun at the house. */
  sun: {today: SunTimes; tomorrow: SunTimes};
  hydroQuebec: HydroQuebecInputs | null;
  challenge: HiloChallenge | null;
  power: PowerNow;
  playing: NowPlaying | null;
  events: StackEvent[];
  /** The Away switch; null when the config names none or it reads nothing. */
  away: {on: boolean; since: number} | null;
  air: {name: string; rating: RoomRating}[];
  /** The forecast, one row per local day. */
  forecast: ForecastDay[];
  /** Tonight's condition: the night entry of today's forecast; null when there is none. */
  tonight: string | null;
  history: StackHistoryData | null;
  /** The home health bridge (spec 27's `homeHealth`) as the internet cards read it; null where the house has no bridge. */
  health: HealthInputs | null;
  /** The UniFi integration's line latency, which stands in for the bridge in `internetState`; `[]` where the house has none. */
  latency: UnifiInputs['latency'];
  /** The UniFi integration's firmware entities, which the evening's "network updates waiting" filler counts; `[]` where the house has none. */
  updates: UnifiInputs['updates'];
  /** The spans the Internet scope sat at Problem in the last 24 hours, in order (the "Internet back" card's rows); `[]` before the history loads. */
  outages: readonly Outage[];
  /** The automatic backup and the days it is overdue after, for an admin with `upkeep` on; null otherwise (spec 49). */
  upkeep: {backup: UpkeepBackup | null; overdueDays: number} | null;
}

/** What `readStack` takes besides the states: the instant, the formatters' days, the house's place, the forecast and the history. */
export interface StackReading {
  now: number;
  fmt: Pick<Formatters, 'isoDay' | 'time24'>;
  location: Pick<PanelHass['config'], 'latitude' | 'longitude'>;
  forecast: ForecastEntry[];
  history: StackHistoryData | null;
  /** The signed-in person is an admin: Home Assistant's own health is theirs alone (spec 49). */
  admin: boolean;
  /** What the outage history derived (`OutageHistory`); `[]` before it loads. */
  outages: readonly Outage[];
}

const ms = (iso: string): number => Date.parse(iso);

/** Each light tile's unanswering lights and whether one is on. */
function lightsOf(
  states: HassEntities,
  registries: Registries,
  names: Names,
  config: ResolvedConfig,
): StackLightArea[] {
  return lightAreas(states, registries, names, config).map(area => ({
    name: area.name,
    unavailable: area.ids
      .filter(id => states[id]?.state === 'unavailable')
      .map(id => ({id, since: ms(states[id].last_changed)})),
    on: area.ids.some(id => states[id]?.state === 'on'),
  }));
}

/** The four fields of the provider's read the now-playing card draws. */
function cardOf(now: ProvidedNowPlaying | null): NowPlaying | null {
  return now && {place: now.place, picture: now.picture, title: now.title, artist: now.artist};
}

/** The night entry of `today`'s forecast, the legacy `wxDays`' `night`: the last one listed. */
function tonightOf(entries: ForecastEntry[], today: string, isoDay: (at: number) => string): string | null {
  const nights = entries.filter(e => e.is_daytime === false && isoDay(forecastTime(e)) === today);
  return nights.at(-1)?.condition ?? null;
}

/** The inputs of the house at these states, at `reading.now`. */
export function readStack(
  states: HassEntities,
  registries: Registries,
  config: ResolvedConfig,
  names: Names,
  reading: StackReading,
): StackInputs {
  const {now, fmt, location, forecast, history, outages, admin} = reading;
  const car = findCar(states);
  const today = fmt.isoDay(now);
  const {latitude = 0, longitude = 0} = location;
  const away = config.entities.away;
  return {
    now,
    stack: config.stack,
    brief: config.brief.on,
    doors: doorMotionSensors(states, registries, names).filter(s => s.kind === 'door'),
    lights: lightsOf(states, registries, names, config),
    alerts: readAlerts(states, config.entities),
    car: car ? readCar(states, config, names, car) : null,
    people: presence(states, registries, config.people),
    frozen: frozenPresence(states, registries, now),
    sun: {
      today: sunTimes(latitude, longitude, today),
      tomorrow: sunTimes(latitude, longitude, fmt.isoDay(now + DAY_MS)),
    },
    hydroQuebec: hydroQuebec(states, config),
    challenge: hiloChallenge(states, config),
    power: powerNow(states, config),
    // asked with no hold: the card goes the moment the music pauses, as it always has
    playing: cardOf(readNowPlaying(states, registries, names)),
    events: todaysEvents(states, registries, now, fmt).map(e => ({
      title: e.message ?? names.name(e.id),
      start: e.start,
      allDay: e.allDay,
    })),
    away:
      away && isAvailable(states[away])
        ? {on: states[away].state === 'on', since: ms(states[away].last_changed)}
        : null,
    air: milaRooms(states, registries, names).map(room => ({name: room.name, rating: rateRoom(room)})),
    forecast: foldForecastDays(forecast, fmt.isoDay),
    tonight: tonightOf(forecast, today, fmt.isoDay),
    history,
    health: homeHealth(states, config),
    latency: wanLatency(states, registries),
    updates: unifiUpdates(states, registries),
    outages,
    upkeep:
      admin && config.upkeep.enabled
        ? {backup: upkeepBackup(states, registries), overdueDays: config.upkeep.backupOverdueDays}
        : null,
  };
}
