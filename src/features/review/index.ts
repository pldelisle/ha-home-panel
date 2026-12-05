// reviewFeature: the descriptor of the Review subject (spec 45, Review 7), which the registry lists and the shell draws the dock's entry, the bar and the page from.
// Pattern: plug-in (Fowler, PoEAA, Plugin): the feature's folder says what it is as data, and its elements are linked by importing this module. The Review is a dashboard (spec 44, ADR 0047): `dashboard` is the bar (`reviewBar`, with
// the hub's period and its steps), the default layout (`reviewLayout`) and the sheets (`<hp-review-pane>`); its `items` are the kinds the page is made of (kinds.ts). It sits under More on a phone (`phoneBar: false`) and is shown
// to a house with an electricity source (`hasReview`): the energy dashboard's, once read, or the panel's own meter or grid power. From the 1st to the 3rd its entry says "New review" (`alert`)
// until the tab is opened on this device.
// Must not: draw or hold state (the hub holds the period), import another feature, or read an entity beyond what `reviewSources` reads.
import {html} from 'lit';
import type {FeatureDescriptor, FeatureEnv} from '../../ui/feature.ts';
import {REVIEW_COLOR, reviewBar, reviewLayout} from './dashboard.ts';
import {reviewHubFor} from './hub.ts';
import {hasReview, reviewKinds} from './kinds.ts';
import './review-pane.ts'; // defines <hp-review-pane>
import {
  ABOUT_SHEET,
  BATTERY_SHEET,
  CAR_SHEET,
  COSTS_SHEET,
  DEVICES_SHEET,
  FIGURE_SHEET,
  GAS_SHEET,
  HEAT_PUMP_SHEET,
  INDOOR_SHEET,
  POWER_SHEET,
  RHYTHM_SHEET,
  SOLAR_SHEET,
  SUMMARY_SHEET,
  WATER_SHEET,
  WEATHER_SHEET,
} from './sheets.ts';

const SHEETS = [
  POWER_SHEET,
  COSTS_SHEET,
  DEVICES_SHEET,
  RHYTHM_SHEET,
  WEATHER_SHEET,
  INDOOR_SHEET,
  HEAT_PUMP_SHEET,
  CAR_SHEET,
  SOLAR_SHEET,
  BATTERY_SHEET,
  WATER_SHEET,
  GAS_SHEET,
  FIGURE_SHEET,
  SUMMARY_SHEET,
  ABOUT_SHEET,
] as const;

// the dashboard's sheets: the electricity, Costs, Where it went, Rhythm, Weather, Indoor, Heat pump, Car, Solar, Battery, Water and Gas sheets, a figure's, the summary's and About this review, open over whichever tab is shown
// (a figure's sheet is told which figure by the card's request)
const sheets = (env: FeatureEnv) => {
  const asked = env.sheetDetail(FIGURE_SHEET) as {index?: unknown} | undefined;
  return html`<hp-review-pane
    .sheet=${SHEETS.find(sheet => env.sheetOpen(sheet)) ?? null}
    .figure=${typeof asked?.index === 'number' ? asked.index : 0}
  ></hp-review-pane>`;
};

export const reviewFeature: FeatureDescriptor = {
  key: 'review',
  title: 'review.title',
  icon: 'calcheck',
  color: REVIEW_COLOR,
  phoneBar: false,
  // what the welcome sheet lists (spec 42, Install 14)
  found: env => (hasReview(env) ? env.store.t('welcome.found.review') : null),
  available: env => hasReview(env),
  // from the 1st to the 3rd, until the tab is opened on this device: the entry's attention mark and "New review" for a screen reader
  alert: env => (hasReview(env) && reviewHubFor(env.store).isNew(Date.now()) ? env.store.t('review.new') : null),
  overSheets: [...SHEETS],
  items: reviewKinds,
  dashboard: {
    header: ({store}) => {
      const hub = reviewHubFor(store);
      const now = Date.now();
      const previous = hub.neighbour(now, -1);
      const next = hub.neighbour(now, 1);
      return reviewBar(
        {
          period: hub.period(now),
          ...(previous ? {previous: () => hub.choose(previous)} : {}),
          ...(next ? {next: () => hub.choose(next)} : {}),
          kind: kind => hub.chooseKind(kind, Date.now()),
        },
        {t: store.t, fmt: store.fmt, now},
      );
    },
    defaultLayout: (_cls, env) => reviewLayout(env.store.config.review.figures.length),
    // the bar reads the hub, not an entity: it is asked again when a month arrives or the period moves
    ids: () => [],
    sheets,
  },
  pane: sheets,
};
