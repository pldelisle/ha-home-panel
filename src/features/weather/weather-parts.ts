// The drawings of the Weather page's cards: the hero, the Conditions card's columns, the daily list, and the card of each reading (UV, Feels like, Averages, Air quality, Wind, Precipitation, Moon, Visibility, Humidity, Pressure).
// Pattern: template functions over the model's views (a humble object's drawing, Meszaros): every word, figure and place on a bar is `weatherModel`'s (cards.ts), these only lay them out; the card's frame, the tap that opens its sheet and the Conditions card's mode
// belong to `<hp-weather-item>`, which calls them. The compass, the gauge and the moon are small inline SVG drawn from numbers, in the panel's tokens; no art is borrowed.
// Must not: compute a figure or word a string (the model does), read an entity or the clock, hold state (the item does), or open a sheet.
import {html, nothing, svg, type TemplateResult} from 'lit';
import {repeat} from 'lit/directives/repeat.js';
import {ico, weatherIcon, type IconName} from '../../ui/icons.ts';
import type {BarCard, ConditionsMode, ConditionsView, NextSun} from './cards.ts';
import {litPath} from './moon.ts';
import type {CardsView, DayRow} from './model.ts';

/** A card's title row: its small drawing and its name, in capitals by CSS. */
export const cardTitle = (icon: IconName | TemplateResult, name: string): TemplateResult =>
  html`<div class="ctitle" aria-hidden="true">
    <span class="cico">${typeof icon === 'string' ? ico(icon, 16) : icon}</span><span class="cname">${name}</span>
  </div>`;

const eye = svg`<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>`;
const gauge = svg`<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 12l4-4"/></svg>`;
export const ICONS = {eye, gauge} as const;

/** A gradient bar of a scale with the reading's dot on it (`kind` picks the UV's or the air quality's stops in CSS). */
const bar = (kind: 'uv' | 'air', at: number): TemplateResult =>
  html`<div class="gbar ${kind}" aria-hidden="true"><i style="left:${at}%"></i></div>`;

/** The UV index and the air quality: the figure, its word, a bar and a sentence. */
export function barCard(kind: 'uv' | 'air', card: BarCard): TemplateResult {
  return html`<div class="cbody">
    <b class="cval num">${card.value}</b>
    <span class="cword">${card.word}</span>
    ${bar(kind, card.at)}
    <span class="csent">${card.sentence}</span>
  </div>`;
}

export function feelsBody(card: NonNullable<CardsView['feels']>): TemplateResult {
  return html`<div class="cbody">
    <b class="cval num">${card.value}</b><span class="csent">${card.sentence}</span>
  </div>`;
}

export function averagesBody(card: NonNullable<CardsView['averages']>, today: string, average: string): TemplateResult {
  return html`<div class="cbody">
    <b class="cval num">${card.value}</b>
    <span class="cword small">${card.sentence}</span>
    <dl class="crows tight">
      <div>
        <dt>${today}</dt>
        <dd class="num">${card.today}</dd>
      </div>
      <div>
        <dt>${average}</dt>
        <dd class="num">${card.average}</dd>
      </div>
    </dl>
  </div>`;
}

/** The wind: its rows, and a compass with the arrow where the wind blows to and the speed at its centre. */
export function windBody(card: CardsView['wind']): TemplateResult {
  const ticks = Array.from({length: 36}, (_, i) => {
    const long = i % 9 === 0;
    return svg`<line x1="60" y1="${long ? 6 : 8}" x2="60" y2="${long ? 14 : 12}" transform="rotate(${i * 10} 60 60)" />`;
  });
  return html`<div class="cbody wind">
    <dl class="crows">
      ${card.rows.map(
        row =>
          html`<div>
            <dt>${row.label}</dt>
            <dd class="num">${row.value}</dd>
          </div>`,
      )}
    </dl>
    <svg class="compass" viewBox="0 0 120 120" aria-hidden="true" focusable="false">
      <g class="ticks" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" opacity=".45">${ticks}</g>
      <g class="pts" fill="currentColor" font-size="11" font-weight="700" text-anchor="middle">
        <text x="60" y="29">${card.points.n}</text>
        <text x="95" y="64">${card.points.e}</text>
        <text x="60" y="100">${card.points.s}</text>
        <text x="25" y="64">${card.points.w}</text>
      </g>
      ${
        card.arrow === null
          ? nothing
          : svg`<g transform="rotate(${card.arrow} 60 60)"><path d="M60 16l7 18h-14z" fill="currentColor" /><line x1="60" y1="34" x2="60" y2="46" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></g>`
      }
      <text x="60" y="64" text-anchor="middle" font-size="22" font-weight="800" fill="currentColor">${card.speed}</text>
      <text x="60" y="80" text-anchor="middle" font-size="10" fill="currentColor" opacity=".7">km/h</text>
    </svg>
  </div>`;
}

export function textBody(card: {value: string; unit?: string; sentence: string}): TemplateResult {
  return html`<div class="cbody">
    <b class="cval num">${card.value}${card.unit ? html`<small>${card.unit}</small>` : nothing}</b>
    <span class="csent">${card.sentence}</span>
  </div>`;
}

export function precipitationBody(card: NonNullable<CardsView['precipitation']>): TemplateResult {
  return html`<div class="cbody">
    <b class="cval num">${card.value}</b>
    <span class="cword">${card.label}</span>
    <span class="csent">${card.sentence}</span>
  </div>`;
}

/** The pressure's gauge: a 270 degree arc from low to high, the needle where the reading is, the tendency's arrow at its centre. */
export function pressureBody(card: NonNullable<CardsView['pressure']>, low: string, high: string): TemplateResult {
  const angle = -135 + (card.at / 100) * 270;
  const arrow =
    card.tendency === 'rising'
      ? svg`<path d="M60 40v-14M54 32l6-6 6 6" />`
      : card.tendency === 'falling'
        ? svg`<path d="M60 26v14M54 34l6 6 6-6" />`
        : card.tendency === 'steady'
          ? svg`<path d="M52 33h16M63 28l5 5-5 5" />`
          : nothing;
  return html`<div class="cbody gauge">
    <svg viewBox="0 0 120 100" aria-hidden="true" focusable="false">
      <path
        d="M26 86A46 46 0 1 1 94 86"
        fill="none"
        stroke="currentColor"
        stroke-opacity=".18"
        stroke-width="9"
        stroke-linecap="round"
      />
      <g transform="rotate(${angle} 60 56)">
        <line x1="60" y1="6" x2="60" y2="16" stroke="currentColor" stroke-width="5" stroke-linecap="round" />
      </g>
      <g fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
        ${arrow}
      </g>
      <text x="60" y="62" text-anchor="middle" font-size="20" font-weight="800" fill="currentColor">${card.value}</text>
      <text x="60" y="76" text-anchor="middle" font-size="10" fill="currentColor" opacity=".7">kPa</text>
    </svg>
    <div class="gends"><span>${low}</span><span>${high}</span></div>
  </div>`;
}

/** The moon: its phase's name is the card's title, its rows beside the disc with the lit part drawn from the age. */
export function moonBody(
  card: CardsView['moon'],
  labels: {illumination: string; nextFull: string; nextNew: string},
): TemplateResult {
  const r = 46;
  return html`<div class="cbody moon">
    <dl class="crows">
      <div>
        <dt>${labels.illumination}</dt>
        <dd class="num">${card.illumination}</dd>
      </div>
      <div>
        <dt>${labels.nextFull}</dt>
        <dd>${card.nextFull}</dd>
      </div>
      <div>
        <dt>${labels.nextNew}</dt>
        <dd>${card.nextNew}</dd>
      </div>
    </dl>
    <svg class="disc" viewBox="0 0 ${2 * r} ${2 * r}" aria-hidden="true" focusable="false">
      <circle class="dark" cx=${r} cy=${r} r=${r} />
      <path class="lit" d=${litPath(card.age, r)} />
    </svg>
  </div>`;
}

/** The narrow Sun card: the next event, a small arc through the day and the other event. */
export function sunBody(next: NextSun, percent: number): TemplateResult {
  // the day's arc as a half ellipse, the dot at the share of the day gone
  const angle = Math.PI * (1 - Math.min(1, Math.max(0, percent / 100)));
  const cx = 60 + 52 * Math.cos(angle);
  const cy = 46 - 38 * Math.sin(angle);
  return html`<div class="cbody sun">
    <b class="cval num time">${next.time}</b>
    <svg class="miniarc" viewBox="0 0 120 56" aria-hidden="true" focusable="false">
      <path
        d="M8 46A52 38 0 0 1 112 46"
        fill="none"
        stroke="currentColor"
        stroke-opacity=".3"
        stroke-width="2"
        stroke-dasharray="2 5"
        stroke-linecap="round"
      />
      <line x1="2" y1="46" x2="118" y2="46" stroke="currentColor" stroke-opacity=".25" />
      ${next.up ? svg`<circle cx=${cx} cy=${cy} r="6" fill="var(--m-amber)" />` : nothing}
    </svg>
    <span class="csent">${next.other}</span>
  </div>`;
}

// ---------- the Conditions card ----------

const modeIcon: Record<ConditionsMode, IconName> = {temperature: 'wx', precipitation: 'drop', wind: 'wind'};

/** The toggle of the Conditions card: one button for each mode the forecast has figures for, none while it has one. */
export function modeToggle(
  view: ConditionsView,
  mode: ConditionsMode,
  names: Record<ConditionsMode, string>,
  label: string,
  pick: (mode: ConditionsMode) => void,
): TemplateResult | typeof nothing {
  if (view.modes.length < 2) return nothing;
  return html`<div class="modes" role="group" aria-label=${label}>
    ${view.modes.map(
      m =>
        html`<button
          type="button"
          class="mode"
          aria-pressed=${m === mode ? 'true' : 'false'}
          aria-label=${names[m]}
          title=${names[m]}
          @click=${(e: Event) => {
            e.stopPropagation();
            pick(m);
          }}
        >
          ${ico(modeIcon[m], 18)}
        </button>`,
    )}
  </div>`;
}

/**
 * The hours as columns: the time, the condition's icon, the value of the mode; a sun column has the event's drawing and its word. The row scrolls
 * sideways where the card is narrower than its columns, so it sits above the card's tap and calls `open` itself (the tap stays the keyboard's way in).
 */
export function hoursColumns(view: ConditionsView, mode: ConditionsMode, open: () => void): TemplateResult {
  return html`<ol
    class="hcols"
    aria-hidden="true"
    @click=${(e: Event) => {
      e.stopPropagation();
      open();
    }}
  >
    ${repeat(
      view.columns,
      column => column.key,
      column =>
        html`<li class="hcol ${column.sun ? 'sunc' : ''}">
          <span class="hl">${column.label}</span>
          <span class="hi">${column.sun ? ico('sunup', 26) : weatherIcon(column.condition, 26, column.day, '')}</span>
          <b class="hv num">${column.values[mode]}</b>
        </li>`,
    )}
  </ol>`;
}

// ---------- the daily list ----------

/** The days as rows, each a button of its own that opens the Conditions sheet on that day; the list sits above the card's tap (weather-cards.element.css), which stays the keyboard's way to the sheet's today. */
export function dayRows(days: readonly DayRow[], open: (day: string) => void): TemplateResult {
  return html`<ol class="drows">
    ${repeat(
      days,
      day => day.dayKey,
      day =>
        html`<li class="drow">
          <button
            type="button"
            class="dtap"
            aria-label=${`${day.label}, ${day.condition}${day.pop ? ` ${day.pop}` : ''}, ${day.lo} – ${day.hi}`}
            data-day=${day.dayKey}
            @click=${(e: Event) => {
              e.stopPropagation();
              open(day.dayKey);
            }}
          ></button>
          <span class="dn" aria-hidden="true">${day.label}</span>
          <span class="di" aria-hidden="true"
            >${weatherIcon(day.icon.condition, 24, day.icon.day, '')}<small class="dp"
              >${day.pop || nothing}</small
            ></span
          >
          <span class="lo num" aria-hidden="true">${day.lo}</span>
          <span class="scale" aria-hidden="true"
            ><b style="left:${day.barLeft}%;width:${day.barWidth}%"></b>${
              day.dot === null ? nothing : html`<i style="left:${day.dot}%"></i>`
            }</span
          >
          <span class="hi num" aria-hidden="true">${day.hi}</span>
        </li>`,
    )}
  </ol>`;
}
