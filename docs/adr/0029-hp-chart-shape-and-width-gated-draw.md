# 0029: `<hp-chart>` draws a new chart when its shape changes, and only into a place that has a width

Status: accepted (2026-11-15)

## Context

ADR 0027 keeps ApexCharts behind `<hp-chart>`: the options are plain data, and the element owns the instance, updating it with `updateOptions` when `options` changes and making a new one only for the theme, the language or the height. Energy's detail (#240) showed two cases that rule did not cover.

- **A chart that changes in kind.** The main chart is bars on a time axis for Today and Week and bars on categories for Month and Year. The library merges new options into the ones it holds, so a key one kind sets and the next does not (the axis' type, its label formatter) stays: Month, after Today, kept the datetime axis and drew empty labels. The legacy panel made a new chart at each range and never saw this; Weather and Air never change kind.
- **A chart made where nothing has a width.** A pane or a sheet not shown yet has a zero-width place, and the library wrote `NaN` into the bars (a console error, found by `chunks.spec.ts` after a language change).

## Decision

**`<hp-chart>` has a public `shape` property: a string naming the kind of chart the options describe.** A change of `shape` draws a new instance, as a change of theme, language or height does; any other change of `options` stays an `updateOptions`. An owner whose options change only in data leaves `shape` empty and is unchanged. Energy passes the kind of its axis (`mainShape`: `time` for Today and Week, `category` for Month and Year), not the range: Today to Week is an update of the chart it has.

**The first draw waits for a width.** If the chart's place has none when it would draw, `<hp-chart>` observes it with a `ResizeObserver` and draws, once, when it has one; a new update, a disconnect or a dispose cancels the wait. No owner has to know when its pane is shown.

Both rules live in the element: options stay plain data and never carry an instance, so the swap of ADR 0027 is still one module.

## Consequences

- A range tap on Energy that changes the kind of axis makes a new chart, with the library's draw animation, as the legacy panel's did at every tap; one of the same kind updates the bars. Neither asks the recorder for anything.
- A chart in a closed sheet or a hidden pane costs no draw until it is shown, which also spares the work.
- Resizing the window under a mounted chart still threw `NaN` as the pane left (#333); the amendment below fixes it.
- The harness proves both rules (`energy.spec.ts`, `chunks.spec.ts`); no Lit element is mounted in Node (ADR 0005).

## Amendment (2026-12-03, #333, #325): the element owns every redraw for a width

The `NaN` on a resize, on a pane or sheet leaving, and on a language switch came from the library's own resize listeners (`redrawOnWindowResize`, `redrawOnParentResize`): they redraw 150 ms after the event, into a place that has no width by then, or into an instance `<hp-chart>` destroyed meanwhile (`destroy` does not cancel that timer).

- The base options turn both listeners off. `<hp-chart>`'s `ResizeController` is the only thing that reacts to a new width.
- At each update, a place with no width disposes the chart (it is drawn again once the place has one, as a first draw is). A new width with the same key fits the drawing at once with an empty `updateOptions`, without the draw animation.
- `sheets.spec.ts` closes Energy's sheet by turning a phone into a tablet, and switches language then narrows the window under it; `air.spec.ts` switches language with the outside sheet's two-axis chart open. The fixture fails on any console error.

## Read

ADR 0022; ADR 0027; `docs/specs/19-energy.md`, "As built in #240"; Lit docs, Reactive properties.
