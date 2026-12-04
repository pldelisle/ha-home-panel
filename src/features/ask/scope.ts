// The Ask scope (spec 36, "The scope"; ADR 0057): the one sensor an opening of the Ask sheet is about, found from what a surface names (an entity, a kind, a range), the one-entry catalog a typed question
// is then planned with, the plan the sheet opens on and the three questions it suggests about that sensor.
// Pattern: pure functions over the catalog (Evans, DDD: Specification), so a handle never leaves the Ask feature (the surface names an entity, the kit's `AskAboutDetail`); the opening plan and the
// suggestions are the panel's own plans, run with no model (ADR 0040).
// Must not: read the house, the clock or the config, word an answer, or let a handle or an entity id reach the model (only the one entry's name and kind go, as any catalog's do).
import type {Translate} from '../../core/i18n/messages.ts';
import type {AskAboutDetail, AskAboutRange} from '../../ui/events.ts';
import type {Catalog, CatalogEntry} from './catalog.ts';
import type {AnswerablePlan} from './model.ts';
import type {Period} from './period.ts';
import type {Suggestion} from './suggestions.ts';

/** The entry a surface asks about: the first, in catalog order, whose entities include the one named and whose kind is the one asked for when one is. Null when the catalog does not hold it. */
export function resolveScope(catalog: Catalog, detail: Pick<AskAboutDetail, 'entity' | 'kind'>): CatalogEntry | null {
  return (
    catalog.entries.find(
      entry =>
        (detail.kind === undefined || entry.kind === detail.kind) &&
        (catalog.entityOf.get(entry.key) ?? []).includes(detail.entity),
    ) ?? null
  );
}

/** The catalog a scoped question is planned with: the one entry, the entities behind it, and its power flag; nothing was cut from it. */
export function scopedCatalog(catalog: Catalog, entry: CatalogEntry): Catalog {
  return {
    entries: [entry],
    entityOf: new Map([[entry.key, catalog.entityOf.get(entry.key) ?? []]]),
    ...(catalog.fromPower?.has(entry.key) ? {fromPower: new Set([entry.key])} : {}),
    omitted: 0,
  };
}

/** The period a surface's range stands for; with no range, the last 7 days. */
const PERIOD_OF: Record<AskAboutRange, Period> = {
  day: 'last_24h',
  week: 'last_7_days',
  month: 'last_30_days',
  year: 'last_365_days',
};

/** A binary sensor's state history is short (the recorder keeps about ten days), so its opening reads at most the last 7 days. */
const BINARY_PERIOD: Record<AskAboutRange, Period> = {
  day: 'last_24h',
  week: 'last_7_days',
  month: 'last_7_days',
  year: 'last_7_days',
};

/** What the sheet opens on, with no model: a measure or a meter against the period before, over the surface's range; a binary sensor's moments it was on. */
export function openingPlan(entry: CatalogEntry, range: AskAboutRange | undefined): AnswerablePlan {
  if (entry.kind === 'binary')
    return {
      form: 'moments',
      sensor: entry.key,
      period: range ? BINARY_PERIOD[range] : 'last_7_days',
      test: {on: true},
      longerThanMin: null,
    };
  return {form: 'compare', sensor: entry.key, period: range ? PERIOD_OF[range] : 'last_7_days', against: 'previous'};
}

/** The three questions about the sensor in scope: for a measure or a meter, today against the usual, the week against the week before and the last 30 days; for a binary sensor, its moments yesterday, this week, and this week longer than 10 minutes. */
export function scopedSuggestions(entry: CatalogEntry, t: Translate): Suggestion[] {
  const sensor = entry.key;
  if (entry.kind === 'binary') {
    const moments = (period: Period, longerThanMin: number | null): AnswerablePlan => ({
      form: 'moments',
      sensor,
      period,
      test: {on: true},
      longerThanMin,
    });
    return [
      {text: t('ask.about.suggest.yesterday'), plan: moments('yesterday', null)},
      {text: t('ask.about.suggest.week'), plan: moments('this_week', null)},
      {text: t('ask.about.suggest.long'), plan: moments('this_week', 10)},
    ];
  }
  return [
    {text: t('ask.about.suggest.usual'), plan: {form: 'compare', sensor, period: 'today', against: 'usual'}},
    {
      text: t('ask.about.suggest.previousWeek'),
      plan: {form: 'compare', sensor, period: 'last_7_days', against: 'previous'},
    },
    entry.kind === 'meter'
      ? {text: t('ask.about.suggest.monthTotal'), plan: {form: 'total', sensor, period: 'last_30_days'}}
      : {text: t('ask.about.suggest.month'), plan: {form: 'series', sensor, period: 'last_30_days'}},
  ];
}
