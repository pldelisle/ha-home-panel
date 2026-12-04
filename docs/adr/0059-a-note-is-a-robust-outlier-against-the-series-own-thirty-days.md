# 0059: A note is a robust outlier against the series' own thirty days

Status: accepted (2026-11-22)

## Context

The panel shows what every sensor reads and draws a year of energy, but it never says "this is unusual". A water heater that used half as much again as it normally does, or a bedroom two degrees colder than its own month, is seen only by someone who opens a chart and compares by eye, so a slow fault is found on the bill. The owner sends no reading out of the house for this, and wants a rule he can state in a sentence and check by hand with a spreadsheet.

The obvious rule, a day above the mean plus some multiple of the standard deviation, fails twice. Energy days are skewed (a laundry day, a cold snap), and one earlier odd day widens the standard deviation enough to hide the next one: Hampel's masking effect. A rule that cries wolf on every cold day is read by nobody.

## Decision

- **The typical day** of a series is the median of its **reference days**: the thirty complete days before the day judged. A day with no statistics row is not a reference day; the window stays the thirty calendar days, so an outage shrinks the sample and never shifts it. Fewer than fourteen reference days: nothing is judged.
- **A day stands out** when its modified z-score, `0.6745 × (value − median) / MAD` on the median absolute deviation (Iglewicz and Hoaglin, 1993), is at least 3.5 in size, **and** it is far in plain units: at least 1 kWh and a fifth of the typical day for energy, at least 1.5° for a room. The MAD is never taken under a small floor, so a perfectly steady series does not flag a rounding difference.
- **Heating** is compared only with the reference days whose outdoor daily mean was within 3° of the day judged, and not at all with fewer than seven of them or without an outdoor sensor.
- **Not judged**: today (a partial day), the whole-house total (the sum of the others), the car's charger, and any series whose typical day is under 0.5 kWh (intermittent: its median is zero).
- **A Hilo challenge day is set aside for every series**: it is neither judged nor a reference day. It is known from two sources merged: the current-rate sensor's daily maximum reaching the reward rate (the long-term statistics, the whole window), and the challenge sensor's state history leaving `off` (the recorder's state history, about ten days). A house without Hilo asks neither read and sets no day aside.
- The rule is one pure core module (`src/core/typical.ts`), and the panel computes every figure and writes every sentence from its catalogs; no model is called.

## Consequences

- The panel says "unusual for this house", never "too much": it has no notion of what a water heater should use.
- A slow drift over a month moves the median with it and is never flagged. That is a different detector and a different spec.
- A note is always a day late, because only a complete day is judged.
- A Hilo challenge day is invisible to the notes in both directions: a real fault on that day is not reported until the next ordinary day. Where only the challenge sensor's history exists, challenge days older than the recorder's state history stay among the reference days, and the median's robustness absorbs them.
- Every threshold is a unit test with literal numbers, and spec 38's rings read the same typical day.

Rejected: a mean and a standard deviation (masking, and energy days are skewed); the same weekday only (four reference days in thirty are too few for any spread); a model reading the series (readings leave the house, and the arithmetic is simple); a regression of heating on degree days (a better model of heating, but one the owner cannot check by hand; the like-weather rule is its plain version).

## Read

[Spec 37](../specs/37-anomaly-notes.md), "The decision this spec records"; Hampel, _The influence curve and its role in robust estimation_ (1974); Iglewicz and Hoaglin, _How to Detect and Handle Outliers_ (1993).
