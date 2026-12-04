# Energy

What the Energy dashboard computes and draws ([spec 19](../../../docs/specs/19-energy.md) for the history, [spec 44](../../../docs/specs/44-every-pane-a-dashboard.md) for the page; since Dashboards 6 the tab is a header bar over a page grid, and the history, the two cards and each load's history are sheets): the live power flow, the water heater, Hilo and the history behind them. This folder holds the pure half, since #237 and #238: the history's slices and its on-demand loader, `readEnergy` that composes the readers, `energyIds` that lists what the pane reads, `energyModel` that words the detail, the two cards and the phone's tiles, and the two drawings as geometry; and, since #239, the elements that place them, and, since #240, the detail: the charts, the Sankey and the donut. The shared reads are in `src/providers/`, because the header, the live pill and Climate read them too ([ADR 0025](../../../docs/adr/0025-shared-reads-live-in-providers.md)).

## The folder

```
src/providers/
  power.ts                 powerNow(states, config): PowerNow; roomPower(states, room): the live flow every reader shares
  hilo.ts                  hiloRates, hiloChallenge, hiloRewards, hiloPresent: the tier rule and the challenge
  hydro-quebec.ts          hydroQuebec(states, config): the balance, the peak flags and the period's bill (projected and so far)
  wallbox.ts               wallbox(states, config): the charger's power, status and presence
  power-history.ts         powerWindows, hourlyFlow, meterTotals, waterDay: the slices other readers share, pure over statistics rows (ADR 0028)
src/features/energy/
  README.md
  ids.ts                   energyIds(store): the grid and the meters, the water heater's, the charger's, Hilo's and Hydro-Québec's sensors, each room's power and thermostat
  inputs.ts                readEnergy(states, config, names): EnergyInputs
  model.ts                 energyModel(inputs, history, deps): EnergyViewModel: the summary, the water heater and Hilo cards, the phone's tiles, the detail
  flow-layout.ts           flowLayout(power, deps): FlowGeometry: the rings, the connectors with their widths and dash durations, the captions
  sankey-layout.ts         sankeyLayout(data, rooms, deps): SankeyGeometry: the grid, the uses and the rooms as ribbons, bars and labels, small rooms gathered
  charts.ts                mainChartOptions, donutOptions and the rows a range draws: the detail's ApexCharts options as plain data
  water-chart.ts           waterChartGeometry(series, now, deps): the 24-hour chart's grid, ticks, bars and line
  history.ts               windows and slices only Energy reads: dailyTotals, groupTotals, roomTotals, monthlyTotals, waterCycles, waterDaily
  loader.ts                EnergyHistory: a reactive controller that loads the windows through the statistics cache when its host is shown
  notes.ts                 energyNotes, detailNotes, measuredDays: yesterday's anomaly notes (spec 37): the water heater, the rest of the home and the heating (against days as cold) each judged against its own thirty days by src/providers/reference-days.ts, Hilo's challenge days set aside
  glance.ts                glance(store, deps), waterGlance(store, deps): the Home pane's Energy and Water heater tiles, from the loaded history, #267
  index.ts                 energyFeature: the descriptor the registry lists: the dashboard (bar, default layout, sheets), the item kinds and the four sheets over the screen
  sheets.ts                the ids of the sheets: the history's, the water heater's, Hilo's and a load's
  dashboard.ts             energyBar(inputs, deps): the bar's chips; energyLayout(inputs): the default items; the item keys, hasLoad, hasPower, PERIOD_WORDS
  kinds.ts                 the item kinds: Right now, Grid, Today, Where the power goes, the four loads, Always on and Bill estimate, each known only while the house has what it shows
  loads.ts                 loadTile(id, inputs, deps): a load's tile (Water heater, EV charging, Room heating, Rest of home) as plain data
  curve.ts                 energyCurve(range, history, deps): the points and the kWh the chart card draws for a range
  price.ts                 pricedToday(hours, tariff), alwaysOn(flow, tariff, deps): today's cost by load and the lower-price block under `review.tariff`, and the lowest overnight draw
  cost-view.ts             todayBars, hourAxis, tierMeter, loadCostLine, alwaysOnTile, billTile: today's stacked bars, the block's line, a load's cost and the two figure tiles as plain data
  load-view.ts             loadView(inputs, history, id, range, deps): a load's sheet (range tabs, title, caption, notice)
  range.ts                 EnergyRangeHub and SharedRange: the one range the chart card and the sheets share, per store
  house-drawing.ts         HOUSE_DRAWING: the hero's picture of a house, as the svg markup <hp-hero-card drawing> draws
  energy-item.ts           <hp-energy-item>: draws every item of the page, told which by `which` and `sel`
  energy-load.ts           <hp-energy-load>: a load's sheet body, one use's chart over the range
  energy-pane.ts           <hp-energy-pane>: only the sheets now (the history, the water heater's and Hilo's cards, a load's history); the range tabs are the sheet header's
  energy-detail.ts         <hp-energy-detail>: the main chart, the Sankey and the donut, each for the one range
  sankey.ts                <hp-sankey>: the Sankey's ribbons, bars and labels, placed from sankeyLayout
  power-flow.ts            <hp-power-flow>: the five rings and four lines, placed with svg templates from flowLayout
  water-card.ts            <hp-water-card>: the hero, the 24-hour chart from waterChartGeometry, its legend and the cycles line
  hilo-card.ts             <hp-hilo-card>: the hero with the rate and the tier, three tiles
  tile-list.ts             tileList(tiles): the kit's tile markup Hilo's card places
  styles.css               the box and the title line the two cards share (adopted, not joined into the legacy sheet)
src/ui/
  thin-axis.ts             thinCategories(cats, phone, wide, compact): the phone's category thinning for a bar chart's axis
  styles/hero.css          .hero: a big figure with its unit (the cards here; the state beside it is the kit's `.status`)
```

## The model

`energyModel` is a pure function of the inputs, the loaded history and its deps: every word is a catalog key and every figure goes through `fmt`, so the French card reads `3,24` and `Chauffe, chaud`. The tier is a typed table of two catalog keys (`TIER_WORDS`: the name, "Low tier", and the short form for running text, "low rate"), and so are the challenge's phases (`PHASE_WORDS`); no word is cut or recased in code. The flow's captions (`GRID`, `WATER HEATING`, `kW · HOME`) are the one place the catalog carries a casing: the legacy SVG wrote them in capitals, and the French equivalence test and #239's markup compare the catalog's text as it reads. Unit symbols (`kWh`, `¢`, `$`, `°C`, the ring's `kW`) are data constants beside the model; a word beside a unit is a catalog key. A house without Hilo still has a summary, whose tier reads "rate unknown", as the legacy panel's did; the Hilo card and its phone tile exist only for a house whose rate sensor is in the states, and the water heater's for one whose sensors are.

## The geometry

The flow, the water heater's chart and the Sankey are **pure geometry**: a layout function returns numbers and texts (the rings' centres and radii, a connector's `on`, `width` and `duration`, a bar's four numbers, the line's path, a ribbon's path and a node's bar), and an element places them with `svg` templates, so the arithmetic is tested as data and the template holds none. The numbers are those the legacy panel wrote into its SVG strings. The Sankey has two scales, `k` for the grid and the four uses (300 pixels less 12 between them, over the grid's total) and `kr` for the rooms (the same, over the larger of the heating and the rooms' sum), and a room under 3 percent of the heating is gathered with the others that small as "Other rooms" when there are two of them; its Now period is not drawn by `sankeyLayout`: the detail places `<hp-power-flow>` with the geometry of the live flow. A connector's dash `duration` is a string (`'1.20s'`) so a redraw with the same power keeps the attribute and the animation does not restart. Climate's dial (#242) and Car's 30-day bars (#249) will follow the same shape.

## The detail

`<hp-energy-detail>` draws what `model.detail` words and the loaded history gives. The pane keeps **one range** (now, today, week, month, year) for the panel's life and hands it down; a tap is told upward as `range-chosen`. Now is the live flow alone (`detail.live`): the Sankey's block draws `<hp-power-flow>` and the hours chart and the donut are not drawn, and no chart's options are built. Every other range follows it on every card: the hours chart draws today's hours for Today and the week's for Week; the Sankey draws the last 1, 7, 30 or 365 days of the history's daily rows (`periodsOf`); the donut the same days. The hours' axis stands on whole hours (the recorder's rows start on the hour), its labels are never tilted (`rotate: 0`, and a label that does not fit is left off), and a phone's day is cut into at most four steps (`hourRowsAxis`'s `maxSteps`). The main chart's and the donut's options are built in `willUpdate` from the history, the range, the theme, the language and the shape, and from nothing else, so a power reading draws no chart again and a range tap reads no statistics: the slices of every range are in the history the pane loaded. The tokens the options need (the four uses' colours, the card's) are read from the element's computed style, and the bars' kinds (a time axis for now, today and the week, categories for the month and the year) are told to `<hp-chart>` as its `shape`, which draws a new chart when it changes. The detail is inline in the pane on both: on a tablet with its own header and the range tabs in it, on a phone under the pane's header, with the range tabs between the two. Home's tile and the live pill open it in an `<hp-sheet>` over Home, with the tabs in the sheet's header; the sheet exists only while open, so a closed sheet holds no chart. Today is one story: the busiest-hour caption names the tallest bar as stacked (`stackOf`, the four uses, not the grid column the devices can outrun), and when the day's own row or the meter's today is missing, Where it went and the Sankey sum the hours the chart draws (`hoursOfToday`), so all say the same figures or all say there is no data. The live flow, when the devices sum to more than the grid, says "Devices report more than the meter" in place of a Rest of home that cannot balance. The line it says when the history did not load is the detail's. A card whose range holds no history yet (no hour, no day, a meter that read nothing) has a `notice` in the model, the kit's one sentence (`emptyChartText`, src/ui/chart-notice.ts), and the element draws its title and that sentence: no axes, donut or legend. The Sankey's empty body says the same sentence (or "Loading history…" before the history, or "No reading" for the live flow without a grid reading) and has no note.

## The history

`EnergyHistory` asks the statistics cache for Energy's windows when its host is shown and not before ([ADR 0028](../../../docs/adr/0028-history-on-demand-one-cache.md)); `history.ts` derives the slices from the replies, and `energyModel` reads them: today's meter, the 30-day groups, the water heater's last 24 hours and its daily totals. Until they arrive the tiles read dashes, as the legacy panel's did.

The chart card and the pane mount `EnergyHistory` over the panel's statistics cache; the card wants it while it is on screen and the pane while one of its sheets is open; nothing is asked while it is hidden. The Home pane and the stack ask the same cache for the power windows when they are shown (`HomeHistory`, the stack's history), so the hourly week, the meter and the water heater's day are read once for the panel and the pane finds them there; the year of daily power is Energy's alone, and is asked when the pane first connects and not at start. Opening the tab again within the fifteen minutes reads none.

## The elements

`<hp-energy-item>` draws every item of the page and is the humble object of ADR 0005 for them: the "Right now" hero (`<hp-hero-card>`, with the house's drawing and the chips Grid and Heating), Hilo's tile and each load's figure tile (`<hp-device-tile>`), today's chart card (`<hp-chart-card>`, with the range chips Now, Today, Week and Month) and the card that draws where the power goes (`<hp-power-flow>`). Only the chart card loads history, through `EnergyHistory`, when it is shown. A tap asks the sheet host for the item's sheet: the hero, the chart card and the flow card open the history (`energy.detail`, at the shared range, Today when it holds Now), the water heater its card (`energy.water`), Hilo its card (`energy.hilo`) and the other loads their own history (`energy.load`).

`<hp-energy-pane>` is only the sheets, drawn after the grid whichever tab is shown: the history (`<hp-energy-detail in-sheet>` with the range tabs in the sheet's header), the water heater's and Hilo's cards, drawn `framed` and only while their sheet is open (the water heater's history, its chart, comes before its hero), and a load's history (`<hp-energy-load>`). The chart card's chips and the sheets' tabs are one choice, `SharedRange`, kept per store by `rangeHubFor`; it starts on Today, since a sheet that opens on the live flow alone would not lead with a chart, and a history sheet asked with Now's range for a tile is coerced to Today. A sheet asked for a section the house lacks dismisses itself. All four sheets are over the screen (`overSheets`, no `detailSheet`), so Home's Energy and Water heater tiles ask for the same ones, over Home or over the page; a tablet no longer has the detail inline.

`<hp-power-flow>` binds attributes and text nodes of one `<svg>`: a line that keeps its power keeps its `class` and its `animation-duration` string, so the dashes do not restart on the next second's update, and a charging car's ring is drawn only while it charges. The two cards draw their box on an inner element, so the lens backdrop reaches it.

## Cost, the lower-price block, Always on and Bill estimate

Today's chart card draws today's hours as stacked bars by load (the heating, the water heater, the car, the rest of the home, bottom up, in `--c-heat`, `--c-wh`, `--c-ev`, `--c-rest`), and the other ranges as the curve. With a `review.tariff` it adds the day's cost to its sub-line and, for a two-block tariff such as Hydro-Québec's Rate D, a line under the bars: how much of the lower-price block today used and the price now, or when the block ran out and the price until midnight. Each hour is priced at the mean price of the meter's kWh in it, and a load's kWh at its hour's price, so the loads' costs add up to the meter's whenever the devices do; the fixed amounts are not energy and are left out (`price.ts`). A load's tile says its cost and its kWh today under its figure (its kWh alone without a tariff). Always on is the lowest hour of the rest of the home between midnight and 5 a.m. over the last week, so the heating's cycles do not count, and a year of it at the price past the block. Bill estimate reads Hydro-Québec's projected bill and bill so far (`hydro_quebec_projected_bill`, `hydro_quebec_bill`) and computes nothing; it is there only while the projection reads a number. Nothing is red or green (docs/energy-display-ideas-reddit-2026-12-02.md).
