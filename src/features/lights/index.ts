// lightsFeature: the descriptor of the Lights subject, which the registry lists and the shell draws the rail, the phone's bar and the pane from.
// Pattern: plug-in (Fowler, PoEAA, Plugin): the feature's folder says what it is as data and one `pane` template, and its element is
// linked by importing this module. Lights sits on the phone's bar, so the More sheet never lists it and it has no summary. The pane
// binds the room whose sheet is open to the sheet host's answer (ADR 0021) and takes edit mode from the shell's env (spec 40: the page is arranged, a feature never imports the shell). Its `room` part is the Lights tiles of a room view (ADR 0039) and the lights capsule of the room's card (spec 30, A6).
// Its `items` are the Lights tiles, one `light:<key>` each.
// It re-exports `glance`, the Home pane's tile reader (glance.ts, #267), and the ids that tile subscribes to (#268).
// Must not: draw or hold state, import another feature, or read an entity itself.
import {html} from 'lit';
import {lightKind} from './light-kind.ts';
import {lightRoomItems, lightRoomUnits} from './inputs.ts';
import {lightRoomAreas} from './model.ts';
import {lightsCapsule} from './room-capsule.ts';
import {ROOM_SHEET, roomKeyOf} from './sheets.ts';
import './lights-pane.ts'; // defines <hp-lights-pane>
import './lights-room.ts'; // defines <hp-lights-room>
import {registriesOf} from '../../core/registry.ts';
import {lightAreas} from '../../providers/light-areas.ts';
import type {FeatureDescriptor} from '../../ui/feature.ts';

export const lightsFeature: FeatureDescriptor = {
  key: 'lights',
  title: 'lights.title',
  icon: 'bulb',
  color: 'var(--warn)',
  phoneBar: true,
  // the room's sheet is over the screen: the pane stays in the page behind it
  overSheets: [ROOM_SHEET],
  pane: env =>
    html`<hp-lights-pane
      .roomKey=${env.sheetOpen(ROOM_SHEET) ? roomKeyOf(env.sheetDetail(ROOM_SHEET)) : undefined}
      .editing=${env.editing === true}
    ></hp-lights-pane>`,
  // a tile of the Lights page is an item of the arrangeable pages: small or wide (spec 40)
  items: [lightKind],
  room: {
    // the areas the lights sit in; the Other tile (no area) is never a room
    areas: ({store}) => {
      const {hass} = store;
      return hass ? lightRoomAreas(lightAreas(hass.states, registriesOf(hass), store.names, store.config)) : [];
    },
    // a tile of the room is a `light:` item of the room's page, so that the lamp used most can come first (spec 40, C12)
    items: ({store, systemData}, areaId, cls) => lightRoomItems(store, areaId, systemData, cls),
    units: ({store, systemData}, areaId, cls) => lightRoomUnits(store, areaId, systemData, cls),
    part: (_env, areaId) => html`<hp-lights-room .areaId=${areaId}></hp-lights-room>`,
    // the room cards' capsules: how many of each area's lights are on, the Lights tab's tiles read once for all the cards
    capsules: ({store}, areaIds) => {
      const {hass} = store;
      if (!hass) return new Map();
      const tiles = lightAreas(hass.states, registriesOf(hass), store.names, store.config);
      return new Map(
        areaIds.flatMap(areaId => {
          const fact = lightsCapsule(tiles, hass.states, areaId, store.t);
          return fact ? [[areaId, fact] as const] : [];
        }),
      );
    },
  },
};
export {glance} from './glance.ts';
export {lightIds} from './ids.ts';
