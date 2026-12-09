# Car

What the Car tab reads and computes ([spec 21](../../../docs/specs/21-car.md)): the FordPass car and the Wallbox charger, their charging sessions and the history's bars. This folder holds the pure half of the first move (#249), the providers' readings, the model, the history and the loader of the second (#250), since the third (#251), the pane and the card that draw them, since the fourth (#252), the detail's read-only blocks, since the fifth (#253), the controls: the charger's card, the comfort and access card and the commands they send, and, since Dashboards 7 (#792, spec 44), the page itself: a header bar over a grid of tiles and cards, each of which opens a sheet that leads with that part's history (the car's quick actions come first in the car's, the lock's, the charging switch's and this charge's sheets, so a phone reaches them without scrolling: owner, 2026-12-03).

## The folder

```
src/providers/
  fordpass.ts              findCar(states): CarRef | null; readCar(states, config, names, ref): CarInputs; tirePsi(raw); carEntityIds(ref)
  wallbox.ts               (spec 19) gains amps, pause, lock and price on its inputs, chargingSessions(rows) and wallboxCommands.pause(target, on)
  power-history.ts         gains sessionsWindow(now, power): the Wallbox's hourly power for the sessions' year
src/core/i18n/
  format.ts                gains clock(hours, minutes): a time of day with no date, no zone
src/features/car/
  README.md
  glance.ts                glance(store): the Home pane's Car tile (the charge, the range, the plug, the locks), #267
  index.ts                 carFeature: the descriptor, `available` from `findCar`
  dashboard.ts             the page, pure: PARTS, carBar(inputs, {t, fmt}) (the bar and its chips), hasPart, carLayout(inputs), the keys `car:<part>`
  kinds.ts                 carKinds: one item kind for each part, known while the house has what it shows
  car-item.ts              <hp-car-item>: draws every kind, told which by `which`: the hero card (its lock and plug icons and the charging line), the charger, this charge, the car's numbers, lock, charging and odometer tiles, the tires card and the history's daily bars; the quick actions run here
  car-pane.ts              <hp-car-pane>: the sheets only: the detail sheet (`detailOpen`, `detail`, the part's trend, then its controls) and the history sheet; the store controller on `carIds`, `CarHistory`, `CarTrend`
  trend.ts                 the trends, pure: trendPlan(part, house), trendWindow, deriveTrend, trendOptions, trendValue
  trend-loader.ts          CarTrend: the part's trend for the range, through the panel's cache, kept ten minutes (a reactive controller)
  car-trend.ts             <hp-car-trend>: the first region of a detail sheet: the heading and the chart, or the empty sentence, or the failure
  map.ts                   mountMap(host, options, env): Home Assistant's own map element (`ha-map`), asked for through the frontend's card helpers; loadMap, mapEntities (the tracker and the home zone)
  car-map.ts               <hp-car-map>: the box the map is put in, or "Map unavailable"; a new map only when the tracker, the theme or the interaction changes
  charger-controls.ts      <hp-charger-controls>: the current limit, the charge limit, the charging and lock switches
  car-actions.ts           <hp-car-actions>: Unlock or Lock, Start… or Stop engine, Pause or Resume charging, Honk & flash; the Unlock and Start questions as the kit's `<hp-dialog>` (ADR 0035)
  charged-chart.ts         ChargedChart: the options of the sheet's two charts, made again only when their inputs changed
  car-history-sheet.ts     <hp-car-history-sheet>: what that sheet holds, the 30 days' chart (`<hp-chart>` on a card), the sessions and the last plug-in; the pane draws it in `<hp-sheet>`
  car-summary.ts, car-status.ts, car-ford.ts, car-last-plug.ts, car-sessions.ts   the read-only blocks, each over its model block
  car-tiles.ts, soc-bar.ts   the tiles and the battery bar, as template functions (soc-bar.css is the bar's)
  dialog.css               what the Car's dialogs hold beyond the kit's `<hp-dialog>` (ADR 0035): the grouped rows of the Start question
  car-art.ts               carArt(art, failed, onError), carSide(color, label), carTop(color, label): the picture and the drawn car as `svg` templates
  styles.css               what the blocks and the two control cards share; each element's own rules are `<element>.element.css`; controls.css the two cards' labels and hints
  sheets.ts                DETAIL_SHEET, HISTORY_SHEET: `car.detail`, which a tile, Home's tile and the live pill ask for, and `car.history`, which the history card asks for
  ids.ts                   carIds(store, ref): the car's entities and the Wallbox's six
  inputs.ts                readCarFeature(states, config, names): the reference, the car and the charger; carOf(store): the same, kept for the page's bar and kinds
  commands.ts              setAmps, togglePause, toggleChargerLock, remoteStart, toggleHeater, honk, lockCar, unlockCar: `Command` data
  controls.ts              carActions, chargerControls: the actions row and the charger as strings and flags, from the inputs and the held values
  keys.ts                  K: the overlay keys of the held values (the current, the locks, the ignition, the heaters)
  history.ts               carWindows(now, config), dailyEv, deriveCarHistory, monthlySessions, sessionsChartOptions
  loader.ts                CarHistory: the two windows through the statistics cache, kept fifteen minutes (a WindowedHistory of the kit)
  model.ts                 carModel(inputs, history, deps): the phone's line and the detail's read-only blocks; chargeLine, thisCharge, smallNumbers and monthCost for the dashboard's tiles
```

## The car

The car is `sensor.fordpass_<name>_soc`, the first one found, and every other entity is `<domain>.fordpass_<name>_<key>`: a `CarRef` carries the prefix and builds the ids, so the provider names a key and never a house's entity. `readCar` types every attribute the legacy sheet read. The rules are the legacy panel's: the car is plugged in unless its plug sensor says `DISCONNECTED`, and charging when the charging sensor says `CHARGING` and not `NOT_CHARGING`; the range is the charge sensor's `batteryRange`, else the `elveh` sensor's state; the name is the config's, else the picture entity's own name without "Vehicle Picture", else `''`, which the model words "Car" (the provider has no catalog). Ford's data is not always well formed, so a message's date, a plug-in's times and the last check-in are `null` where they are not dates, and a plug-in with no plug-out still reads.

**Tire pressure.** Ford reports `3.02 bar`, `302 kPa` or `43.8 psi` by Home Assistant's unit system, and sometimes a bare number: `tirePsi` converts by the unit and guesses a bare number by size (over 1,000 is pascals, over 100 kilopascals, under 10 bars, else psi). It returns psi unrounded; the model rounds to a tenth.

## The charger and its sessions

`wallbox` gains what the controls read: the current limit with its range (6 to 48 amps where the charger gives none), the charging switch, the lock and the price, each switch with its entity id and whether Home Assistant has a value for it. `chargingSessions(rows)` is the legacy `derive`'s rule over the hourly rows (`mean` and `max` in kW): hours above 0.3 kW, joined across gaps up to three hours, each session ending an hour after its last hour, with the energy as the sum of the means and the peak from `max`; under 1 kWh is no session. It lives in the provider and not here because the live pill (spec 22) needs the current session from the same rows and a feature cannot import a feature. `wallboxCommands.pause(target, on)` is the same story for "Pause charging": a `Command` as data (`switch.turn_on` or `turn_off`, the toast, the key it holds), typed by the core's `Command` and held under the core's `overlayKey`, which is what the kit's runner and elements use too, so a provider that cannot import the kit has no copy of either. A `Session` is `{start, end, kwh, peak}`.

## The 30 days' chart

The sheet's 30 days are `<hp-chart>` like Energy's month chart (#422): `dailyChartOptions` is the options as data, the kWh charged each day on `thinCategories`' day labels (one a week) and a kWh axis, on the same card as the sessions. The model gives the values, the days and the sentences (the chart's label, the line under it, and the empty state's one sentence, with no chart, when no day charged anything); the Sessions card under it says its figures are the Wallbox's. `ChargedChart` (`charged-chart.ts`) makes the options of this chart and of the months' one only when the data, the theme, the language or the screen changed. The hand-drawn SVG bars and `barsGeometry` are gone.

The Car asks two windows through the panel's cache (ADR 0028): the Wallbox's hourly `mean` and `max` for 366 days, which `chargingSessions` turns into the sessions, and the grid's and the charger's daily mean for 30 days, which `dailyEv` turns into the sheet's chart (the charger's mean kW times 24 hours, or the hours so far for today, on the days the grid has a mean for). `deriveCarHistory` makes both from the replies; `monthlySessions` groups the sessions by the month they began in, and `sessionsChartOptions` is the monthly bar chart as data, its colour handed in by the element (#252). `CarHistory` is the controller: it loads both windows together when its host is shown, not again for fifteen minutes, nothing while the host is hidden, drops a reply that is late (the host left, or the config changed) and says why a load failed at most once a minute. It is the kit's `WindowedHistory` given the Car's windows and what derives them, as `EnergyHistory` is given Energy's.

## The model

`carModel(inputs, history, deps)` is the whole view in strings and numbers: the phone's line (`Parked at home · 64.0% · 280 km · charging`) and the detail's blocks, each fact once (docs/apple-hig-audit-car-2026-11-17.md): the summary (the charge, the range, the bar with "Limit 90% · set in FordPass", and the facts: the plug and its power, the doors, windows, hood, lock, alarm and gear, what needs a look in the warning tone, and `charging`, which gives the card the car-charging wash), the status (the battery's line, the four tires, and the details as value rows), the history row (`3 sessions · 39 kWh`, the year's cost, and the 30 days' chart its sheet draws), the sessions with their tiles, months, table rows and toggle, the last plug-in, and Ford's own messages (null when there are none). Every number goes through `fmt` and every word through the catalog; a row whose sensor the car does not have is left out. The sessions' cost is at the Wallbox's price, else 7 cents. Nothing in it reads the clock: "the car last checked in at 4:05 pm" is a state, and the sessions' "today" is the history's. What the elements hold, the table's "show all" and the failed image's drawing, is not the model's: `allSessions` comes in with the deps and the image fallback is the pane's. The controls' view is `controls.ts` (#253).

Two texts of Ford's own are worded by the catalog, the tire pressure warning's subject and body, because the legacy rewrite layer knew them; any other message is shown as Ford sent it. The charger's status goes through the same table Energy's flow uses (`chargerStatusKey`, in the Wallbox provider).

## The page

Car is a dashboard (spec 44, [design.md](../../../docs/design.md) "Car, as built"): the shell draws `<hp-header-bar>` from `carBar` and the page grid of `<hp-car-item>`s from `carLayout` (the car, the charger, this charge while the cable is in, the car's numbers, the map, the tires and the charging history), saved under `layouts.car`. The lock, the charging switch and the odometer are still kinds a person can add from the library; a layout saved before they left the default keeps them (docs/car-dashboard-ideas-reddit-2026-12-03.md). The car's status line uses only Ford's own estimate of when the charge ends (`fordChargeEnd`), never a computed one; "This charge" is the Wallbox session that began with this plug-in (`currentSession`, the live pill's rule), costed at the charger's price. A part the house has no devices for is left out (`hasPart`), and a house with no FordPass car has no item. `carOf(store)` reads the car once for the bar and the kinds, and keeps it until the house, the config or the names change.

A tile is the kit's: the hero card for the car, the group tile where there is a quick action (the lock's and the charging switch's badge), the device tile for the charger and the odometer, a card of the Car's own for the tires and the kit's chart card for the history. The tile's tap asks the sheet host for `car.detail` with `{sel: <part>}` (the history card asks for `car.history`); the badge's tap runs the command through the kit's `CommandRunner`, with the held value in the panel's overlay, and never opens the sheet.

## The pane

`<hp-car-pane>` is now only the sheets, drawn by the descriptor's `dashboard.sheets` over whichever tab is shown. The detail sheet opens on the part it was asked for (a tile's, or the car when Home's tile and the live pill ask with nothing), with the sheet's own range tabs (Day, Week, Month, Year; the choice is the viewer's), then `<hp-car-trend>`, then the part's controls and the blocks the old inline detail held: the summary, the actions and Ford's messages for the car, the charger's controls, the actions for the lock and the charging switch, the tires' four pressures, the status rows for the odometer. It reads the car and the charger in `willUpdate` through `readCarFeature`, runs `carModel` and keeps the view; its store controller listens to `carIds` while a sheet is open. `CarHistory` asks its two windows when the page, whose history card draws them, is first on screen and not again for fifteen minutes; the windows go through the shell's cache (`sessionsWindow`, one definition), so each is read once for the panel.

## The map

Where the car is parked is the tracker's `latitude` and `longitude` (`positionOf` in the FordPass provider: both numbers, on the globe, and not 0 and 0), shown on Home Assistant's own map element and not on a map of the panel's: `map.ts` makes a map card through the frontend's `loadCardHelpers`, whose module defines `ha-map` (a frontend before 2026.12 has those helpers only once a dashboard's module loaded, so on a page that opened the panel first the dashboards' module is loaded through the frontend's panel router: `dashboardsLoader`), waits up to ten seconds for it, and puts one in `<hp-car-map>` with the tracker and the home zone (`zone.home`, where the house has it), fitted to both, light or dark with the panel. The page's card (`car:map`) holds it still under its tap, which opens the car's sheet, and only while the page is on screen; the car's sheet holds a second one after the summary, which takes a finger. Without the helpers, or when the element never comes, the box says "Map unavailable" (`car.map.unavailable`); the frontend's map has no tiles without network, and keeps its markers. Nothing is bundled: no map library, no tile address.

## The trend

The first region of a detail sheet is the part's history as a chart, and it is one mechanism for all of them (`trend.ts`). `trendPlan(part, house)` says which entities and which kind of reading: the recorder's statistics for the charge (`sensor.fordpass_<name>_soc`, as a percent), the charger's power (kW) and the odometer (km), and the state history for what records no statistics: the door lock (a stepped line of Locked or Unlocked), the Wallbox's current limit (steps, in amps) and the tires (the sensor's attributes: four lines, in psi to a tenth). A house with nothing to read has no plan, and the sheet says there is no history. `deriveTrend` turns the recorder's reply into lines (a state's line is held to now so that it reaches the present, a line with no point is dropped) and `trendOptions` into a chart's options as data, the axis and the tooltip written in the kind's own words. `CarTrend` (`trend-loader.ts`, after Climate's `ClimateHistory`) asks nothing while no sheet is open, keeps an entry for each part and range for ten minutes, drops a reply for a part, a range or a config that has gone since, and asks again after a failure no sooner than a minute later. The rules are pinned in `test/unit/features/car/trend.test.ts` and `trend-loader.test.ts`.

Ford's picture goes through Home Assistant's image proxy, and an `error` on it sends `car-image-failed` (src/features/car/events.ts), after which the pane hands `imageFailed` down and the drawn car (`carSide`, in the config's colour) shows for the pane's life and is never cleared, so a new address from Home Assistant is not tried. A history that did not load says why on the history card, and the live values still draw.

## The tests

Each rule is pinned with literal states and rows: the provider's under `test/unit/providers/`, this folder's under `test/unit/features/car/`. `ids.test.ts` records every id `readCarFeature` asks of the states and compares the list with `carIds`, so a subscription cannot drift from the reads. `commands.test.ts` pins every command as a literal and `controls.test.ts` the two cards' words, flags and held values in both languages. The model is tested from the test house in both languages, from literal houses for each shape of car (plugged in, unplugged, every sensor, none) and from the recorded house when there is one; the loader with a fake cache, store and host and a fake clock; the history with literal rows; and `test/unit/fixtures/moved/car.json` pins the French of every message to what the rewrite layer made of the English.

## The detail

The detail's blocks (`<hp-car-summary>`, `<hp-car-status>`, `<hp-car-ford>`) are the model's `detail` placed in the sheets, each fact once: the summary, the actions and Ford's messages in the car's sheet, and `<hp-car-status>` told by `only` which half to draw, the tires and the top view in the tires' sheet and the status rows (the odometer) in the odometer's. The model is unchanged.

The sessions table shows the latest ten, and the button asks for all of them with a `sessions-toggle` event: the pane holds which, because the model words the rows and the button, and passes it in as `allSessions`. The history sheet opens on Month (the kit's rolling 30 days, as Energy's, Climate's and Air's tabs say it), the sessions of the last 30 days from the history's own instant and no months chart; its Year tab (the kit's `<hp-range-tabs>` in the sheet's header, as Weather's and Air's, drawn by the pane) shows the year as before. The pane holds the window (`historyWindow`) for the panel's life and the model takes it in `CarModelDeps`; the row on the tab keeps saying the year. The photo's failure is the pane's: the pane keeps `imageFailed` (the legacy `imgFail`, per session) and hands it down through the detail, so a photo that did not load is asked for once and not again when the detail or the tab is opened again.

## The controls

`<hp-car-actions>` and `<hp-charger-controls>` take the pane's `inputs` and call their pure views in `willUpdate` (`carActions`, `chargerControls`) with the catalog, the formatters and the panel's held values, since the actions hold what a model must not: their two questions. A tap holds the value it asks for in the panel's overlay (`K`, and `pauseHold` for the charger's pause, which the live pill holds too) and runs a `Command` from `commands.ts` through `CommandRunner`: a failure releases the hold and says why in a toast that stays.

The actions row shows only what the house can do: Unlock (or Lock), Start… (or Stop engine) when the car has a remote start, Pause (or Resume) charging while the Wallbox answers, and Honk & flash when the car has the button, each with how things stand under its name. Unlocking and starting ask first in the kit's `<hp-dialog>` (HIG, Alerts): nothing is sent until the question's Unlock or Start; locking and stopping do not ask. The Start question holds the heaters the car runs with a remote start as switches under "Runs with every start", each saved to the car at once (HIG, Toggles: a switch shows a state in effect), which the footnote says, so Cancel is not their undo; then the seats' setting. The charger is the current limit (16 to 48 amps filtered by the Wallbox's own range, with the kilowatts at 240 V) and its lock while it answers, and one line saying since when it has not answered (the status sensor's last change, as a date and a time) while it does not; the charge limit is the summary's bar.

Departure times are not in the panel: the owner had them removed on 2026-12-09, since setting them from Home Assistant did not work on his car. Set them in Ford's own app.

The charging history card asks the sheet host for `car.history` (ADR 0021): the pane draws `<hp-car-history-sheet>` in the kit's `<hp-sheet>` while that sheet is open, on a tablet and a phone alike, so it has the kit's grabber, Close, Escape and focus return, as Weather's histories do. Opening it from another sheet closes that one first: the host's one-sheet rule.
