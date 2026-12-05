// The Morning brief's Today (spec 34, ADR 0062): six named rules over `BriefInputs`, each a line or nothing, in the order the brief says them: the weather, the temperatures now,
// the car, a Hilo challenge or a critical peak, today's events and the sunset.
// Pattern: Chain of Responsibility in its collecting form (Gamma et al., Design Patterns), as the smart stack's cards and Home's sentence: `TODAY_RULES` is the chain and `todayLines`
// asks every link; a line is a view model (data, never HTML) with every word a whole catalog message.
// Must not: import another feature, read the clock or the states (everything comes through `readBrief`), join words outside the catalog, or act on anything.
import {conditionName} from '../../core/i18n/condition-name.ts';
import {forecastTemperature, percent, temperature, type Formatters} from '../../core/i18n/format.ts';
import type {Translate} from '../../core/i18n/messages.ts';
import type {IconName} from '../../ui/icons.ts';
import type {BriefInputs} from './inputs.ts';

/** One line of the brief: an icon, what it is about, what it says, and a note under it. */
export interface BriefLine {
  /** Unique in its part: the rule's key, with the door's or the person's id where a rule makes several. */
  key: string;
  icon: IconName;
  label: string;
  value: string;
  note: string | null;
}

/** The catalog and the formats, in the panel's language and the house's zone. */
export interface BriefDeps {
  t: Translate;
  fmt: Formatters;
}

export interface TodayRule {
  key: string;
  /** The line this rule says at these inputs, or null when the house has no such subject today. */
  run(inputs: BriefInputs, deps: BriefDeps): BriefLine | null;
}

const line = (key: string, icon: IconName, label: string, value: string, note: string | null = null): BriefLine => ({
  key,
  icon,
  label,
  value,
  note,
});

/** A Hilo phase's time, as the sensor writes it; null when it is missing or not a time. */
const phaseAt = (text: string | undefined): number | null => {
  const at = text ? Date.parse(text) : NaN;
  return Number.isFinite(at) ? at : null;
};

/** Today's condition, high and low; the low alone once the day's high is past (the forecast's evening row). */
export const weather: TodayRule = {
  key: 'weather',
  run: ({today}, {t, fmt}) => {
    if (!today || (today.hi === null && today.lo === null)) return null;
    const condition = conditionName(today.condition, t);
    const low = forecastTemperature(fmt, today.lo);
    return line(
      'weather',
      'wx',
      t('brief.weather'),
      today.hi === null
        ? t('brief.weather.low', {condition, low})
        : t('brief.weather.value', {condition, high: forecastTemperature(fmt, today.hi), low}),
    );
  },
};

/** The rooms' average and the outside temperature now; one of them alone when only one reads. */
export const temperatures: TodayRule = {
  key: 'temperatures',
  run: ({temperatures: {inside, outside}}, {t, fmt}) => {
    if (inside === null && outside === null) return null;
    const value =
      inside === null
        ? t('brief.temperatures.outside', {outside: temperature(fmt, outside)})
        : outside === null
          ? t('brief.temperatures.inside', {inside: temperature(fmt, inside)})
          : t('brief.temperatures.both', {inside: temperature(fmt, inside), outside: temperature(fmt, outside)});
    return line('temperatures', 'therm', t('brief.temperatures'), value);
  },
};

/** The car whose charge reports: its charge and range, and whether it is plugged in. */
export const car: TodayRule = {
  key: 'car',
  run: ({car}, {t, fmt}) => {
    if (!car?.socReporting || car.soc === null) return null;
    const charge = percent(fmt, car.soc);
    return line(
      'car',
      'car',
      car.name || t('brief.car'),
      car.range === null
        ? t('brief.car.charge', {charge})
        : t('brief.car.value', {charge, range: fmt.integer(car.range)}),
      t(car.plugged ? 'brief.car.plugged' : 'brief.car.unplugged'),
    );
  },
};

/** A Hilo challenge whose reduction starts today, with its hours; else Hydro-Québec's critical peak, now or announced. */
export const challenge: TodayRule = {
  key: 'challenge',
  run: ({challenge: hilo, hydroQuebec: hq, now}, {t, fmt}) => {
    const phases = hilo?.nextEvent?.phases ?? {};
    const from = phaseAt(phases.reduction_start);
    const to = phaseAt(phases.reduction_end);
    if (from !== null && to !== null && fmt.isoDay(from) === fmt.isoDay(now) && to > now)
      return line(
        'challenge',
        'bolt',
        t('brief.challenge'),
        t('brief.challenge.hours', {from: fmt.time(from), to: fmt.time(to)}),
      );
    if (hq?.peakNow || hq?.peakUpcoming)
      return line('challenge', 'bolt', t('brief.peak'), t(hq.peakNow ? 'brief.peak.now' : 'brief.peak.today'));
    return null;
  },
};

/** Today's first event and its time, and how many more there are. */
export const events: TodayRule = {
  key: 'events',
  run: ({events: list}, {t, fmt}) => {
    const [first] = list;
    if (!first) return null;
    return line(
      'events',
      'cal',
      t('brief.events'),
      first.allDay
        ? t('brief.events.allDay', {title: first.title})
        : t('brief.events.at', {time: fmt.time(first.start), title: first.title}),
      list.length > 1 ? t('brief.more', {n: list.length - 1}) : null,
    );
  },
};

/** When the sun sets today at the house. */
export const sunset: TodayRule = {
  key: 'sunset',
  run: ({sun}, {t, fmt}) => (sun.set === null ? null : line('sunset', 'sun', t('brief.sunset'), fmt.time(sun.set))),
};

/** The chain, in the order the brief says its lines. */
export const TODAY_RULES: readonly TodayRule[] = [weather, temperatures, car, challenge, events, sunset];

/** Every Today line that applies at these inputs, in the chain's order. */
export function todayLines(inputs: BriefInputs, deps: BriefDeps): BriefLine[] {
  return TODAY_RULES.flatMap(rule => rule.run(inputs, deps) ?? []);
}
