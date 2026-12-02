// The heat pump's and the car's period (spec 45, Review 13): which statistics they are read from (`review.heat_pump`'s kWh sensors; the car's odometer, found
// the way the Car tab finds it, and its charging: `review.car.charger`'s kWh, else the Wallbox's power), the reads a month or a year makes (its days, the same
// days last year, and the charger's hours for its sessions), and what the replies give: the heat pump's electricity and heat per day, the km driven per day
// (an odometer's highest reading of each day less the last one before it, so a day with no reading is counted with the next), the kWh charged and the sessions.
// Pattern: a pure model over plain data (Bernhardt, functional core), as indoor.ts: the sources from the config and the states, the replies in, a document out;
// the sessions are the Wallbox provider's rule (`chargingSessions`), the car is the FordPass provider's (`findCar`).
// Must not: import Lit or the DOM, read the clock (`now` is passed), call Home Assistant (the hub reads), or word anything (appliance-words.ts does).
import type {ResolvedConfig} from '../../core/config.ts';
import {HOUR_MS} from '../../core/figures.ts';
import type {StatisticRow} from '../../core/ha.ts';
import type {HassEntities} from '../../core/hass.ts';
import {startOfDay, type Formatters} from '../../core/i18n/format.ts';
import {findCar} from '../../providers/fordpass.ts';
import {chargingSessions, type Session} from '../../providers/wallbox.ts';
import type {PeriodWindow} from './core.ts';
import type {StatisticsRead} from './model.ts';

/** The car is a car only when it drove this far: a kWh per 100 km over less is noise. */
export const MIN_KM = 10;

/** What the heat pump's and the car's cards read. */
export interface ApplianceSources {
  heatPump: {energy: string[]; heat: string[]} | null;
  car: {
    /** The car's odometer, in km; null when the house has a charger and no car. */
    odometer: string | null;
    /** The charger: a kWh meter (`sum`), or a power in kW (`mean-power`), and the Wallbox's power its sessions are read from (null without one); null without a charger. */
    charger: {stat: string; kind: 'sum' | 'mean-power'; power: string | null} | null;
  } | null;
}

/** The sources of this house: the heat pump the config names; the car's odometer, and the charger the config names, else the Wallbox's power. */
export function applianceSources(
  config: Pick<ResolvedConfig, 'review' | 'entities'>,
  states: HassEntities,
): ApplianceSources {
  const car = findCar(states);
  const odometer = car ? car.id('sensor', 'odometer') : null;
  const evP = config.entities.evP;
  const power = evP && evP in states ? evP : null;
  const charger = config.review.carCharger
    ? {stat: config.review.carCharger, kind: 'sum' as const, power}
    : power
      ? {stat: power, kind: 'mean-power' as const, power}
      : null;
  const known = odometer && odometer in states ? odometer : null;
  return {
    heatPump: config.review.heatPump?.energy.length ? config.review.heatPump : null,
    car: known || charger ? {odometer: known, charger} : null,
  };
}

/** What the cards ask: the days of the period and of the same days last year, and the charger's hours for a month's sessions. */
export interface ApplianceReads {
  days: StatisticsRead;
  lastYear: StatisticsRead;
  /** The charger's power by the hour, for its sessions: a month's only (a year has too many), whether its kWh come from a meter or from that power. */
  hours: StatisticsRead | null;
}

const idsOf = (sources: ApplianceSources): string[] =>
  [
    ...(sources.heatPump ? [...sources.heatPump.energy, ...sources.heatPump.heat] : []),
    ...(sources.car?.odometer ? [sources.car.odometer] : []),
    ...(sources.car?.charger ? [sources.car.charger.stat] : []),
  ].filter((id, i, all) => all.indexOf(id) === i);

/** The reads of a period whose days are `window`'s (and `lastYear`'s), each from the day before, so the odometer has the reading it counts from. */
export function applianceReads(
  sources: ApplianceSources,
  window: Pick<PeriodWindow, 'start' | 'end'>,
  lastYear: Pick<PeriodWindow, 'start' | 'end'>,
  month: boolean,
  zone: Pick<Formatters, 'isoDay'>,
): ApplianceReads | null {
  const ids = idsOf(sources);
  if (ids.length === 0) return null;
  const days = (w: Pick<PeriodWindow, 'start' | 'end'>): StatisticsRead => ({
    ids,
    period: 'day',
    start: startOfDay(zone.isoDay(w.start - 12 * HOUR_MS), zone),
    end: w.end,
    types: ['change', 'max', 'mean'],
  });
  const charger = sources.car?.charger;
  return {
    days: days(window),
    lastYear: days(lastYear),
    hours:
      month && charger?.power
        ? {ids: [charger.power], period: 'hour', start: window.start, end: window.end, types: ['mean', 'max']}
        : null,
  };
}

type Reply = Readonly<Record<string, readonly StatisticRow[]>>;

/** The heat pump's period. kWh. */
export interface HeatPumpPeriod {
  electricity: number;
  /** The heat it delivered; null without a heat sensor. */
  heat: number | null;
  /** Each day of the period and its electricity, null for a day with no row. */
  daily: {day: string; kwh: number | null}[];
}

/** The car's period. */
export interface CarPeriod {
  /** km driven; null without an odometer, or one with no reading before or in the period. */
  km: number | null;
  /** kWh charged at home; null without a charger. */
  kwh: number | null;
  /** Each day and the km driven that day: a day with no reading null, its km counted with the next day that has one. */
  daily: {day: string; km: number | null}[];
  /** The charging sessions, a month's (none for a year). */
  sessions: Session[];
}

/** A period's heat pump and car, and the same days last year's. */
export interface ReviewAppliances {
  heatPump: HeatPumpPeriod | null;
  car: CarPeriod | null;
  lastYear: {heatPump: HeatPumpPeriod | null; car: CarPeriod | null};
}

const known = (n: number | null | undefined): n is number => typeof n === 'number' && Number.isFinite(n);

/** The rows of `id` that start in the window, by day. */
function byDay(
  reply: Reply,
  id: string,
  window: Pick<PeriodWindow, 'start' | 'end'>,
  zone: Pick<Formatters, 'isoDay'>,
) {
  const out = new Map<string, StatisticRow>();
  for (const row of reply[id] ?? [])
    if (row.start >= window.start && row.start < window.end) out.set(zone.isoDay(row.start), row);
  return out;
}

/** Several kWh meters added day by day; a day none of them has a row for is null. */
function meters(
  reply: Reply,
  ids: readonly string[],
  window: Pick<PeriodWindow, 'start' | 'end' | 'days'>,
  zone: Pick<Formatters, 'isoDay'>,
) {
  const days = ids.map(id => byDay(reply, id, window, zone));
  const daily = window.days.map(day => {
    const values = days.map(rows => rows.get(day)?.change).filter(known);
    return {day, kwh: values.length ? values.reduce((a, b) => a + Math.max(0, b), 0) : null};
  });
  return {daily, total: daily.reduce((sum, d) => sum + (d.kwh ?? 0), 0)};
}

/** The km of each day: its highest reading less the last one before it (the day before the period's for the first). */
function odometer(
  reply: Reply,
  id: string,
  window: Pick<PeriodWindow, 'start' | 'end' | 'days'>,
  zone: Pick<Formatters, 'isoDay'>,
): Pick<CarPeriod, 'km' | 'daily'> {
  const rows = [...(reply[id] ?? [])].filter(row => row.start < window.end).sort((a, b) => a.start - b.start);
  const before = rows.filter(row => row.start < window.start && known(row.max)).at(-1);
  const inside = byDay(reply, id, window, zone);
  // with no reading before the period, the first day's lowest is where it started
  const first = window.days.map(day => inside.get(day)).find(row => row && (known(row.min) || known(row.max)));
  let last: number | null = before?.max ?? first?.min ?? first?.max ?? null;
  const start = last;
  const daily = window.days.map(day => {
    const max = inside.get(day)?.max;
    if (!known(max) || last === null) return {day, km: null};
    const km = Math.max(0, max - last);
    last = Math.max(last, max);
    return {day, km};
  });
  return {km: start === null || last === null ? null : last - start, daily};
}

/** The charger's kWh over the period: its meter's changes, or its power's mean over each row's hours (to the window's end, for the day that runs). */
function charged(
  reply: Reply,
  charger: {stat: string; kind: 'sum' | 'mean-power'},
  window: Pick<PeriodWindow, 'start' | 'end'>,
): number {
  let kwh = 0;
  for (const row of reply[charger.stat] ?? []) {
    if (row.start < window.start || row.start >= window.end) continue;
    if (charger.kind === 'sum') kwh += Math.max(0, row.change ?? 0);
    else if (known(row.mean)) kwh += Math.max(0, row.mean) * ((Math.min(row.end, window.end) - row.start) / HOUR_MS);
  }
  return kwh;
}

function periodOf(
  sources: ApplianceSources,
  reply: Reply,
  window: Pick<PeriodWindow, 'start' | 'end' | 'days'>,
  zone: Pick<Formatters, 'isoDay'>,
  hours: Reply | null,
): Omit<ReviewAppliances, 'lastYear'> {
  const hp = sources.heatPump;
  const car = sources.car;
  const electricity = hp ? meters(reply, hp.energy, window, zone) : null;
  return {
    heatPump:
      hp && electricity
        ? {
            electricity: electricity.total,
            heat: hp.heat.length ? meters(reply, hp.heat, window, zone).total : null,
            daily: electricity.daily,
          }
        : null,
    car: car
      ? {
          ...(car.odometer
            ? odometer(reply, car.odometer, window, zone)
            : {km: null, daily: window.days.map(day => ({day, km: null}))}),
          kwh: car.charger ? charged(reply, car.charger, window) : null,
          sessions: hours && car.charger?.power ? chargingSessions(hours[car.charger.power] ?? []) : [],
        }
      : null,
  };
}

/** The period's heat pump and car from the replies of `applianceReads`, and the same days last year's. */
export function reviewAppliances(
  sources: ApplianceSources,
  replies: {days: Reply; lastYear: Reply; hours: Reply | null},
  window: Pick<PeriodWindow, 'start' | 'end' | 'days'>,
  lastYear: Pick<PeriodWindow, 'start' | 'end' | 'days'>,
  zone: Pick<Formatters, 'isoDay'>,
): ReviewAppliances {
  const own = periodOf(sources, replies.days, window, zone, replies.hours);
  const before = periodOf(sources, replies.lastYear, lastYear, zone, null);
  const hadHeat = (before.heatPump?.daily ?? []).some(day => day.kwh !== null);
  const drove = (before.car?.daily ?? []).some(day => day.km !== null);
  return {
    ...own,
    lastYear: {
      heatPump: hadHeat ? before.heatPump : null,
      car: before.car && (drove || before.car.kwh) ? before.car : null,
    },
  };
}
