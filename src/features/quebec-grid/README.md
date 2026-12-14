# Québec grid

What the Québec grid dashboard reads, computes and draws ([spec 55](../../../docs/specs/55-quebec-grid.md); [spec 44](../../../docs/specs/44-every-pane-a-dashboard.md) for the page): the province's electricity system from Hydro-Québec's open data, through a Home Assistant package (`examples/packages/quebec-grid.yaml`). The tab is a header bar over a page grid of seven cards, with one sheet that shows a card's chart at full size, and the source line the licence asks for at the foot of the page. The subject is available only while the house has `sensor.quebec_grid_demand`.

## The folder

```
src/providers/
  quebec-grid.ts           readQuebecGrid(states, clock): the sensors and the three feeds' rows, their offset-less local times as instants in the house's zone; the only file that names an entity id
src/features/quebec-grid/
  README.md
  ids.ts                   quebecIds(store): the package's sensors and the config's weather entity
  inputs.ts                readGrid(states, clock, config), gridOf(store): GridInputs, kept for as long as the hass, the config and the formatters are the same
  history.ts               gridWindows(now), deriveGridHistory(replies, now), outsideTrace(points): the recorder's hours (30 days) and days (a year), and the weather's temperature
  model.ts                 quebecModel(inputs, history, outside, range, deps): QuebecView: every card's words, figures and chart data
  charts.ts                timeChartPicture(chart, width, height, deps): a line, stacked or bar chart as marks and texts; axisOf, niceStep, midnights, rangeTicks
  dashboard.ts             quebecBar(inputs, deps): the bar, with the range tabs; quebecLayout(): the default items; the keys of the parts
  kinds.ts                 the seven item kinds, each known only while the house has the package
  sheets.ts                CHART_SHEET and the reading of its detail
  loader.ts                QuebecHistory (the windows, over the kit's WindowedHistory) and OutsideTrace (the weather's state history with attributes): controllers that load through the statistics cache while their host is shown
  index.ts                 quebecFeature: the descriptor the registry lists
  quebec-item.ts           <hp-quebec-item>: one card of the page
  quebec-chart.ts          <hp-quebec-chart>: a chart as SVG at its box's width, with its legend
  quebec-pane.ts           <hp-quebec-pane>: the chart sheet, and the source line
```

## What the page is

Demand right now (the figure, how it compares with this time yesterday, and the last hour's mean, the month's peak and the year's), the demand chart (with the month's peak dashed and the outside temperature on its own axis), where the electricity comes from (a stack by source, and the latest published hour), the neighbours (a bar for each around a centre line, and what comes in), the exchanges, the shape of the day and the energy used each day. The bar's range tabs (2 days, Week, Month, Year) are held by the dashboard pane and given to the cards and the sheet (`dashboardRangeContext`). Two days draw the feeds; the others draw the recorder's hourly and daily statistics.

## Rules worth knowing

- The feeds' times have no offset: they are Québec local time. The provider reads them in the house's zone (`zonedInstant`), never the browser's, and takes the repeated hour of the autumn change in order.
- A feed row not yet published is dropped, never drawn as a zero: the stack ends where the data does, and a faint band says "not yet published".
- A delay is said in words: every card names the time its figure is for, and production published more than four hours ago says "published late".
- Up and down are never red and green: the neighbours' bars are told apart by side and words.
- The weather entity is the house's own (`entities.weather`); its temperature is drawn only over the two days, and only when its history has one.
