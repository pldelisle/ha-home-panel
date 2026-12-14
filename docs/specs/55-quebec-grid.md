# Spec 55: Québec grid. The province's electricity, live, from Hydro-Québec's open data

Parent: [44 Every pane a dashboard](44-every-pane-a-dashboard.md). Related: [19 Energy](19-energy.md) (the house's own power), [54 Connection map](54-connection-map.md) (the last spec written from a rendered mock-up).
Status: approved by the owner on 2026-12-14 from the rendered mock-up (tablet and phone, light and dark), below.

## What it is

A dashboard subject, **Québec grid**, that shows the province's electricity system the way the public dashboard at electricite-quebec.info does: how much Québec is using right now, where that power comes from, what flows to and from the neighbours, and how today compares with yesterday and the past month. Monitoring only: nothing on it can be tapped to change anything in the house.

It is the 14th subject of the registry, and it shows **only in a house that has the sensors** (`available`). A house outside Québec never sees it.

![Tablet, light](../images/quebec-grid-2026-12/tablet-light.png)
![Phone, dark](../images/quebec-grid-2026-12/phone-dark.png)

## What it reads

The sensors come from a Home Assistant package (the owner's is `packages/quebec_grid.yaml` in the house's config repository; `examples/` gets a copy). They read Hydro-Québec's three public feeds. The licence is CC BY-NC 4.0 and credit is required, so the page always shows the source line. The entity ids are fixed by the package; the panel reads them through **one provider**, `src/providers/quebec-grid.ts`, and nothing else names them (ADR 0025's rule).

| Entity                                                                               | State                                                                          | Attributes                                                                                                                                                                                                                                           |
| ------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `sensor.quebec_grid_demand`                                                          | MW, the latest 15-minute demand. **Its presence makes the subject available.** | -                                                                                                                                                                                                                                                    |
| `sensor.quebec_grid_production`                                                      | MW, total production, the latest published hour                                | -                                                                                                                                                                                                                                                    |
| `sensor.quebec_grid_production_hydro`, `_wind`, `_solar`, `_thermal`, `_other`       | MW, each source's latest published hour                                        | -                                                                                                                                                                                                                                                    |
| `sensor.quebec_grid_exchange_net`                                                    | MW, net exchange. **+ is out of Québec (export), − is into Québec (import)**   | -                                                                                                                                                                                                                                                    |
| `sensor.quebec_grid_exchange_new_england`, `_new_york`, `_ontario`, `_new_brunswick` | MW, same sign. New Brunswick is often `unavailable`                            | -                                                                                                                                                                                                                                                    |
| `sensor.quebec_grid_demand_feed`                                                     | the newest data time                                                           | `details`: `[{date, valeurs: {demandeTotal?}}]`, 192 rows every 15 min, 48 h. Rows not yet published have `valeurs: {}`.                                                                                                                             |
| `sensor.quebec_grid_production_feed`                                                 | the newest data time                                                           | `details`: `[{date, valeurs: {total, hydraulique?, eolien?, solaire?, thermique?, autres?}}]`, hourly at hh:30, 48 h. Unpublished hours have only `total: 0`. Thermal lags ~6 h.                                                                     |
| `sensor.quebec_grid_exchange_feed`                                                   | the newest complete hour                                                       | `details`: `[{date, Exportations: {NewEngland, NewYork, Ontario, NewBrunswick, solde_net_total} (numbers or null), Importations_Sources: {<neighbour>: {total, gas?, nuclear?, hydro?, wind?, solar?, biomass?, other?, unknown?}}}]`, hourly, 48 h. |

**Times in `details` have no offset**: they are Québec local time (`"2026-12-13T23:15:00"`). The provider turns them into instants with the house's time zone (`hass.config.time_zone`, through the core's time-zone helpers; never the browser's), so a tablet abroad still draws them right.

**History.** Week, Month and Year, the 30-day day shape, the 30 days of energy and the peaks read **hourly long-term statistics** of the value sensors (`recorder/statistics_during_period`, mean/min/max), through the core's statistics cache as Energy and Car do. The feed sensors are not recorded, so the 2-day views read `details`. A backfill script in the house's config repository loads past years into those statistics; the panel does not care where an hour came from.

**Delays to say in words, never hide.** Demand is near live (15 min). Production is published about 90 minutes late (thermal about 6 hours). The exchanges, about 1 to 2 hours. Each card names the time its figure is for.

## The page

A dashboard (spec 44, ADR 0047): the shell draws the bar and the page grid from the descriptor; items can be ordered and resized like any other page's.

**Bar**: title "Québec grid", sub-line "Hydro-Québec · updated 23:15" (the demand feed's newest time), and the range tabs **2 days · Week · Month · Year** shared by the charts (Energy's `SharedRange` pattern). 2 days draws the feeds; the others draw statistics (hourly for Week and Month, daily means for Year).

**Items** (default order and sizes as in the mock-up; tablet in two columns, phone in one):

1. **Demand right now** (hero): the 15-minute demand in big figures with "MW"; a line "at 23:15 · 3,202 MW less than this time yesterday" (or "more"; no colour for up or down); three pills: _Last hour average_ (mean of the last four 15-minute values), _Peak this month_, _Peak this year_ (the max of the hourly statistics since the 1st of the month and of January, with the 15-minute value of today if higher). When the year has no statistics before the sensors' first day, the pill reads "Peak since <date>".
2. **Demand** (chart): the demand line with a light area under it; the month's peak as a dashed line; the outside temperature on its own right axis (the house's `entities.weather` temperature history; drawn only when the weather entity has history). Legend under it. Tap opens the sheet.
3. **Where it comes from** (wide): a stacked area by source over the range, and beside it (under it on a phone) the latest published hour: the total in big figures with "MW produced at 19:30", then one row per source (icon, name, MW, percent, a thin bar). Hours not yet published are a faint band with "not yet published", never a drop to zero.
4. **Neighbours**: the net in big figures with "coming into Québec" or "going out of Québec"; one diverging bar per neighbour around a centre line, left is into Québec, right is out of it, with "in 1,000" / "out 136" on the right; "no data" for a neighbour with none. Then **What's coming in**: one stacked bar of the imports' sources summed over the neighbours (gas, nuclear, hydro, wind, other), with percents in the legend. Only from the feed's latest complete hour.
5. **Exchanges** (chart): one line per neighbour over the range, a zero line, "below the line is into Québec" in the caption.
6. **Shape of the day**: demand by hour, today against yesterday and the 30-day average of each hour (from statistics).
7. **Energy used each day**: 30 bars of the day's demand in MWh (daily mean × 24), the 30-day average as a dashed line in the caption and on the chart; today's bar solid.
8. **Source line** at the foot of the page: "Source: Hydro-Québec open data (CC BY-NC 4.0)". It is not an item and cannot be removed.

**Sheets** (over the screen on every shape, `overSheets`): tapping the Demand, Where it comes from, Neighbours or Exchanges card opens that chart full size with the range tabs (ADR 0021, as Energy's history sheet). No other sheet.

**Colours** (tokens only, no new literal colours): demand `--c-home`; hydro `--c-return`, wind `--c-ev`, solar `--c-solar`, thermal `--c-wh`, other `--c-rest`; New England `--c-grid`, New York `--c-home`, Ontario `--c-heat`, New Brunswick `--c-rest`; peaks and averages dashed `--c-heat`. **No red or green for up or down** (owner's rule). Imports and exports are told apart by side and words, not colour.

**Dock icon**: a transmission tower (`tower`, new icon in the kit, the mock's drawing). Not in the phone bar (`phoneBar: false`); it sits under More.

## Words

Every word is a catalog key, English and Québec French (`fr.ts`): "Québec grid" / "Réseau du Québec", "Demand right now" / "Demande en ce moment", "Where it comes from" / "D'où vient l'électricité", "Neighbours" / "Voisins", "Exchanges" / "Échanges", "What's coming in" / "Ce qui entre", "Shape of the day" / "Profil de la journée", "Energy used each day" / "Énergie consommée par jour", "coming into Québec" / "entre au Québec", "going out of Québec" / "sort du Québec", "not yet published" / "pas encore publié", "Peak this month" / "Pointe du mois", "Peak this year" / "Pointe de l'année", "Last hour average" / "Moyenne de la dernière heure"; sources Hydro / Hydraulique, Wind / Éolien, Solar / Solaire, Thermal / Thermique, Other renewables / Autres renouvelables; neighbours New England / Nouvelle-Angleterre, New York / New York, Ontario / Ontario, New Brunswick / Nouveau-Brunswick. MW figures go through `fmt` (French "21 271 MW").

## Empty and partial states

- No `sensor.quebec_grid_demand`: the subject is not available (no dock entry, no More row).
- A feed sensor missing or `unavailable`: its 2-day chart says "No data yet" in the card; the figures fall back to the value sensors.
- No statistics yet (a new install): Week, Month and Year charts say "History starts <first day>", and the peak pills read "since".
- Production's latest hour older than 4 h: the card's time line says so plainly ("at 19:30, published late").

## Tests

- Unit: the provider (local times to instants across a DST change; unpublished rows dropped; the sign of the exchanges; the import mix summed), the model (every card's words and figures in English and French), the layout geometry if drawn in SVG.
- e2e: a house fixture with the feeds as in the mock-up (`test/houses/`), the page on tablet and phone, a sheet opens and closes, axe has nothing to say, the subject is absent from a house without the sensors.
- Visual baselines for the page in light and dark, tablet and phone, recorded in CI's images.

## Out of scope

- Market prices (NYISO and ISO-NE): no Hydro-Québec source.
- The weather page of the reference dashboard: the Weather subject covers it.
- Alerts or automations on the grid's state.
