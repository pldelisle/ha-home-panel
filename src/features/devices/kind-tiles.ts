// renderKind: the tiles of one kind of device, as the element of that kind draws them, handed the devices a group (or one item) names: the Devices pane draws a room's kinds with it, and `<hp-device-item>` draws one device.
// Pattern: one template function two elements share (ADR 0019's one-source rule, as the Lights `renderUnit` is for its tiles); a subject hands the device layer's elements what it read and never styles them (ADR 0044).
// Given `single`, each element draws its one device as the whole of its box with no heading (an item of a page, spec 40), and the element's own dialog still asks before a lock unlocks or a garage door opens.
// Must not: read an entity (the owner reads), word a heading but through `t`, or send a command (the elements do).
import {html, type TemplateResult} from 'lit';
import type {Translate} from '../../core/i18n/messages.ts';
import {familyOf} from '../../devices/covers.ts';
import {only} from '../../devices/overview.ts';
import type {DeviceReads} from '../../devices/reads.ts';
import type {DeviceKind} from '../../providers/entity-kinds.ts';
import '../../devices/alarm-tiles.ts'; // defines <hp-alarm-tiles>
import '../../devices/cover-tiles.ts'; // defines <hp-cover-tiles>
import '../../devices/fan-tiles.ts'; // defines <hp-fan-tiles>
import '../../devices/humidifier-tiles.ts'; // defines <hp-humidifier-tiles>
import '../../devices/leak-tiles.ts'; // defines <hp-leak-tiles>
import '../../devices/listed-tiles.ts'; // defines <hp-listed-tiles>
import '../../devices/lock-tiles.ts'; // defines <hp-lock-tiles>
import '../../devices/switch-tiles.ts'; // defines <hp-switch-tiles>
import '../../devices/timer-tiles.ts'; // defines <hp-timer-tiles>
import '../../devices/vacuum-tiles.ts'; // defines <hp-vacuum-tiles>
import '../../devices/valve-tiles.ts'; // defines <hp-valve-tiles>
import '../../devices/water-heater-tiles.ts'; // defines <hp-water-heater-tiles>

/** One kind's tiles for the devices `ids` names, out of what `read` holds. */
export function renderKind(
  kind: DeviceKind,
  ids: readonly string[],
  read: DeviceReads,
  t: Translate,
  single = false,
): TemplateResult {
  switch (kind) {
    case 'lock':
      return html`<hp-lock-tiles ?data-single=${single} .locks=${only(read.locks, ids)}></hp-lock-tiles>`;
    case 'cover': {
      const covers = only(read.covers, ids);
      // a garage door or a gate has its own heading in a list; a device item has none, so one element draws its cover
      if (single) return html`<hp-cover-tiles data-single .covers=${covers}></hp-cover-tiles>`;
      const gated = covers.filter(cover => familyOf(cover.deviceClass) === 'gated');
      return html`<hp-cover-tiles
          .covers=${covers.filter(cover => !gated.includes(cover))}
          .heading=${t('devices.cover.heading')}
        ></hp-cover-tiles>
        <hp-cover-tiles .covers=${gated} .heading=${t('devices.cover.garageHeading')}></hp-cover-tiles>`;
    }
    case 'switch':
      return html`<hp-switch-tiles ?data-single=${single} .switches=${only(read.switches, ids)}></hp-switch-tiles>`;
    case 'fan':
      return html`<hp-fan-tiles ?data-single=${single} .fans=${only(read.fans, ids)}></hp-fan-tiles>`;
    case 'vacuum':
      return html`<hp-vacuum-tiles ?data-single=${single} .vacuums=${only(read.vacuums, ids)}></hp-vacuum-tiles>`;
    case 'alarm':
      return html`<hp-alarm-tiles ?data-single=${single} .alarms=${only(read.alarms, ids)}></hp-alarm-tiles>`;
    case 'humidifier':
      return html`<hp-humidifier-tiles
        ?data-single=${single}
        .humidifiers=${only(read.humidifiers, ids)}
      ></hp-humidifier-tiles>`;
    case 'waterHeater':
      return html`<hp-water-heater-tiles
        ?data-single=${single}
        .heaters=${only(read.waterHeaters, ids)}
      ></hp-water-heater-tiles>`;
    case 'valve':
      return html`<hp-valve-tiles ?data-single=${single} .valves=${only(read.valves, ids)}></hp-valve-tiles>`;
    case 'timer':
      return html`<hp-timer-tiles ?data-single=${single} .timers=${only(read.timers, ids)}></hp-timer-tiles>`;
    case 'leak':
      return html`<hp-leak-tiles ?data-single=${single} .leaks=${only(read.leaks, ids)}></hp-leak-tiles>`;
    case 'calendar':
      return html`<hp-listed-tiles ?data-single=${single} .calendars=${only(read.calendars, ids)}></hp-listed-tiles>`;
    case 'todo':
      return html`<hp-listed-tiles ?data-single=${single} .todos=${only(read.todos, ids)}></hp-listed-tiles>`;
    case 'battery':
      return html`<hp-listed-tiles ?data-single=${single} .batteries=${only(read.batteries, ids)}></hp-listed-tiles>`;
  }
}
