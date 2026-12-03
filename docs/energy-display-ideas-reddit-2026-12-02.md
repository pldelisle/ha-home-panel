# Energy display ideas from Reddit (2026-12-02)

How people on r/homeassistant, r/homeautomation and r/smarthome show home energy use, and what is worth borrowing for the Energy pane and the Review tab.

**Method.** Reddit search through its API, top posts of the last year plus all-time for energy, power, kWh, cost, Sankey and power-flow terms (about 170 posts), then the top comments of the six most relevant threads. Scores are Reddit upvotes on 2026-12-02. Only the post text and comments were read: the screenshots themselves were not viewed, so descriptions of a layout come from what the author wrote.

**Starting point.** The Energy pane already has a live flow for Now, a Sankey for Today and 30 days, room heating, water heating, EV and "Rest of home" groups, a 1-minute grid meter with a 5-minute average for live power, and a monthly Review tab with costs.

## What people respond to

1. **Answer a question, don't show a chart.** The best-received advice in the "energy dashboard for a non-technical 70-year-old" thread (267 points) was that people don't care about trends; they care about what to do next: "is now a good time to start the dryer, or should I wait, and until when?" The German dashboard post (213 points) does exactly this with a swipeable energy tile: power flow, today in numbers, how long the battery lasts, when to start the washing machine, and whether a choice actually saved money (including the days it didn't). [non-technical dashboard](https://www.reddit.com/r/homeassistant/comments/1sgl4e1/) · [energy carousel](https://www.reddit.com/r/homeassistant/comments/1xppcvd/)
2. **Per-device cost is what makes people look.** The most upvoted energy post of the year (1,092 points) is a household that started checking the dashboard daily once one device's use was visible next to the others. A separate post (120 points) asks why the built-in dashboard shows cost only for the total and not per device; Electricity Lens (Nov 2026) and M3 Cards 2.9 (Nov 2026) both add per-device cost and a cost table that "counts the same way as the energy dashboard, so the numbers match". [wife & heater](https://www.reddit.com/r/homeassistant/comments/1uokzqg/) · [no per-device cost](https://www.reddit.com/r/homeassistant/comments/1s5btaq/) · [Electricity Lens](https://www.reddit.com/r/homeassistant/comments/1xr0yig/) · [M3 Cards 2.9](https://www.reddit.com/r/homeassistant/comments/1xzn1bw/)
3. **Calm, single-purpose energy screens beat cluttered ones.** A clean full-page card for a desk iPad (no solar or battery forced on you, toggles to hide nodes, tap a node for a detail popup, day/night background) and the "Prism" energy card with a weather/day-night animation behind the flow both got good reactions. [clean energy card](https://www.reddit.com/r/homeassistant/comments/1uae4bq/) · [Prism energy card](https://www.reddit.com/r/homeassistant/comments/1pzceri/)
4. **A house picture with flow lines drawn over it.** "Home energy card" (716 points) asked for a house illustration with animated grid lines; a commenter showed you don't need a full SVG: draw the few flow paths in SVG over any image and drive the speed with a CSS variable. The request became a pull request on the HA frontend. [home energy card](https://www.reddit.com/r/homeassistant/comments/1mpwnhz/)
5. **Real-world metaphors for non-technical users.** Big icons, a battery drawn as a battery that is % full, lines that look like cables, and a small up/down arrow next to each number instead of a chart. One commenter planned to "steal" the "hours left on battery" figure. [same thread as 1](https://www.reddit.com/r/homeassistant/comments/1sgl4e1/)
6. **Tariff right now.** Current price as green/yellow/red on an ambient clock, and a tariff card showing which rate applies now, until when, and what it costs. [energy carousel](https://www.reddit.com/r/homeassistant/comments/1xppcvd/) · [M3 Cards 2.9](https://www.reddit.com/r/homeassistant/comments/1xzn1bw/)
7. **Odd patterns when nobody is home.** "Strange recurring power consumption pattern when nobody is home" (252 points) and "What could cause this chunk of untracked energy?" (135 points) show people use the live graph to spot standby and cycling loads, and want help finding the culprit. [recurring pattern](https://www.reddit.com/r/homeassistant/comments/1vlshgp/) · [untracked energy](https://www.reddit.com/r/homeassistant/comments/1to4hm8/)
8. **Heating decisions with real numbers.** "Using the Energy Dashboard to cut heating costs" measured week-over-week kWh and cost before and after a thermostat change: "dashboards are for decisions, not screenshots". [heating costs](https://www.reddit.com/r/homeassistant/comments/1qfht65/)
9. **Fun, glanceable takes.** An old mechanical utility-meter card with rolling digits (760 points), a TV that shows energy when you walk past, and an energy flow whose lines glow green on export and red on import. [old-style meter card](https://www.reddit.com/r/homeassistant/comments/1q6pjji/) · [TV on walk-by](https://www.reddit.com/r/homeassistant/comments/1wh8nzf/) · [glowing flow](https://www.reddit.com/r/homeassistant/comments/1wt8faj/)

## Common complaints (things to avoid)

- **Sankey ordering looks random** ("Go home energy-sankey, you're drunk", "Is it normal for the streams to cross?"). HA 2026.7 fixed the built-in flow order; our own Sankey should sort nodes by size and keep a stable order. [drunk Sankey](https://www.reddit.com/r/homeassistant/comments/1qbuxf2/) · [crossing streams](https://www.reddit.com/r/homeassistant/comments/1sqwbjm/) · [fixed in 2026.7](https://www.reddit.com/r/homeassistant/comments/1uoivff/)
- **Labels from the device instead of the circuit.** After HA 2026.11 many circuits showed the meter's device name instead of the name the user gave them. Always prefer the entity's own friendly name. [2026.11 unreadable](https://www.reddit.com/r/homeassistant/comments/1xre2df/)
- **Confusing direction words** ("Why does it think I'm dumping energy to the grid?"). Plain verbs (from grid, to the water heater) read better than import/export. [confusing tab](https://www.reddit.com/r/homeassistant/comments/1sisict/)
- **Devices that don't add up to the meter.** Already handled here by the "devices report more than the meter" note; Reddit confirms the "untracked" gap is the most common question.

## Ideas for this panel, ranked

| # | Idea | Where | Effort | Why |
|---|------|-------|--------|-----|
| 1 | **Cost per group** (room heating, water heating, EV, rest of home) next to kWh, using the same cost statistics as the Review tab so numbers match | Energy pane Today / 30 days, Review | S | Most-wanted thing on Reddit; we already have the price sensor and groups |
| 2 | **"Right now" sentence** at the top of the pane: current power, what is drawing most, and whether it is above the usual for this hour (e.g. "2.4 kW, mostly heating, a bit above a usual Tuesday evening") | Energy pane, Home smart stack | M | Answers a question instead of showing a chart |
| 3 | **Tariff tier now**: today's kWh against the daily tier threshold, with a coloured state and "X kWh left at the lower price today" | Energy pane, Live Activity pill | S | Our rate is tiered per day, so the useful "price now" is the tier, not an hourly price |
| 4 | **Small trend arrows** (vs. same hour last week / last month) beside each group's number | Energy pane tiles | S | Cheap, readable, liked by non-technical users |
| 5 | **Baseload / always-on figure**: the lowest steady power overnight, its yearly cost, and a "something keeps cycling while away" note when the live graph pulses with nobody home | Energy pane, Review | M | Common Reddit question; presence is already known |
| 6 | **Heating vs. outdoor temperature**: daily heating kWh plotted against degree-days, so a thermostat change shows as a real saving | Review tab | M | Heating dominates a Québec winter bill; matches the "decisions, not screenshots" post |
| 7 | **House picture flow**: draw the few flow paths in SVG over the house photo already used on Home, speed driven by a CSS variable | Energy pane Now | M | Highly upvoted look; we already own the house cut-outs |
| 8 | **Stable Sankey order** sorted by size, friendly entity names, plain "from/to" wording | Energy pane | S | Avoids the top three complaints |
| 9 | **Rolling-digit meter** for today's kWh on the idle clock | Idle clock | S | Fun and glanceable; optional |

Not worth borrowing: solar, battery and export features (no solar here), and PV-surplus device scheduling.

## Other places worth a look

- HA forum threads on live Sankey charts and the power-distribution card: [live Sankey](https://community.home-assistant.io/t/energy-power-flow-with-generation-and-battery-monitoring-live-sankey-charts/863230), [power distribution card](https://community.home-assistant.io/t/power-distribution-card/416621)
- Code: [Power Flow Card Plus](https://github.com/TRayDude/PowerFlowCardPlus), [clean home energy card](https://github.com/RoBro92/HACS-home-energy-card), [Prism dashboard](https://github.com/BangerTech/Prism-Dashboard), [M3 Cards](https://github.com/j0sp0r/m3-cards), [old-style meter card](https://github.com/LuckyG3000/old-style-utility-meter-card). Check each licence before copying code; ideas and layouts are fine to reuse.
