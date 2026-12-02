# Review

The Review tab tells how the house did over a month or a year ([spec 45](../../../docs/specs/45-review.md), epic #856; [ADR 0049](../../../docs/adr/0049-the-review-is-computed-in-the-browser.md)): electricity and what it cost, where it went, the weather against normal, the rooms, the heat pump and the car. The panel reads the long-term statistics when the tab is opened and computes the review here, in pure modules; nothing is stored.

This folder is built in slices. **The pure core** (Review 3, #840) is here: the periods, the meter's hours, the comparisons and the degree days. **The weather** (Review 6, #843) is here too: Environment and Climate Change Canada's days and normals, Open-Meteo only where no ECCC station answers, the outdoor sensor last. **The sources** (Review 4, #841) say which statistics a house's review reads, and **the energy** (Review 5, #842) turns their hours into the period's electricity, its uses and its cost. The tab itself (Review 7) lands after 3.0.0.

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
```

The providers are not wired into the shell yet: the tab's loader (Review 7) builds them over the shell's `jsonFetcher()` and `deviceStore()`, as the Weather tab's archive is built.

Every file is a pure module: values in, values out; no clock (`now` is passed), no DOM, no `hass`. The zone is the formatters' `isoDay` (and `dayParts` for the hour of day), as Climate's and Energy's windows take it.
