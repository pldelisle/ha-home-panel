# 0062: The Morning brief is a sheet the shell opens on the first wake of the morning; its lines are two chains of rules

Status: accepted (2026-12-04); takes effect with the tickets of [spec 34](../specs/34-morning-brief.md)

## Context

The first person down in the morning touches the wall tablet and lands on the dashboard left the evening before. What they want then is what the day holds (the weather, the car, a Hilo challenge, the first event, the sunset) and whether anything happened while the house slept; each of those is on a different tab, and the night's door openings are on none. Every answer is already in Home Assistant: the forecast, the car, the calendars and the recorder's history.

The house rules bound the answer. The panel monitors and never acts; nothing on it is triggered by a camera or by motion; and a brief that comes back every time the screen wakes is nagging. "The first wake of the morning" is also logic that hides in an element's lifecycle and is never tested, and a list of "what happened" grows a special case per sensor unless it has a shape.

The alternatives were:

- **A brief written by a language model** (idea 27). Rejected: a key, a cost and an exposure of the house's history for text that rules can write, and nothing guarantees its words match the tiles.
- **An automation that pushes the brief** to the panel. Rejected: Home Assistant would own a display concern, and a sensor could make the brief appear, which breaks the camera and motion rule.
- **A permanent Home card.** Rejected: Home already says "now"; the brief is about a moment, and a card that stays all day says the night until the evening.
- **Remembering "shown" in Home Assistant.** Rejected: one first wake for the whole house instead of one per device; the wall tablet's first wake and a desk tablet's are different people's mornings.

## Decision

- **The shell opens the brief, on one edge of the idle timer.** On a tablet, when the idle timer goes from `idle` to `waking` because of a touch (not a presence sensor, not a change of shape), the shell asks a pure `briefDue`: the brief is on, the screen is not a phone's, the house's hour is from 5:00 to noon, the device has not shown it today, and the house has at least two of its subjects. When it is due the shell writes today's day to the device's settings (`home-panel-brief-day`), opens the brief's sheet through the sheet host (ADR 0021) and imports the feature's chunk, as it does the Ask sheet's. The idle timer's table does not change.
- **The day last shown is the only thing kept**, in the browser's settings: the brief is derived on demand from the states and the recorder, and stored nowhere.
- **The lines are two chains of named rules** in the collecting form of Chain of Responsibility (Gamma et al.), as the Status checks, the smart stack and Home's sentence are: Today (`weather`, `temperatures`, `car`, `challenge`, `events`, `sunset`) over the states at the wake, and While you slept (`doors`, `people`, `car`, `water`, `low`) over the sleep window's history, from `morning_brief.sleep_from` (22:00 by default) the evening before to the wake. A rule about something the house lacks makes no line; every word is a whole catalog message. No model.
- **It is a navigation sheet of the sheet host**, the kit's `<hp-sheet>`, not a dialog (ADR 0036 keeps dialogs for interruptions that need an answer): it asks nothing, closes by itself thirty seconds after it opens unless a touch, a key or focus goes inside it, and closes at once by Close, Escape or the backdrop.
- **Until noon a Morning brief card takes its turn in the smart stack**; its tap opens the sheet again through the same path.

## Consequences

- The trigger is a person's touch on a tablet, never a sensor: nothing in the house can make the brief appear, which keeps the camera and motion rule true by construction.
- The brief is derived and stored nowhere; the only state is one ISO day per browser, so clearing it shows the brief again and nothing else changes.
- A line exists only where a rule was written, so the brief cannot speculate; the price is that it cannot summarise or rank beyond the chain's order, and the night's door list is capped at five lines and an "and n more".
- The due check and its inputs are in the entry bundle; the sheet, its rules and its history are a lazy chunk, so a phone and a house with the brief off pay nothing.
- The night's history goes through the statistics cache with windows that start on a stable hour, and the statistics windows are the ones the live activities already ask, so the brief usually costs one state-history read.

## Read

[Spec 34](../specs/34-morning-brief.md); [ADR 0021](0021-one-sheet-host.md) (the sheet host); [ADR 0028](0028-history-on-demand-one-cache.md); [ADR 0051](0051-sleep-and-kiosk-belong-to-the-device.md) (This screen); [ADR 0058](0058-homes-sentence-is-folded-by-rules.md) (the same shape of rules); Gamma, Helm, Johnson and Vlissides, _Design Patterns_ (Chain of Responsibility).
