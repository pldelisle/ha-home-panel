// weatherFeature: the descriptor of the Weather subject, which the registry lists and the shell draws the rail, the bar, the pane and the More word from.
// Pattern: plug-in (Fowler, PoEAA, Plugin): the feature's folder says what it is as data, and its elements are linked by importing this module. Weather is a dashboard (spec 44, ADR 0047): `dashboard` is the bar (`weatherBar`), the default layout
// (`weatherLayout`) and the sheets (`<hp-weather-pane>`: one detail sheet for every card, by day, and the Radar's, ADR 0021), and its `items` are the kinds the page is made of (kinds.ts); the shell draws the bar and the page grid, so `pane` is only the
// sheets again. Both sheets are over the screen on every shape (`overSheets`, no `detailSheet`), so a tablet opens them over the page, as a phone does. The pane element also holds the forecast's one subscription, so the sheets are drawn, empty, always.
// It defines `<hp-weather-card>`, the Home pane's weather card (#268), and `<hp-weather-chip>`, the header's chip (#269), which the shell composes, and re-exports `weatherCardLabel` and `weatherCardLabelIds`, the Home pane's reader of the phone's weather card
// (glance.ts), as Climate re-exports its `glance`. Always shown: a house with no weather entity has the Sun and the Radar and says nothing else.
// Must not: draw or hold state, import another feature, or read an entity beyond what `readWeather`, the brief line and the welcome's line (`WEATHER_SOURCES`) read.
import {html} from 'lit';
import {weatherBar, weatherLayout} from './dashboard.ts';
import {weatherIds} from './ids.ts';
import {WEATHER_SOURCES, isLocated, readWeather, weatherOf} from './inputs.ts';
import {weatherKinds} from './kinds.ts';
import {weatherBrief} from './model.ts';
import {sheetRequestOf} from './sheet-data.ts';
import {RADAR_SHEET, WEATHER_SHEET} from './sheets.ts';
import './weather-card.ts'; // defines <hp-weather-card>, which the Home pane places
import './weather-chip.ts'; // defines <hp-weather-chip>, which the header places
import './weather-pane.ts'; // defines <hp-weather-pane>
import {EMPTY_INPUTS} from '../../providers/weather-source.ts';
import type {FeatureDescriptor, FeatureEnv} from '../../ui/feature.ts';

// the dashboard's sheets: a card's detail sheet and the Radar's
const sheets = (env: FeatureEnv) =>
  html`<hp-weather-pane
    .sheet=${env.sheetOpen(WEATHER_SHEET) ? sheetRequestOf(env.sheetDetail(WEATHER_SHEET)) : undefined}
    .radarOpen=${env.sheetOpen(RADAR_SHEET)}
  ></hp-weather-pane>`;

/** What the page reads of the house: its weather, or nothing before Home Assistant has answered. */
const inputsOf = ({store}: FeatureEnv) => weatherOf(store) ?? EMPTY_INPUTS;

export const weatherFeature: FeatureDescriptor = {
  key: 'weather',
  title: 'weather.title',
  icon: 'wx',
  color: 'var(--m-blue)',
  phoneBar: false,
  // what the welcome sheet lists (spec 42, Install 14): a weather source the house has, which the page itself does not need to be shown
  found: ({store}) => {
    const {hass} = store;
    return hass && WEATHER_SOURCES.some(source => source.present(hass.states, store.config))
      ? store.t('welcome.found.weather')
      : null;
  },
  // the sheets are over the screen whichever page asked for them: the dashboard's items, Home's card
  overSheets: [WEATHER_SHEET, RADAR_SHEET],
  // always shown: a house with no weather entity shows what it has
  summary: ({store}) => {
    const {hass} = store;
    return hass ? weatherBrief(readWeather(hass.states, store.config), store) || null : null;
  },
  items: weatherKinds,
  dashboard: {
    header: env => weatherBar(inputsOf(env), env.store),
    defaultLayout: (cls, env) => weatherLayout(inputsOf(env), {located: isLocated(env.store), cls}),
    // the page changes with the weather alone: a light changing draws neither the bar nor the grid
    ids: store => weatherIds(store.config),
    sheets,
  },
  pane: sheets,
};

export {weatherCardLabel, weatherCardLabelIds} from './glance.ts';
