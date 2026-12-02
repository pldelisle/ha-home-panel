// The Media item kinds (spec 44, spec 40, "The item registry"): a card for each speaker and the television's card, each as a kind a page of the page grid can hold.
// Pattern: a plug-in kind (Fowler, PoEAA, Plugin) for each, contributed through the descriptor's `items` (ADR 0017: the shell asks, the feature never imports the shell); one element, `<hp-media-item>`, draws them all, told which by `which` and, for a
// speaker, `sel`. A kind is known while the house has what it shows: a house with no speaker has no speaker cards, one with no television no television card. The speakers and the television are the
// library's Devices, by the room they sit in. The page's Scenes row is the shell's `card:scenes`, which Home draws too, so the library lists one Scenes card (the one-scene tile `scene:<entity_id>`, which Home's row and a custom page draw, is `scene-item.ts`'s).
// Must not: read an entity but through `inputs.ts`, draw (the element does), send a command, or import the shell or another feature.
import {html} from 'lit';
import type {Size} from '../../core/layout.ts';
import {areaOf, registriesOf} from '../../core/registry.ts';
import type {FeatureEnv, ItemContext, ItemKind} from '../../ui/feature.ts';
import './media-item.ts'; // defines <hp-media-item>
import {SPEAKER_PREFIX, TV_KEY, speakerKey, speakerOfKey} from './dashboard.ts';
import {mediaOf} from './inputs.ts';
import type {ItemPart} from './media-item.ts';

/** The item as the grid's child: the one element, told which part of Media it is, the speaker it is for and the size the grid gave it. */
const draw = (which: ItemPart, sel: string) =>
  function template(key: string, size: Size, _env: FeatureEnv, ctx: ItemContext) {
    return html`<hp-media-item
      data-key=${key}
      data-size=${size}
      .which=${which}
      .sel=${sel}
      .size=${size}
      .active=${ctx.active}
    ></hp-media-item>`;
  };

const speakerOf = (id: string, env: FeatureEnv) => mediaOf(env.store)?.speakers.find(speaker => speaker.id === id);
const hasTv = (env: FeatureEnv): boolean => mediaOf(env.store)?.tv != null;

/** `speaker:<entity_id>`: one speaker's card (`w`, or `l` while it plays; a small tile at `s`), which a tap opens the sheet of: its history, then its controls. */
export const speakerKind: ItemKind = {
  prefix: SPEAKER_PREFIX,
  group: 'devices',
  sizes: ['s', 'w', 'l'],
  default: 'w',
  keys: env => (mediaOf(env.store)?.speakers ?? []).map(speaker => speakerKey(speaker.id)),
  known: (key, env) => speakerOf(speakerOfKey(key), env) !== undefined,
  name: (key, env) => env.store.names.name(speakerOfKey(key)),
  area: (key, env) => {
    const {hass} = env.store;
    return hass ? areaOf(speakerOfKey(key), registriesOf(hass)) || null : null;
  },
  template: (key, size, env, ctx) => draw('speaker', speakerOfKey(key))(key, size, env, ctx),
};

/** `media:tv`: the television's card (`w`: power, source, the remote's keys; a small tile at `s`), which a tap opens the sheet of. */
export const tvKind: ItemKind = {
  prefix: TV_KEY,
  group: 'devices',
  sizes: ['s', 'w'],
  default: 'w',
  keys: env => (hasTv(env) ? [TV_KEY] : []),
  known: (_key, env) => hasTv(env),
  name: (_key, env) => {
    const tv = mediaOf(env.store)?.tv;
    return tv ? (tv.name ?? env.store.t(tv.defaultName)) : env.store.t('media.tv');
  },
  area: (_key, env) => mediaOf(env.store)?.tv?.areaId || null,
  template: draw('tv', ''),
};

/** Every kind Media contributes to a page, beside the scene tile: in the order the library and a layout meet them. */
export const mediaKinds: readonly ItemKind[] = [speakerKind, tvKind];
