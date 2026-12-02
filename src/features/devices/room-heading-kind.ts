// roomHeadingKind: the `devices.room:<area_id>` kind of item, a room's name as a row of the Devices page (spec 44), in front of that room's devices (`devices.room:-` is the one for the devices with no room).
// One row and nothing else. It is on the page by default and never in the library (a room's name is not a thing to add to another page), and it is known while the house has devices in that room, so a page that keeps one for a room that lost its devices drops it.
// Pattern: a plug-in kind (Fowler, PoEAA, Plugin) contributed through the descriptor's `items` (ADR 0017: the shell asks, the feature never imports the shell); the item is `<hp-devices-heading>`.
// Must not: read an entity but through `inputs.ts` (the one rule of what counts), word the name (the overview does), import the shell or another feature, or hold state.
import {html} from 'lit';
import type {ItemKind} from '../../ui/feature.ts';
import {ROOM_HEADING, roomOfHeading} from './inputs.ts';
import './devices-heading.ts'; // defines <hp-devices-heading>

export const roomHeadingKind: ItemKind = {
  prefix: ROOM_HEADING,
  group: 'devices',
  sizes: ['row'],
  default: 'row',
  // never listed: the library's Devices are devices, and a heading comes with its room
  keys: () => [],
  known: (key, {store}) => roomOfHeading(store, key) !== undefined,
  name: (key, {store}) => roomOfHeading(store, key)?.name ?? key,
  template: (key, size, {store}) =>
    html`<hp-devices-heading
      data-key=${key}
      data-size=${size}
      data-fit
      .name=${roomOfHeading(store, key)?.name ?? ''}
    ></hp-devices-heading>`,
};
