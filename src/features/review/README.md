# Review

The Review tab tells how the house did over a month or a year ([spec 45](../../../docs/specs/45-review.md), epic #856; [ADR 0049](../../../docs/adr/0049-the-review-is-computed-in-the-browser.md)): electricity and what it cost, where it went, the weather against normal, the rooms, the heat pump and the car. The panel reads the long-term statistics when the tab is opened and computes the review here, in pure modules; nothing is stored but an admin's AI summary, in the house's system data.

This folder is built in slices. **The pure core** (Review 3, #840) is here: the periods, the meter's hours, the comparisons and the degree days. **The weather** (Review 6, #843) is here too: Environment and Climate Change Canada's days and normals, Open-Meteo only where no ECCC station answers, the outdoor sensor last. **The sources** (Review 4, #841) say which statistics a house's review reads, and **the energy** (Review 5, #842) turns their hours into the period's electricity, its uses and its cost. **The tab** (Review 7, #844) is a dashboard (spec 44): its bar with the period stepper and Month, the cover and the electricity card, and the electricity sheet. **The costs and where it went** (Review 8, #845) add their cards and sheets, and the cover its cost (or, once, that the house has no price). **The day's rhythm** (Review 9, #846) adds the month's hours as a curve and its sheet beside the month before. **The weather** (Review 10, #847) wires Review 6's chain into the hub and adds its card, its sheet and the cover's average outside. **The rooms** (Review 11, #848) add the Indoors card, its sortable table of rooms and the cover's average inside. **The year** (Review 12, #849) wires Year in the bar: a year (from `review.year_start`) is read from the recorder's days and words as a month does; the day's rhythm and the rooms, read by the hour, are a month's only. **The heat pump and the car** (Review 13, #850) add their cards and sheets: the heat pump's electricity per degree day and COP, the car's km from its odometer, the kWh charged at home, per 100 km, what charging cost and a month's sessions. **Solar and batteries** (Review 14, #851) add their cards and sheets from the energy dashboard: the panels' production, the share used at home and their highest power; each battery's round trip, cycles, full days, highest power each way and what it was worth. **The summary written by AI** (Review 17, #854) asks the household's AI Task (`review.summary.entity`, else the Ask sheet's) for two short paragraphs from the cards' figures, worded as sentences in English; the text is shown only when every number in it is one of theirs, labelled as written by AI, and an admin's is kept in the house's system data (`home_panel_review`) so every screen shows it without asking again.

## The folder

```
src/features/review/
  README.md
  period.ts        ReviewPeriod (a month, or a year from any month); periodWindow(period, zone, now): the hours and days in the house's zone, cut at the hour while it runs;
                   lastCompleteMonth, step, sameLastYear, twelveBefore, yearOf, addMonths, monthsOf, firstDay, monthKey
  meter.ts         hourlyDeltas(rows, hours, cap): a meter's count per hour from its sums, resets read through, glitches above the cap set aside;
                   meanAsEnergy(rows, hours): a power sensor's hourly means (kW) as kWh; total, addHours
  compare.ts       compare(value, lastYear, twelve, kind): against last year, else the mean of the twelve months before (at least three); more, less or about the same
  core.ts          the pure core in one import (a facade the model and the loader import from)
  degree-days.ts   heatingDegreeDays(dailyMeans, unit): base 18 °C or 65 °F, unweighted, with the days that had no mean
  sources.ts       reviewSources(prefs, config, states): the energy dashboard's statistics when it has a grid import, else the panel's grid power and power roles
                   (the shared provider's flowUses, as the Energy tab reads them), else none; the setup issues; countedUses
  energy.ts        reviewEnergy({sources, window, reply, config, zone}): used, bought, sold, solar, battery, self-sufficiency, base load, the daily rows,
                   the rhythm by hour of day, the peaks, the uses and the rest, the cost from the cost statistics or review.tariff; glitches skipped everywhere
  weather.ts       reviewWeather(observed, normal, days): the month's mean, extremes, precipitation, sunshine and degree days beside its normal;
                   loadReviewWeather(sources, month, days): ECCC first for the days and the normal, Open-Meteo for what ECCC has nothing for, the sensor last
src/providers/
  climate-normals.ts   createClimateNormals({fetch, now, house, store}): ECCC's normals by NORMAL_ID (the configured station, else the nearest that has them,
                       kept on the device) and a station's daily observations (the next active station when one lists empty days); deviceStore()
  open-meteo.ts        createOpenMeteo({fetch, now, store}): the days (the forecast's past days where the archive lags) and the 1991–2020 normals;
                       every request rounds the location to 0.1°
  year.ts          yearWindow(period, zone, now): a year's days (to the end of yesterday while it runs); yearReads: its days, last year's same days, the meters' months;
                   reviewYear: the same document as a month's, from the days' rows (reviewEnergy with slot 'day'), its twelve months each beside last year's
  indoor.ts        the rooms' sources (a room's temperature, the purifier of its area's humidity and CO₂), the one hourly read, each room's month and the house's median
  inside.ts        the Indoors card's and sheet's words: the sentence, the figures, the table's rows in any column's order, the cover's chip
  appliances.ts    the heat pump's and the car's sources (`review.heat_pump`, the FordPass odometer, `review.car.charger` else the charger's power), their day reads
                   and a month's charger hours; reviewAppliances: the electricity and heat per day, the km per day, the kWh charged and the sessions, beside last year's
  appliance-words.ts  the Heat pump and Car cards' and sheets' words: per degree day, COP, per 100 km, what charging cost, the sessions' rows, the two charts
  storage.ts       storageIds: the batteries' state of charge and the power sensors a period reads (with lows and highs); reviewStorage: the panels' share used at home and
                   highest power, each battery's round trip, cycles, full days and peaks each way (reviewEnergy gives the meters' kWh and the worth at each hour's price)
  storage-words.ts the Solar and Battery cards' and sheets' words: the sentences, the figures (added over several batteries, each one's own), the two charts
  utilities.ts     reviewUtilities: the water (litres or US gallons, the 2000 L / 500 gal hour cap) and the gas (its meter's unit, its cost) in total and per day,
                   read with the electricity (reviewEnergy's `utilities`); utilityIds: the statistics they add to a period's read
  gas.ts           fitGas: each day's gas against its degree days by least squares; gasSplit: heating against hot water and cooking (the fit when it holds,
                   else earlierBase: the mean daily gas of earlier months with no heating, else none; `review.gas_use: hot_water_only`)
  figures.ts       the household's own figures (`review.figures`): their sources (the unit rows arrive in, whether the sensor keeps statistics), the hourly
                   reads of the period and last year's same hours, and each way of summing them up (total, mean, max, min, hours and days above, runs)
  figure-words.ts  a figure's value, its sentence against last year, the sheet's rows and its chart of each day
  utility-words.ts the Water and Gas cards' and sheets' words: against last year, per day and per degree day, the split or why there is none, the two charts
  observations.ts  the summary's observations: a sentence for each of the cards' figures (their own figure views), the period first, no room and no entity id;
                   englishWords: the English the model is told them in (the sheet shows them in the panel's language)
  summary.ts       the summary written by AI: the instructions (the language, two short paragraphs, nothing calculated, no cause or advice), the one text field,
                   the reply read, the number check (every number of the text one of the observations', rounded down or up to its decimals), the observations' hash
  about.ts         About this review, the cover's sheet in words: where the figures come from, what was left out and why (the setup's issues, a meter that starts late,
                   the rooms with no readings, the glitches skipped), and what leaves the house
  seen.ts          the "new" dot: isNewReview (the 1st to the 3rd, until the tab is opened this month), seenStore (`home-panel:review-seen`, every access in a try)
  model.ts         monthReads(sources, period, zone, now): a month's three reads (its hours, last year's same hours, the meters' months from 2000);
                   reviewMonth(sources, period, replies, deps): the ReviewMonth document (the electricity, last year's, the 13-month strip, the comparisons, the first month)
  hub.ts           ReviewHub, one for each panel store (reviewHubFor): the period on screen, the energy dashboard's settings once per config, the last six months' documents
                   (the month on screen, or another one: the month before, which the Rhythm sheet draws)
  loader.ts        ReviewLoader: the reactive controller a card or a sheet adds; it hands the hub the API client and the cache and asks for the month while shown
  dashboard.ts     reviewBar (the bar, its stepper and Month or Year), reviewLayout (the default page), the item keys, periodWords ("October 2026", "1 to 14 December")
  words.ts         the cards' and the sheet's words: the sentence from a Comparison, the figures with their comparisons, the strip, the cover's figures,
                   cash (money in the house's currency: `$` for a dollar or none known, the currency's code otherwise)
  costs.ts         the Costs card's and sheet's words: the sentence against last year (a negative total worded as earned), the total, the price of a kWh,
                   the cost per day, where the prices come from, and the sheet's bought, sold and fixed costs
  uses.ts          Where it went: the top five uses and everything else, their shares adding to 100 % (the largest remainder); the over-meter case;
                   the sheet's uses ranked, a device's children under it, with share, cost and change
  outside.ts       the Weather card's and sheet's words: the month against its normal (else last year), degree days, precipitation, the source line
                   (station and normals' years, or the fallbacks), the cover's chip, the temperature band and precipitation charts
  rhythm.ts        the day's rhythm: the 24 hours as the kit's curve points, the busiest hour worded in the language's clock, the curve in words, the sheet's
                   figures (busiest hour, highest hours of import and export) and its chart beside the month before, dashed
  charts.ts        dailyOptions: the electricity sheet's stacked bars a day (grid, solar used directly, battery; returned under the axis);
                   costOptions: the cost per day; usesOptions: the uses as horizontal bars
  kinds.ts         the item kinds review:cover, review:power (while the house has an electricity source, hasReview), review:costs (while it has a price, hasCosts)
                   review:devices (while it measures a use, hasUses), review:rhythm and review:weather (while the house has a place or an outdoor sensor, hasWeather)
  review-item.ts   <hp-review-item>: the cover (the kit's hero card), the electricity, Costs and Where it went cards (the Review's own glass card), and the
                   day's rhythm (the kit's chart card)
  review-pane.ts   <hp-review-pane>: the electricity, Costs, Where it went, Rhythm and Weather sheets
  sheets.ts        the sheet ids
  index.ts         reviewFeature: the descriptor (under More on a phone)
```

The hub builds the weather providers itself, over `jsonFetcher()` and `deviceStore()` (a feature may import a provider), and reads the weather only for a card or sheet that draws it (the Weather card and sheet, the cover).

The pure modules (all but the hub, the loader, the kinds, the elements, the descriptor and `seen.ts`'s storage, which reads the device's `localStorage` in a try) take values and give values: no clock (`now` is passed), no DOM, no `hass`. The zone is the formatters' `isoDay` (and `dayParts` for the hour of day), as Climate's and Energy's windows take it.
