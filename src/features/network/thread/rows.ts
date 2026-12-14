// threadRow: one device of a Thread list as a button (spec 56): who it is and where, the peer it hears ("→ Bureau lamp, Parent") or when it was last heard, the bars, both readings ("-89 / -86") and the frame errors; a device that does not answer says so in place of the bars.
// Pattern: a template function shared by the card and the sheet (two humble objects, one row), after the kit's rows: the words and figures are the model's `ThreadRow`, the rules are `rows.css`, which each element adopts; it keeps no state and dispatches nothing itself (the caller's `open` does).
// Must not: read an entity, word a string (`words` is given), rate a link, or draw anything but the row.
import {html, nothing} from 'lit';
import {ico} from '../../../ui/icons.ts';
import './signal-bars.ts'; // defines <hp-signal-bars>
import type {ThreadRow} from './model.ts';

/** The words a row needs beyond the model's: "Parent", "Not answering". */
export interface RowWords {
  parent: string;
  silent: string;
  /** "Over the network": a LAN (TREL) link has no radio reading to show. */
  lan: string;
}

export interface RowOptions {
  /** The row says its peer ("→ Bureau lamp"): the card's list does, a router's group (whose title is the peer) does not. */
  via: boolean;
  words: RowWords;
  open: (event: Event) => void;
}

/**
 * The row as a button; its name is the model's `aria`, said once in a line only a screen reader hears, so the bars and the figures need no names of their own, and the visible words (which axe's label-in-name rule
 * would hold to an `aria-label`) are read from that line.
 */
export function threadRow(row: ThreadRow, {via, words, open}: RowOptions) {
  return html`<button
    type="button"
    class="th-row ${via ? 'via' : ''} ${row.silent ? 'silent' : ''}"
    data-key=${row.key}
    data-rating=${row.silent ? 'silent' : row.rating}
    @click=${open}
  >
    <span class="sr">${row.aria}</span>
    <span class="th-who" aria-hidden="true"><b>${row.name}</b><small>${row.sub}</small></span>
    ${
      via
        ? html`<span class="th-via" aria-hidden="true"
            >${
              row.silent
                ? row.lastHeard
                : row.peer
                  ? html`${ico('arrow', 16)}<span class="th-peer">${row.peer}</span>${
                        row.parent ? html`<em class="th-par">${words.parent}</em>` : nothing
                      }`
                  : nothing
            }</span
          >`
        : nothing
    }
    ${
      row.silent
        ? html`<span class="th-state" aria-hidden="true"><i class="th-dot"></i>${words.silent}</span>`
        : row.rating === 'lan'
          ? html`<span class="th-state lan" aria-hidden="true">${words.lan}</span>`
          : html`<span class="th-sig" aria-hidden="true"
                ><hp-signal-bars .rating=${row.rating}></hp-signal-bars
                ><span class="th-dbm num">${row.heard}<small>/</small>${row.heardBy}</span></span
              ><span class="th-err num ${row.errorHigh ? 'hi' : ''}" aria-hidden="true">${row.error ?? ''}</span>`
    }
  </button>`;
}
