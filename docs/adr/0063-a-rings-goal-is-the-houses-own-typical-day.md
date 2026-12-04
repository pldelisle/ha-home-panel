# 0063: A ring's goal is the house's own typical day, and its drawing is pure geometry

Status: accepted (2026-12-04)

## Context

Energy answers "how much" in kilowatt-hours, and a kilowatt-hour means little at a glance: "Heating: 12.4 kWh today" does not say whether today is a light day or a heavy one. Three rings in the style of a fitness ring (heating, the water heater, the car) can say it from across the room, but a ring needs a goal to fill against. A goal typed into the config is wrong each season (a heating day in October is not one in January), and the owner does not want to maintain one.

Energy's drawings already follow one rule: the flow, the Sankey and the water heater's chart are each a layout function that returns numbers, and an element that only places them, so every arc is a unit test and a state change that moves no figure writes no attribute.

## Decision

- **The goal is derived, never configured**: the median of the use's last thirty complete days, through spec 37's `typicalDay` (`src/core/typical.ts`, ADR 0059), with at least seven reference days. Today and the days with no statistics row are left out. Before seven days the ring is its track alone and says when a typical day will be known.
- **The car** is intermittent (most days are zero): its goal is the median of its _charging days_ (at least 0.5 kWh) among the thirty, with at least three of them; its row says "of a typical charging day".
- **A goal under 0.5 kWh is no goal** (heating in summer): the ring is its track and the row says there is none on a typical day.
- **The drawing is pure geometry behind a humble element**: `ringsLayout` returns each ring's radius, circumference and the dash of its first and, past 100 %, second lap (clamped to two laps, a 2 % minimum arc, one decimal), and `<hp-energy-rings>` binds them as attributes of one SVG.
- **No reward and no warning colour**: closing a ring is neither good nor bad. The rings are drawn in the load colours only (`--c-heat`, `--c-wh`, `--c-ev`; the second lap mixed toward `--c-lap-ink`), never red or green, and the copy says "of a typical day".
- The rings are a **Today** tile of the Energy dashboard (spec 44), whose sheet holds the rows; the readings are derived with the rest of Energy's history, once per load, from the year of daily power it already reads: no new window.

## Consequences

- A ring cannot say "under budget", only "less than usual"; a house that wastes every day reads 100 %.
- The goal follows the season by itself and needs no upkeep, but a ring is a week late to know a new house and lags a sudden change of habit by about two weeks (the median's half).
- A Hilo challenge day is not set aside (unlike the anomaly notes): a median over thirty days moves very little for one day, and the rings make no extra read.

Rejected: a goal in the config (upkeep, and wrong each season); the mean (one charging day or one cold day drags it); the same weekday's median (four samples); the kit's small `<hp-ring>` stretched to three tracks (it is one ring around an icon, and stays that).

## Read

[Spec 38](../specs/38-energy-rings.md), "The decision this spec records"; [ADR 0059](0059-a-note-is-a-robust-outlier-against-the-series-own-thirty-days.md) for the typical day.
