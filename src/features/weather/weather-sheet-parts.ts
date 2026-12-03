// The drawings of a Weather detail sheet: the day strip, a day's chart with its scrub, the sun's curve, the moon and its ruler and calendar, from the numbers of sheet-data.ts, sun-sheet.ts and moon-sheet.ts.
// Pattern: template functions over the views (a humble object's drawing, Meszaros): the figures, words and places are the models', these lay them out as inline svg in the panel's tokens (no art is borrowed: the moon is a disc with its lit part from `litPath`),
// and say what a person did through the callbacks. The strip is a tablist with the arrow keys (a day named by its text, not a label), a chart a slider the pointer and the arrow keys move through the hours, the moon's calendar a grid of rows (the weekdays', then the weeks').
// Must not: compute a figure or word a string (the models do), read an entity or the clock, hold state (the sheet does), or open a sheet.
import {html, nothing, svg, type TemplateResult} from 'lit';
import {repeat} from 'lit/directives/repeat.js';
import {ico, weatherIcon} from '../../ui/icons.ts';
import {litPath} from './moon.ts';
import type {MoonSheetView} from './moon-sheet.ts';
import {BOX, boxX, nearestNode, scrubKey} from './sheet-chart.ts';
import type {ChartVariant, ChartView} from './sheet-data.ts';
import type {DayStrip} from './sheet-days.ts';
import {SUN_BOX, type SunSheetView} from './sun-sheet.ts';

// ---------- the day strip ----------

export interface StripWords {
  days: string;
  previous: string;
  next: string;
}

/** The week of days, its arrows and the chosen day in full; a tablist that the arrow keys walk. */
export function dayStripTemplate(
  strip: DayStrip,
  words: StripWords,
  select: (day: string, byKey?: boolean) => void,
): TemplateResult {
  // the arrows walk the days (past the strip's seven, which follow), Home and End go to the strip's first and last; the sheet moves the focus with the choice
  const walk = (event: KeyboardEvent): void => {
    const {cells} = strip;
    const to =
      event.key === 'ArrowLeft'
        ? strip.previous
        : event.key === 'ArrowRight'
          ? strip.next
          : event.key === 'Home'
            ? cells[0].key
            : event.key === 'End'
              ? cells[cells.length - 1].key
              : null;
    if (to === null) return;
    event.preventDefault();
    select(to, true);
  };
  // a day's name is its text, read but not shown (`.sr`), not an aria-label: the letter and the number it shows are not a part of "Sunday, November 29", and a label must hold what it shows
  return html`<div class="strip">
    <div class="days" role="tablist" aria-label=${words.days} @keydown=${walk}>
      ${repeat(
        strip.cells,
        cell => cell.key,
        cell =>
          html`<button
            type="button"
            role="tab"
            class="day${cell.today ? ' today' : ''}${cell.past ? ' past' : ''}"
            aria-selected=${cell.selected ? 'true' : 'false'}
            tabindex=${cell.selected ? '0' : '-1'}
            data-day=${cell.key}
            @click=${() => select(cell.key)}
          >
            <span class="dl" aria-hidden="true">${cell.letter}</span
            ><span class="dn num" aria-hidden="true">${cell.number}</span><span class="sr">${cell.label}</span>
          </button>`,
      )}
    </div>
    <div class="daynav">
      <button
        type="button"
        class="arrow"
        aria-label=${words.previous}
        ?disabled=${strip.previous === null}
        @click=${() => strip.previous && select(strip.previous)}
      >
        ${ico('chevl', 18)}
      </button>
      <span class="date" aria-live="polite">${strip.title}</span>
      <button
        type="button"
        class="arrow"
        aria-label=${words.next}
        ?disabled=${strip.next === null}
        @click=${() => strip.next && select(strip.next)}
      >
        ${ico('chev', 18)}
      </button>
    </div>
  </div>`;
}

// ---------- a day's chart ----------

export interface ChartHandlers {
  /** The scrub moved to this node, or ended (null). */
  scrub: (index: number | null) => void;
  /** The text of a scrub for a screen reader: "10:00 am: 3°". */
  name: (variant: ChartVariant, index: number) => string;
}

/** The chart's svg: the area and line or the bars, the axes and marks, and the scrub's line and dot; a slider over the day's hours. */
export function chartSvg(
  view: ChartView,
  variant: ChartVariant,
  scrub: number | null,
  label: string,
  handlers: ChartHandlers,
): TemplateResult {
  const {model, intensity} = variant;
  const {nodes} = model;
  const gradient = `g-${view.key}`;
  const at = (event: PointerEvent): number => {
    const box = (event.currentTarget as Element).getBoundingClientRect();
    return nearestNode(nodes, boxX(event.clientX - box.left, box.width));
  };
  const move = (event: PointerEvent): void => {
    // a finger or a pressed button scrubs; a mouse that only hovers does too
    const index = at(event);
    if (index >= 0) handlers.scrub(index);
  };
  const key = (event: KeyboardEvent): void => {
    const next = scrubKey(event.key, scrub ?? 0, nodes.length);
    if (next === null || !nodes.length) return;
    event.preventDefault();
    handlers.scrub(next);
  };
  const node = scrub === null ? null : nodes[scrub];
  const bar = intensity ? intensity.bars : model.bars;
  return html`<svg
    class="chart ${model.shape}"
    viewBox="0 0 ${BOX.width} ${BOX.height}"
    role="slider"
    tabindex="0"
    aria-label=${label}
    aria-orientation="horizontal"
    aria-valuemin="0"
    aria-valuemax=${Math.max(0, nodes.length - 1)}
    aria-valuenow=${scrub ?? 0}
    aria-valuetext=${scrub === null || !nodes.length ? nothing : handlers.name(variant, scrub)}
    @pointerdown=${(event: PointerEvent) => {
      (event.currentTarget as Element).setPointerCapture?.(event.pointerId);
      move(event);
    }}
    @pointermove=${move}
    @pointerleave=${() => handlers.scrub(null)}
    @pointercancel=${() => handlers.scrub(null)}
    @pointerup=${(event: PointerEvent) => event.pointerType === 'touch' && handlers.scrub(null)}
    @keydown=${key}
    @blur=${() => handlers.scrub(null)}
  >
    ${svg`<defs>
      <linearGradient id=${gradient} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="var(--wx-line)" stop-opacity="0.55" />
        <stop offset="1" stop-color="var(--wx-line)" stop-opacity="0.04" />
      </linearGradient>
    </defs>`}
    ${model.bands.map(band => svg`<rect class="band ${band.tone}" x="0" y=${band.y} width=${BOX.plotRight} height=${band.height} />`)}
    ${
      intensity
        ? intensity.bands.map(y => svg`<line class="grid" x1="0" x2=${BOX.plotRight} y1=${y} y2=${y} />`)
        : model.yTicks.map(
            tick => svg`<line class="grid" x1="0" x2=${BOX.plotRight} y1=${tick.position} y2=${tick.position} />`,
          )
    }
    ${model.xTicks.map(tick => svg`<line class="grid v" x1=${tick.position} x2=${tick.position} y1=${BOX.top} y2=${model.baseline} />`)}
    ${model.shape === 'line' ? svg`<path class="area" d=${model.area} fill="url(#${gradient})" /><path class="line" d=${model.line} />` : nothing}
    ${bar.map(b => svg`<rect class="bar" x=${b.x} y=${b.y} width=${b.width} height=${b.height} />`)}
    ${
      intensity
        ? intensity.labels
            .map((text, i) => svg`<text class="band-label" x="8" y=${intensity.bands[i + 1] + 16}>${text}</text>`)
            .reverse()
        : model.yTicks.map(
            (tick, i) =>
              svg`<text class="y" x=${BOX.plotRight + 12} y=${tick.position + 4}>${variant.yLabels[i]}</text>`,
          )
    }
    ${view.xLabels.map(label => svg`<text class="x" x=${label.x + 4} y=${BOX.height - 8}>${label.text}</text>`)}
    ${view.now === null ? nothing : svg`<line class="now" x1=${view.now} x2=${view.now} y1=${BOX.top} y2=${model.baseline} />`}
    ${
      model.high
        ? svg`<circle class="mark" cx=${model.high.x} cy=${model.high.y} r="4" /><text class="hl" x=${model.high.x} y=${model.high.y - 10}>${view.marks.high}</text>`
        : nothing
    }
    ${
      model.low
        ? svg`<circle class="mark" cx=${model.low.x} cy=${model.low.y} r="4" /><text class="hl" x=${model.low.x} y=${model.low.y + 20}>${view.marks.low}</text>`
        : nothing
    }
    ${
      node
        ? svg`<line class="scrub" x1=${node.x} x2=${node.x} y1=${BOX.top} y2=${model.baseline} /><circle class="knob" cx=${node.x} cy=${node.y} r="7" />`
        : nothing
    }
  </svg>`;
}

/** The condition icons along the top of the temperature chart, at their hours. */
export const chartIcons = (view: ChartView): TemplateResult =>
  html`<div class="icons" aria-hidden="true">
    ${view.icons.map(
      icon =>
        html`<span style=${`left:${(icon.x / BOX.plotRight) * 100}%`}
          >${weatherIcon(icon.condition, 20, icon.day, '')}</span
        >`,
    )}
  </div>`;

// ---------- the sun ----------

/** The day's curve over the horizon, with the first and last light and the sun's place now. */
export function sunSvg(view: SunSheetView): TemplateResult {
  const {width, height} = SUN_BOX;
  return html`<svg class="sunsvg" viewBox="0 0 ${width} ${height}" role="img" aria-label=${view.label}>
    <rect class="sky" x="0" y="0" width=${width} height=${view.horizon} />
    ${view.hours.map(h => svg`<line class="grid v" x1=${h.x} x2=${h.x} y1="0" y2=${height - 26} />`)}
    <path class="curve" d=${view.curve} />
    <line class="horizon" x1="0" x2=${width} y1=${view.horizon} y2=${view.horizon} />
    ${view.marks.map(mark => svg`<circle class="event ${mark.kind}" cx=${mark.x} cy=${mark.y} r="4" />`)}
    <circle class="sun" cx=${view.now.x} cy=${view.now.y} r="11" />
    ${view.hours.map(h => svg`<text class="x" x=${h.x + 8} y=${height - 6}>${h.text}</text>`)}
  </svg>`;
}

// ---------- the moon ----------

/** The moon as a disc: the dark side, and the lit part from the phase's age. */
export function moonDisc(age: number, size: number, label = ''): TemplateResult {
  const r = size / 2;
  return html`<svg
    class="moondisc"
    viewBox="0 0 ${size} ${size}"
    width=${size}
    height=${size}
    role=${label ? 'img' : 'presentation'}
    aria-label=${label || nothing}
  >
    <circle class="dark" cx=${r} cy=${r} r=${r - 0.5} />
    <path class="lit" d=${litPath(age, r)} />
    <circle class="rim" cx=${r} cy=${r} r=${r - 0.5} />
  </svg>`;
}

export interface RulerHandlers {
  /** The ruler moved to this share of its width (0 to 1), by a pointer. */
  at: (fraction: number) => void;
  /** A key moved it: the ruler's own steps, an hour and a day. */
  key: (event: KeyboardEvent) => void;
}

/** The ruler of hours across the days around today, with the marker at the instant shown; a slider. */
export function moonRuler(
  view: MoonSheetView,
  chosen: number,
  label: string,
  valueText: string,
  handlers: RulerHandlers,
): TemplateResult {
  const {start, end, ticks, labels} = view.ruler;
  const share = (at: number): number => ((at - start) / (end - start)) * 100;
  const pointer = (event: PointerEvent): void => {
    const box = (event.currentTarget as Element).getBoundingClientRect();
    handlers.at(box.width > 0 ? (event.clientX - box.left) / box.width : 0);
  };
  return html`<div
    class="ruler"
    role="slider"
    tabindex="0"
    aria-label=${label}
    aria-valuemin="0"
    aria-valuemax="100"
    aria-valuenow=${Math.round(share(chosen))}
    aria-valuetext=${valueText}
    @pointerdown=${(event: PointerEvent) => {
      (event.currentTarget as Element).setPointerCapture?.(event.pointerId);
      pointer(event);
    }}
    @pointermove=${(event: PointerEvent) => event.buttons > 0 && pointer(event)}
    @keydown=${handlers.key}
  >
    <div class="ticks" aria-hidden="true">
      ${ticks.map(tick => html`<i class=${tick.major ? 'major' : ''} style=${`left:${share(tick.at)}%`}></i>`)}
      <b class="marker" style=${`left:${share(chosen)}%`}></b>
    </div>
    <div class="rlabels" aria-hidden="true">
      ${labels.map(l => html`<span class=${l.today ? 'today' : ''} style=${`left:${share(l.at)}%`}>${l.text}</span>`)}
    </div>
  </div>`;
}

export interface CalendarHandlers {
  month: (by: number) => void;
  choose: (key: string) => void;
}

/** The month's calendar: each day with its phase, the arrows between months. */
export function moonCalendar(
  view: MoonSheetView,
  words: {previous: string; next: string},
  handlers: CalendarHandlers,
): TemplateResult {
  const {month} = view;
  // a grid holds rows: the weekdays' row, then a row per week (a row is `display: contents`, so the cells stay on the seven columns of `.grid7`)
  const weeks = Array.from({length: Math.ceil(month.cells.length / 7)}, (_, i) => month.cells.slice(i * 7, i * 7 + 7));
  return html`<div class="cal">
    <div class="daynav">
      <button type="button" class="arrow" aria-label=${words.previous} @click=${() => handlers.month(-1)}>
        ${ico('chevl', 18)}
      </button>
      <span class="date" aria-live="polite">${month.title}</span>
      <button type="button" class="arrow" aria-label=${words.next} @click=${() => handlers.month(1)}>
        ${ico('chev', 18)}
      </button>
    </div>
    <div class="grid7" role="grid" aria-label=${month.title}>
      <div class="week" role="row">
        ${month.weekdays.map(day => html`<span class="wd" role="columnheader">${day}</span>`)}
      </div>
      ${weeks.map(
        week =>
          html`<div class="week" role="row">
            ${week.map(cell =>
              cell === null
                ? html`<span class="blank" role="gridcell"></span>`
                : html`<button
                    type="button"
                    role="gridcell"
                    class="cell${cell.today ? ' today' : ''}${cell.selected ? ' chosen' : ''}"
                    aria-label=${cell.label}
                    aria-current=${cell.today ? 'date' : nothing}
                    @click=${() => handlers.choose(cell.key)}
                  >
                    <span class="n num">${cell.day}</span>${moonDisc(cell.age, 20)}
                  </button>`,
            )}
          </div>`,
      )}
    </div>
  </div>`;
}
