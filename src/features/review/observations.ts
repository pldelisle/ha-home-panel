// The observations the summary is written from (spec 45, Review 17, "The summary written by AI"): one plain sentence for each figure the cards show, with its comparison and what it is compared with
// ("Electricity: Used, 928 kWh, 21% more than October last year (October 2025: 769 kWh)."), from the period's documents: the electricity, the cost, the uses by name, the panels and batteries, the weather
// against normal, the house's median inside, the heat pump, the car, the gas with its split and the water.
// Pattern: functions over plain data at the language seam (ADR 0013; Bernhardt, functional core): each line is a card's own figure view (words.ts and its siblings), so the cards, the sheet of
// observations and the model's text say one figure from one source (docs/design.md, "One figure, one source"); English for the model (`englishWords`), the panel's language for the sheet.
// Must not: compute a figure the cards do not, name a room or an entity id (the warmest and coolest rooms are left out; a use's name is the energy dashboard's), read the clock, or word a string but through `t`.
import {createFormatters} from '../../core/i18n/format.ts';
import {englishLocale} from '../../core/i18n/locale.ts';
import {createMessages} from '../../core/i18n/messages.ts';
import {carFigures, heatPumpFigures} from './appliance-words.ts';
import type {ReviewAppliances} from './appliances.ts';
import {costsFigures} from './costs.ts';
import {monthName} from './dashboard.ts';
import type {ReviewIndoor} from './indoor.ts';
import {indoorFigures} from './inside.ts';
import type {ReviewMonth} from './model.ts';
import {weatherFigures} from './outside.ts';
import {batteryFigures, solarFigures} from './storage-words.ts';
import {whereView} from './uses.ts';
import {gasFigures, splitOf, waterFigures} from './utility-words.ts';
import type {MonthWeather} from './weather.ts';
import {powerSheetFigures, type FigureView, type WordDeps} from './words.ts';

/** What the observations are made of: the period's document and what the cards beside it read; null where the house has nothing or it was not read. */
export interface ObservationInputs {
  month: ReviewMonth;
  weather: MonthWeather | null;
  indoor: ReviewIndoor | null;
  appliances: ReviewAppliances | null;
  /** What charging the car cost (`chargingCost`), as its card says it. */
  carCost: number | null;
  /** `review.gas_use: hot_water_only`. */
  gasHotWaterOnly: boolean;
}

/** The English the model is told the figures in, whatever the panel's language: Canadian, in the house's zone and currency. */
export function englishWords(timeZone: string, currency: string | null): WordDeps {
  const locale = englishLocale(timeZone);
  return {t: createMessages(locale).t, fmt: createFormatters(locale), currency};
}

// the electricity sheet's peaks are an hour and a date, not a figure to compare
const NOT_SAID = new Set(['peakImport', 'peakExport']);
// the indoor figures that name a room
const ROOMS = new Set(['warmest', 'coolest']);

/** One figure as a sentence: its topic, its label, value and comparison, and what it is compared with and its value there. */
function line(topic: string, figure: FigureView, {t}: WordDeps): string {
  return t('review.summary.observation', {
    topic,
    said: figure.spoken,
    compared: figure.ref && figure.refValue ? 'yes' : 'no',
    ref: figure.ref,
    refValue: figure.refValue,
  });
}

/** The observations, in the cards' order: the period, then each topic the house has, a sentence for each of its figures. */
export function observations(inputs: ObservationInputs, deps: WordDeps): string[] {
  const {month, weather, indoor, appliances, carCost, gasHotWaterOnly} = inputs;
  const {t} = deps;
  const topic = (name: string, figures: FigureView[]) => figures.map(figure => line(name, figure, deps));
  const where = whereView(month, deps);
  return [
    t('review.summary.period', {
      period: monthName(month.period, deps),
      sofar: month.window.sofar ? 'yes' : 'no',
      days: month.window.days.length,
    }),
    ...topic(
      t('review.power.name'),
      powerSheetFigures(month, deps).filter(figure => !NOT_SAID.has(figure.key)),
    ),
    ...topic(t('review.costs.name'), costsFigures(month, deps)),
    ...where.bars.map(bar => t('review.summary.use', {topic: t('review.devices.name'), said: bar.spoken})),
    ...(where.rest ? [t('review.summary.use', {topic: t('review.devices.name'), said: where.rest.spoken})] : []),
    ...topic(t('review.solar.name'), solarFigures(month, weather, deps)),
    ...topic(t('review.battery.name'), batteryFigures(month, deps)),
    ...(weather ? topic(t('review.weather.name'), weatherFigures(month, weather, deps)) : []),
    ...(indoor
      ? topic(
          t('review.indoor.name'),
          indoorFigures(month, indoor, {...deps, name: () => ''}).filter(figure => !ROOMS.has(figure.key)),
        )
      : []),
    ...(appliances
      ? [
          ...topic(t('review.heatPump.name'), heatPumpFigures(month, appliances, weather, deps)),
          ...topic(t('review.car.name'), carFigures(month, appliances, carCost, deps)),
        ]
      : []),
    ...topic(t('review.gas.name'), gasFigures(month, weather, splitOf(month, weather, gasHotWaterOnly), deps)),
    ...topic(t('review.water.name'), waterFigures(month, deps)),
  ];
}
