// The shell's item registry: for each key prefix of an arrangeable page, a kind (the sizes it allows, its default size, whether the house has it, its name and its template), so a page never
// knows a subject (spec 40, "The item registry and the page grid"). The shell registers the `card:*` kinds and the room card; a feature contributes its own through its descriptor's `items`.
// Pattern: a table of plug-ins (Fowler, PoEAA, Plugin) keyed by prefix, as `home-tiles.ts` is for the glance tiles; `itemKnown` is the `known` argument `resolveLayout` takes (`src/core/layout.ts`).
// The kind's type is the kit's (`ItemKind`, ADR 0017); the shell imports the features' elements, a feature never imports the shell or another feature; the item's template is the child `<hp-page-grid>` slots (`data-key`, `data-size`).
// Must not: read an entity but through the readers (`GLANCE_SOURCES`, `weatherCardLabel`), word anything the readers do not, hold state (the pane's context does) or draw a grid.
import {html, nothing} from 'lit';
import {repeat} from 'lit/directives/repeat.js';
import type {KindRules, LayoutClass} from '../core/layout.ts';
import {weatherCardLabel, weatherFeature} from '../features/weather/index.ts'; // defines <hp-weather-card>
import {TabSelectEvent, type EmptyEvent} from '../ui/events.ts';
import type {FeatureEnv, ItemContext, ItemKind} from '../ui/feature.ts';
import {ico} from '../ui/icons.ts';
import {GLANCE_SOURCES, type GlanceDeps} from './home-tiles.ts';
import type {LibraryKind} from './library.ts';
import './glance-tile.ts'; // defines <hp-glance-tile>
import type {RoomCardView} from './room-card-view.ts';
import {roomIcon} from './room.ts';
import {blocksOf, partKey, partSubject} from './room-parts.ts';
import '../features/devices/index.ts'; // defines <hp-devices-home>, Home's device tiles (spec 31: the calendar, the to-do lists, the batteries and the pinned sensors)
import '../features/media/index.ts'; // defines <hp-scene-tiles>
import '../features/people/index.ts'; // defines <hp-who-card>
import '../features/security/index.ts'; // defines <hp-security-card>
import '../features/stack/index.ts'; // defines <hp-smart-stack>
import '../ui/room-card.ts'; // defines <hp-room-card>

/** What Home's templates are given besides the base context: the history and the clock the glance tiles word, and the room cards' views, read once for all the rooms. */
export interface HomeItemContext extends ItemContext {
  deps: GlanceDeps;
  roomView(areaId: string): RoomCardView | undefined;
}

type HomeKind = ItemKind<HomeItemContext>;

const NOT_PLAYING = {music: false, tv: false} as const;
const NO_DEPS: GlanceDeps = {history: null, now: 0};
const glanceSource = (key: string) => GLANCE_SOURCES.find(s => `card:glance.${s.key}` === key);
const always = () => true;
const emptyOf = (key: string, ctx: ItemContext) => (e: EmptyEvent) => ctx.setEmpty(key, e.detail.empty);
const roomKey = (areaId: string) => `room:${areaId}`;

const KINDS: readonly HomeKind[] = [
  {
    prefix: 'card:weather',
    group: 'cards',
    sizes: ['t', 'l', 'row'],
    default: 'l',
    keys: () => ['card:weather'],
    known: always,
    name: (_key, env) => env.store.t('weather.title'),
    template: (key, size, env, ctx) =>
      html`<div
        class="card hwx${ctx.compact ? ' tap' : ''}"
        id="hwx"
        data-key=${key}
        data-size=${size}
        data-fit
        data-pane=${ctx.compact ? weatherFeature.key : nothing}
      >
        <hp-weather-card></hp-weather-card>${
          ctx.compact
            ? html`<button
                type="button"
                class="hwx-open"
                aria-label=${weatherCardLabel(env.store)}
                @click=${(e: Event) => e.currentTarget?.dispatchEvent(new TabSelectEvent(weatherFeature.key))}
              ></button>`
            : nothing
        }
      </div>`,
  },
  {
    prefix: 'card:people',
    group: 'cards',
    sizes: ['w', 'row'],
    default: 'w',
    keys: () => ['card:people'],
    known: always,
    name: (_key, env) => env.store.t('people.whosHome'),
    // on a phone under glass, Home's sentence opens the card (the header says the greeting and the date alone): how the house is, then who is in it
    template: (key, size, env, ctx) =>
      html`<div class="card hwhoc" id="hwho" data-key=${key} data-size=${size} data-fit>
        ${
          env.store.config.homeSentence
            ? html`<hp-home-sentence class="whosay" .active=${ctx.active}></hp-home-sentence>`
            : nothing
        }
        <hp-who-card></hp-who-card>
      </div>`,
  },
  {
    prefix: 'card:stack',
    group: 'cards',
    sizes: ['s', 'w', 'l'],
    default: 'w',
    keys: () => ['card:stack'],
    known: (_key, _env, cls) => cls !== 'phone',
    name: (_key, env) => env.store.t('arrange.item.stack'),
    template: (key, size, env, ctx) =>
      html`<div
        class="hstk"
        id="hstk"
        data-key=${key}
        data-size=${size}
        ?hidden=${ctx.empty(key)}
        @hp-empty=${emptyOf(key, ctx)}
      >
        ${
          env.store.config.homeSentence
            ? html`<div class="hsay"><hp-home-sentence .active=${ctx.active}></hp-home-sentence></div>`
            : nothing
        }
        <hp-smart-stack .mode=${'home'}></hp-smart-stack>
      </div>`,
  },
  {
    prefix: 'card:security',
    group: 'cards',
    sizes: ['l', 'x', 'row'],
    default: 'l',
    keys: () => ['card:security'],
    known: always,
    name: (_key, env) => env.store.t('security.title'),
    // `active`: the door view's stream plays only while Home is the tab shown (spec 32)
    template: (key, size, _env, ctx) =>
      html`<div id="hsec" data-key=${key} data-size=${size} data-fit>
        <hp-security-card .active=${ctx.active}></hp-security-card>
      </div>`,
  },
  {
    prefix: 'card:scenes',
    group: 'cards',
    sizes: ['row'],
    default: 'row',
    keys: () => ['card:scenes'],
    known: always,
    name: (_key, env) => env.store.t('arrange.item.scenes'),
    template: (key, size, _env, ctx) =>
      html`<div
        class="hscenes"
        id="hscenes"
        data-key=${key}
        data-size=${size}
        ?hidden=${ctx.empty(key)}
        @hp-empty=${emptyOf(key, ctx)}
      >
        <hp-scene-tiles></hp-scene-tiles>
      </div>`,
  },
  {
    // the device tiles Home places (spec 31: the calendar, the to-do lists, the batteries, the pinned sensors), one row of the grid until each is an item of its own (C10); hidden while it has nothing
    prefix: 'card:devices',
    group: 'cards',
    sizes: ['row'],
    default: 'row',
    keys: () => ['card:devices'],
    known: always,
    name: (_key, env) => env.store.t('devices.title'),
    template: (key, size, _env, ctx) =>
      html`<hp-devices-home
        data-key=${key}
        data-size=${size}
        data-fit
        ?hidden=${ctx.empty(key)}
        .active=${ctx.active}
        @hp-empty=${emptyOf(key, ctx)}
      ></hp-devices-home>`,
  },
  {
    // the Rooms row (ADR 0039): where the rooms are not cards (the phone, Material's rail), one chip for each, in a row that scrolls sideways
    prefix: 'card:rooms',
    group: 'cards',
    sizes: ['row'],
    default: 'row',
    keys: () => ['card:rooms'],
    known: (_key, env) => !env.roomCards && env.rooms.length > 0,
    name: (_key, env) => env.store.t('nav.rooms'),
    template: (key, size, env) =>
      html`<nav
        class="hrooms"
        id="hrooms"
        data-key=${key}
        data-size=${size}
        data-fit
        aria-label=${env.store.t('nav.rooms')}
      >
        ${repeat(
          env.rooms,
          room => room.areaId,
          room =>
            html`<button
              type="button"
              class="hroom"
              data-room=${room.areaId}
              @click=${(e: Event) => e.currentTarget?.dispatchEvent(new TabSelectEvent({room: room.areaId}))}
            >
              ${ico(roomIcon(room.name), 18)}<span>${room.name}</span>
            </button>`,
        )}
      </nav>`,
  },
  {
    prefix: 'card:glance.',
    group: 'cards',
    sizes: ['s', 'w'],
    default: 's',
    keys: (env, cls) => GLANCE_SOURCES.map(s => `card:glance.${s.key}`).filter(k => glanceKnown(k, env, cls)),
    known: (key, env, cls) => glanceKnown(key, env, cls),
    name: (key, env) => glanceSource(key)?.read(env.store, NO_DEPS, {compact: false})?.label ?? key,
    template: (key, size, _env, ctx) =>
      html`<div class="hgi" data-key=${key} data-size=${size} data-fit>
        <hp-glance-tile .source=${glanceSource(key)} .deps=${ctx.deps} .active=${ctx.active}></hp-glance-tile>
      </div>`,
  },
  {
    // a room view's subject that lists no items of its own is one block of the room (spec 40, C12): its part, drawn as one full-row card at the end of the room; known in a room view only.
    // The room's page heads the block with the subject's title as a visible level-2 heading (ADR 0074); a part that draws its own headings (`headed`, Security) is named by its subject as a level-2 heading a screen reader
    // hears and no one sees, so the part's own headings (level 3) follow the bar's `h1` in order
    prefix: 'card:part.',
    group: 'cards',
    sizes: ['row'],
    default: 'row',
    keys: env => (env.room === null ? [] : blocksOf(env.features, env, env.room).map(f => partKey(f.key))),
    known: (key, env) => partOf(key, env) !== undefined,
    name: (key, env) => {
      const feature = partOf(key, env);
      return feature ? env.store.t(feature.title) : key;
    },
    template: (key, size, env) => {
      const feature = env.room === null ? undefined : partOf(key, env);
      return html`<div class="hpart" data-key=${key} data-size=${size} data-fit>
        ${
          feature?.room && env.room !== null
            ? html`${feature.room.headed ? html`<h2 class="sr">${env.store.t(feature.title)}</h2>` : nothing}
              ${feature.room.part(env, env.room)}`
            : nothing
        }
      </div>`;
    },
  },
  {
    prefix: 'room:',
    group: 'rooms',
    sizes: ['w', 'l', 'row'],
    default: 'w',
    keys: env => env.rooms.map(r => roomKey(r.areaId)),
    // the room cards are the Glass tablet's (no dock Rooms entry on a phone or Material, whose Rooms row is `card:rooms`): the other designs share the tablet's saved layout and must not draw them
    known: (key, env, cls) => env.roomCards && cls !== 'phone' && env.rooms.some(r => roomKey(r.areaId) === key),
    name: (key, env) => env.rooms.find(r => roomKey(r.areaId) === key)?.name ?? key,
    template: (key, size, _env, ctx) => {
      const view = ctx.roomView(key.slice('room:'.length));
      return html`<hp-room-card
        data-key=${key}
        data-size=${size}
        .areaId=${view?.areaId ?? ''}
        .name=${view?.name ?? ''}
        .icon=${view?.icon ?? 'house'}
        .image=${view?.image ?? null}
        .figures=${view?.figures ?? []}
        .capsules=${view?.capsules ?? []}
        .playing=${view?.playing ?? NOT_PLAYING}
        .playingWords=${view?.playingWords ?? []}
      ></hp-room-card>`;
    },
  },
];

// the subject a part key names, when the room view shown has it as a block
const partOf = (key: string, env: FeatureEnv) =>
  env.room === null ? undefined : blocksOf(env.features, env, env.room).find(f => f.key === partSubject(key));

// the tile's reader says null where the house has nothing for it; that does not depend on the history
function glanceKnown(key: string, env: FeatureEnv, cls: LayoutClass): boolean {
  const source = glanceSource(key);
  return !!source && source.read(env.store, NO_DEPS, {compact: cls === 'phone'}) !== null;
}

/** Whether a key is of a kind: the whole key, or, for a prefix that ends in `:` or `.`, the prefix and something after it. */
const matches = (prefix: string, key: string): boolean =>
  /[:.]$/.test(prefix) ? key.startsWith(prefix) && key.length > prefix.length : key === prefix;

/** The kinds the house has: the shell's, then those the subjects contribute. */
const kindsOf = (env: FeatureEnv): readonly ItemKind<HomeItemContext>[] => [
  ...KINDS,
  ...env.features.flatMap(f => f.items ?? []),
];

/** The kind of a key, or undefined for a key no kind knows. */
export const itemKind = (key: string, env: FeatureEnv): ItemKind<HomeItemContext> | undefined =>
  kindsOf(env).find(k => matches(k.prefix, key));

/** Every key the house has, by kind, for the library. */
export const itemKeys = (env: FeatureEnv, cls: LayoutClass): string[] => kindsOf(env).flatMap(k => k.keys(env, cls));

/** What each kind offers the library: its group and every key of it the house has, for `library` (`src/shell/library.ts`). */
export const libraryKinds = (env: FeatureEnv, cls: LayoutClass): LibraryKind[] =>
  kindsOf(env).map(k => ({
    group: k.group,
    keys: k.keys(env, cls),
    ...(k.area ? {area: (key: string) => k.area!(key, env)} : {}),
  }));

/** The keys the kinds draw on Home as parts of its own, not as items, in the registry's order: what the config pinned (a sensor). */
export const onHomeKeys = (env: FeatureEnv, cls: LayoutClass): string[] => [
  ...new Set(kindsOf(env).flatMap(k => k.onHome?.(env, cls) ?? [])),
];

/** The `known` argument of `resolveLayout`: the kind's rules for a key the house has, else null. */
export const itemKnown =
  (env: FeatureEnv, cls: LayoutClass) =>
  (key: string): KindRules | null => {
    const kind = itemKind(key, env);
    return kind?.known(key, env, cls) ? {sizes: kind.sizes, default: kind.default} : null;
  };

/** An item's name; the key itself for one no kind knows. */
export const itemName = (key: string, env: FeatureEnv): string => itemKind(key, env)?.name(key, env) ?? key;
