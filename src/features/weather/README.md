# Weather

What the Weather tab computes and draws ([spec 15](../../../docs/specs/15-weather.md), [spec 44](../../../docs/specs/44-every-pane-a-dashboard.md)). The model and its sources are pure, with no DOM; the page is a dashboard of the shell's (a bar and the page grid), whose items `<hp-weather-item>` and `<hp-weather-hero>` place what the model returns, and whose sheets `<hp-weather-pane>` draws. The legacy panel holds no weather method of its own but what Home's card and the idle clock still read.

## What it draws

A bar (the condition and the alerts as chips, the observation under the name on a tablet) and the page grid: the hero (the sky, the figure and the condition, the next hours as a curve with a strip of icons, the next five days as range bars), the Sun card, the Radar card and a tile for each reading the house has (Wind, with its bearing arrow, Humidity, Pressure, UV, Air quality, Feels like, Normal, and Chance of rain or snow once there is one). A tap on any of them opens a sheet that leads with the history: the hero's (the last seven days, the alerts, the forecast and the season), a figure's history, the Sun's day and the radar larger. The words come out of one function, `weatherModel`, as strings and numbers an element only places; the bar and the page's keys come out of `dashboard.ts`; the charts and the season come out of `history.ts` over the statistics the cache returns.

## The providers

Two weather sources sit behind one port, `WeatherSource` ([ADR 0020](../../../docs/adr/0020-weather-source-strategies.md)):

| Source               | File                                  | Reads                                                                                                           |
| -------------------- | ------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| `weather-entity`     | `src/providers/weather-entity.ts`     | the Home Assistant weather entity: the condition, temperature, humidity, pressure, wind and the credit line     |
| `environment-canada` | `src/providers/environment-canada.ts` | Environment Canada's sensors: the observation, the normals, the air quality, the alerts, the day and night fold |

`readWeather(states, config, sources = WEATHER_SOURCES)` starts from `EMPTY_INPUTS` plus the sun's part, then applies each present source's fields in list order. **A later source wins a field both know**, field by field and shallowly: a group such as `wind` is replaced whole, so a source leaves a group out when it knows none of it. The order is the order of resolution:

1. `weather-entity`: the first, so every house has a reading.
2. `environment-canada`: over it. Its condition, wind, pressure and the rest replace the entity's; its outdoor temperature fills only what the entity lacks.

A house adds a source with one file and one line in `WEATHER_SOURCES`; the model never changes.

## The elements

| File                                                                              | What                                                                                                                                                                                                                                                                                                                                                                                           |
| --------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `index.ts`                                                                        | `weatherFeature`, the registry's descriptor: always shown, the More sheet's word from `weatherBrief`, the `dashboard` (the bar, the default layout, the ids and the sheets) and the `items` kinds. All four sheets are `overSheets`.                                                                                                                                                           |
| `dashboard.ts`                                                                    | `weatherBar`, `weatherLayout`, `hasFigure`, `figureLook` and the item keys: pure, table-tested.                                                                                                                                                                                                                                                                                                |
| `kinds.ts`                                                                        | The kinds the page is made of: the hero, the Sun, a figure for each reading and the Radar, each known only while the house has what it shows.                                                                                                                                                                                                                                                  |
| `weather-item.ts`                                                                 | `<hp-weather-item>`: the grid's cell for any kind, told which by `which`. It reads the model itself while the page is on screen, takes the forecast from the shell's contexts, draws a figure as `<hp-device-tile>`, the Sun and the Radar as glass cards, and mounts the radar map. A tap asks for the item's sheet.                                                                          |
| `weather-hero.ts`                                                                 | `<hp-weather-hero>`: the sky card, a container that puts its three parts in a row when it is wide and gives up the house, the strip's icons and the days as it narrows. The whole card is one button that says `card-open`.                                                                                                                                                                    |
| `weather-pane.ts`                                                                 | `<hp-weather-pane>`: the dashboard's sheets, drawn always and empty while none is open. It holds the page's one forecast subscription, owns the statistics caches (fifteen minutes, and a figure history's, ten) over one client wrapped by `withArchive`, and draws a sheet only while the sheet host has it open.                                                                            |
| `weather-forecast.ts`, `weather-sun.ts`, `weather-radar.ts`, `weather-history.ts` | The four sheets: the hero's (the last seven days first, the alerts, the text forecast, the hours, the days and the season; four `<hp-chart>`), the Sun's (the arc, the daylight and the three events), the Radar's (the map larger) and a figure's history (`<hp-range-tabs>`, a chart of its lines and the low, mean and high of each). Each loads while connected and lets go on disconnect. |
| `climate-archive.ts` (`src/providers/`) and `archive-statistics.ts` (`src/core/`) | `withArchive` decorates the client's `statistics`: the recorder is asked first, then ECCC's climate archive for what comes before the recorder's first row of each id (the whole range when it has none), and its rows go in front; a failed archive gives the recorder's rows alone.                                                                                                          |
| `radar.ts`                                                                        | `mountRadar(host, api, {dark, phone, hass, failed})`: loads the HACS card from its Lovelace resource (or HACS's own path), makes it, and returns `{update(hass), destroy()}`; the Radar card and its sheet make a new map only when the theme or the window's shape changes.                                                                                                                   |
| `forecast-controller.ts`                                                          | The daily and hourly forecast, subscribed through the API client while the pane is connected and the house has the weather entity; it subscribes again when the entity or the config generation changes. A `ForecastEvent` tells the shell, which hands both on by context to the hero and to the smart stack.                                                                                 |
| `sheets.ts`                                                                       | The ids of the sheets Weather asks the shell for: `weather.history`, `weather.forecast`, `weather.sun` and `weather.radar`.                                                                                                                                                                                                                                                                    |
| `sun-arc.ts`                                                                      | `sunArc(sun)`: the day's arc with the sun on it, as svg, for the card and its sheet.                                                                                                                                                                                                                                                                                                           |
| `styles.css`, `radar-map.css` and the `*.element.css` of each element             | The sheets' rules in the legacy form, the radar frame's rules the card and its sheet share, and each element's own `:host` rules, adopted through `forShadow`.                                                                                                                                                                                                                                 |

An item's request names its sheet (`SheetRequestEvent('weather.history', {key})` for a figure, `weather.forecast`, `weather.sun`, `weather.radar`); the sheet host keeps the `{key}` with the open sheet and the descriptor hands it to the pane (`historyTile`, `forecastOpen`, `sunOpen`, `radarOpen`). The pane stays behind its sheets (`overSheets`), so a tablet opens them over the page, as a phone does.

A page that is not on screen listens to nothing: the shell sets `active` on each item, which pauses its store controller and unmounts the radar, and the pane's controller is paused while no sheet is open. A change to an entity the page does not read never reaches it.

## The ids

`weatherIds(config)` is the union of what each source reads, the sun entity, the sensors for its next rising and setting and the one for its first light. The pane's store controller subscribes to exactly these, so a change anywhere else never reaches it.

## The model

```
weatherModel(inputs, forecast, deps) → WeatherViewModel
```

- **Inputs**: `WeatherInputs` from `readWeather` (the temperature, condition, sun, today's high and low, normals, wind, humidity, dew point, pressure and tendency, UV, air quality, visibility, feels-like, text forecast, observation, alerts) and the forecast as the API client delivers it (`daily` and `hourly` entries).
- **Deps**: `now` (passed in, never read), `fmt` and `t` from the store, `isoDay`, and the house's latitude and longitude.
- **Outputs**: `summary`, `now` (the reading, with the tiles the figure tiles draw), `sun`, `alerts`, `hours`, `hourSeries`, `days`. Every string went through `deps.t`, every figure through `deps.fmt`.

`TILES` is the eight stat tiles as data: the label, the history sheet's words as message keys, the series, the scale and the bands. A band carries a tone name (`ok`, `warn`, `crit`), never a colour; the element maps it to a token.

## The history

The hero's sheet and the history sheet draw from `history.ts`, a second pure module: the API client's rows in, data out. It never calls the client; the element asks `createStatisticsCache` (`src/core/statistics-cache.ts`, a time-to-live memo with the client's own signatures) and hands the rows over.

| Function                                              | Gives                                                                                                     |
| ----------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| `sevenDaySeries(rows, ids)`                           | the hourly temperature, dew point, humidity, pressure, wind and gusts as `[ms, value][]`, nulls skipped   |
| `seasonMonths(dayRows, isoDay)`                       | per month since the records began: days, mean, low, high, frost nights, hot days, the first day it covers |
| `records(dayRows, gustRows)`                          | the warmest, the coldest and the strongest gust, each with its day                                        |
| `seasonView(dayRows, gustRows, {fmt, t, now})`        | the season block as words and percentages: four tiles, the sentence, a row a month on one scale           |
| `tileHistory(def, ids, statRows, historyRows, range)` | the lines of a tile's chart: statistics when the recorder has them, else the plain history thinned        |
| `tileStats(series)` and `historyChartOptions(...)`    | each line's low, mean and high, and the multi-axis chart options without the theme                        |
| `detailChartOptions(hours, week, deps)`               | the detail's four charts' options without the theme, every word through `t` and `fmt`                     |
| `statisticsStart(now, days)`                          | the top of the hour, `days` back: the stable start that lets the cache hit                                |

Before the recorder's first row, the charts of the outdoor sensors (temperature, dew point, humidity, pressure, wind, gusts, wind chill, humidex) are filled from Environment and Climate Change Canada's climate archive (`withArchive`, #447), so the year and the season reach back past a recorder that was recreated. The station is the config's `climate_station`, or the nearest one within 40 km that has hourly data and sent some in the last thirty days (`false` turns the archive off, and a house with no such station makes no further request). Hourly rows come from `climate-hourly` (the pressure brought to sea level with the station's elevation), the day's temperature and gust from `climate-daily`, the other days folded from the hourly rows at local midnight in the house's zone; there is no hourly gust, no five-minute rows and no forecast series. A recorder row is never replaced, and the detail's foot and the history sheet say "Before <date>: ECCC, <station>".

The ranges (a day, a week, a month, a year) are `RANGES` in `src/ui/ranges.ts`, shared with every feature that draws a history, and their tabs are `<hp-range-tabs>` (`src/ui/range-tabs.ts`). A tile's history asks the pane's second cache (ten minutes) for the statistics of its sensors, then for the plain history of the ones the recorder keeps none for (`idsWithoutStatistics`); the start is `statisticsStart`'s, so choosing Week again is a hit.

## Things to know

- A field two sources both know follows list order, except one a source gives way on (`fallback`): the outdoor temperature sensor fills the temperature only when the weather entity has none, as the legacy panel, the Home card and the idle clock read it.
- The weather entity's humidity, pressure and wind now reach the tiles, so a house with only an entity shows them where the legacy panel showed dashes.
- An alert from a sensor that only counts has no title; the model words it with the count (`weather.alerts.count`), in the alert's own row.
- Environment Canada's own condition phrases (`Mainly Sunny`) are the integration's data: its adapter maps the ones it knows to `weather.cond.ec.*` messages (`conditionWordsOf`, carried as `conditionWords`), so the French pane reads `Généralement ensoleillé` from the catalog; a phrase it does not know is capitalised by the model (`conditionName`) and stays in English in French.
- A tonight row has a low and no high (`isTonight`); the model says Tonight only for today's.

## The patterns

- **Strategy** (Gamma et al., _Design Patterns_): the sources behind `WeatherSource`, two adapters that both exist.
- **Anti-corruption layer** (Evans, _Domain-Driven Design_): each adapter keeps an integration's naming out of the model.
- **Functional core** (Bernhardt, _Boundaries_): `weatherModel` is a pure function of the inputs, the forecast and the clock it is given.
- **Humble object** (Meszaros, _xUnit Test Patterns_): the elements only place what the model returns.
- **Table-driven design**: `TILES` is data, not eight branches.

## Tests

`test/e2e/weather.spec.ts` (the page through the harness: the bar and the items in the default order, the readings, the bare house, both languages, the forecast on the hero, each tap opening its sheet and sending no command, arranging the page, mutation counts), `test/e2e/weather-sheets.spec.ts` (the hero's, the Sun's and the Radar's sheets: the cache, the charts, the theme redraw, the radar's mounts, the alerts on glass), `test/e2e/weather-history.spec.ts` (a figure's history: the ranges, the cache, Escape and the focus, one notification each), `test/unit/providers/` (the two sources, the fold, the alerts), `test/unit/features/weather/` (`readWeather`'s order, the ids, the model from the test house in English and French, the forecast, the history from literal rows, and `dashboard.test.ts`: the bar, the default layout and the kinds for a phone, a tablet and a wide screen), `test/unit/core/statistics-cache.test.ts`, `test/unit/ui/ranges.test.ts`, `test/unit/i18n/moved-strings.test.ts` (the French of every `weather.*` message equals what the rewrite layer made of the English). The providers, the model, the ids, the inputs, the tiles, the history, the cache and the ranges are at 100 percent statements.
