# 0069: Climate is judged against comfort ranges in the bar, against its own days on the tiles

Status: accepted (2026-12-07)

## Context

Climate's tiles carry anomaly notes (spec 37, ADR 0059), which judge a room against its own thirty days, yesterday. The household asks a different question: is the house comfortable now, and which room needs a look. A room that is always too dry is never news to a note.

The warmest and coolest room are computed twice today: `houseHead` in `src/features/climate/model.ts` and `reviewIndoor` in `src/features/review/indoor.ts`, with different rules for a one-room house. The bar of a dashboard (`Dashboard.header`) is a pure function of the house, drawn again on each change of state, so it cannot show a count that follows the clock.

## Decision

Two judgements of a room's climate exist side by side and never merge.

- **Comfort ranges in the bar, anomaly notes on the tiles.** Comfort ranges are fixed numbers with defaults (19 to 25 °C, 66 to 77 °F, 35 to 60 % humidity), the same for every room, answered at once from the states, and speak in the bar's sub-line as one sentence for the house. Anomaly notes answer from the recorder and stay on the room's tile and in its sheet. The headline wins the bar; a note never goes to the bar; a note keeps its tile.
- **One ranking rule.** `extremes` in `src/core/extremes.ts` gives the highest and the lowest of a list; the lowest only when two or more read. Climate's detail, Climate's marks and the Review call it.
- **The clock lives in the pill.** The opening pill is its own element with a 30-second tick; the bar never reads the clock.

Pattern: a pure function in core used by every feature that needs the rule (ADR 0025's "a reading two features need", applied to a rule), and the smallest element that owns the thing that changes.

## Consequences

- A room that is always dry is said every day in the bar and never as a note.
- A room colder than usual but within comfort is a note and not in the bar.
- A one-room house's Climate detail shows a dash for Coolest, as the Review already says one room.
- A phone (a bar under 420 px) does not show the headline; its tiles still carry the marks.
- The price: ranges are the same for every room, so a house that likes 18 degrees in a bedroom changes the config for all rooms.

Rejected:

- **One ranked "attention" line mixing both judgements**: a note is about yesterday and a headline about now, so a ranked mix would say yesterday's news over today's.
- **Comfort against the room's typical day**: a room that is always too dry would never be said, which is the problem.
- **A headline on every tile**: the tile already has its line, its note and now its marks.
- **A timer in the dashboard pane that redraws the bar every minute**: it would redraw the whole page for one changing count.
