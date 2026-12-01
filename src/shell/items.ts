// The item registry: for each key prefix of an arrangeable page, a kind (the sizes it allows, its default size, whether the house has it, its name and its template), so a page never
// knows a subject (spec 40, "The item registry and the page grid"). This ticket registers the `card:*` kinds and the room card; the others join with the tickets that arrange them.
// Pattern: a table of plug-ins (Fowler, PoEAA, Plugin) keyed by prefix, as `home-tiles.ts` is for the glance tiles; `itemKnown` is the `known` argument `resolveLayout` takes (`src/core/layout.ts`).
// The shell imports the features' elements, a feature never imports the shell or another feature (ADR 0017); the item's template is the child `<hp-page-grid>` slots (`data-key`, `data-size`).
// Must not: read an entity but through the readers (`GLANCE_SOURCES`, `weatherCardLabel`), word anything the readers do not, hold state (the pane's `ItemContext` does) or draw a grid.
import {html, nothing, type TemplateResult} from 'lit';
import type {KindRules, LayoutClass, Size} from '../core/layout.ts';
import {weatherCardLabel} from '../features/weather/index.ts'; // defines <hp-weather-card>
import type {EmptyEvent} from '../ui/events.ts';
import type {FeatureEnv} from '../ui/feature.ts';
import {GLANCE_SOURCES, type GlanceDeps} from './home-tiles.ts';
import './glance-tile.ts'; // defines <hp-glance-tile>
import './room-item.ts'; // defines <hp-room-item>
import '../features/media/index.ts'; // defines <hp-scene-tiles>
import '../features/people/index.ts'; // defines <hp-who-card>
import '../features/security/index.ts'; // defines <hp-security-card>
import '../features/stack/index.ts'; // defines <hp-smart-stack>

/** What a template needs of the pane that draws it: the pane's live state and what a card says upward. */
export interface ItemContext {
  /** The phone's shape. */
  compact: boolean;
  /** The Home tab is on screen. */
  active: boolean;
  /** The history and the clock the glance tiles word. */
  deps: GlanceDeps;
  /** Whether the card at this key said it has nothing: its slot is hidden, as the legacy panel hid it. */
  empty(key: string): boolean;
  setEmpty(key: string, empty: boolean): void;
  /** The phone's weather card shows the Weather tab. */
  openWeather(): void;
}

export interface ItemKind extends KindRules {
  /** The start of the keys of this kind: the whole key (`card:weather`) or a prefix (`card:glance.`, `room:`). */
  prefix: string;
  /** Whether the house has the item, for a layout class (a phone has no smart stack, a house with no car no Car tile). */
  known(key: string, env: FeatureEnv, cls: LayoutClass): boolean;
  /** The item's name, for the library and a screen reader. */
  name(key: string, env: FeatureEnv): string;
  /** The item as the page grid's child: one element carrying `data-key` and `data-size`. */
  template(key: string, size: Size, env: FeatureEnv, ctx: ItemContext): TemplateResult;
}

const NO_DEPS: GlanceDeps = {history: null, now: 0};
const glanceSource = (key: string) => GLANCE_SOURCES.find(s => `card:glance.${s.key}` === key);
const always = () => true;
const emptyOf = (key: string, ctx: ItemContext) => (e: EmptyEvent) => ctx.setEmpty(key, e.detail.empty);

const KINDS: readonly ItemKind[] = [
  {
    prefix: 'card:weather',
    sizes: ['l', 'row'],
    default: 'l',
    known: always,
    name: (_key, env) => env.store.t('weather.title'),
    template: (key, size, env, ctx) =>
      html`<div
        class="card hwx${ctx.compact ? ' tap' : ''}"
        id="hwx"
        data-key=${key}
        data-size=${size}
        data-fit
        data-pane=${ctx.compact ? 'weather' : nothing}
      >
        <hp-weather-card></hp-weather-card>${
          ctx.compact
            ? html`<button
                type="button"
                class="hwx-open"
                aria-label=${weatherCardLabel(env.store)}
                @click=${() => ctx.openWeather()}
              ></button>`
            : nothing
        }
      </div>`,
  },
  {
    prefix: 'card:people',
    sizes: ['w', 'row'],
    default: 'w',
    known: always,
    name: (_key, env) => env.store.t('people.whosHome'),
    template: (key, size) =>
      html`<div class="card hwhoc" id="hwho" data-key=${key} data-size=${size} data-fit>
        <hp-who-card></hp-who-card>
      </div>`,
  },
  {
    prefix: 'card:stack',
    sizes: ['w', 'l'],
    default: 'w',
    known: (_key, _env, cls) => cls !== 'phone',
    name: (_key, env) => env.store.t('arrange.item.stack'),
    template: (key, size, _env, ctx) =>
      html`<div
        class="hstk"
        id="hstk"
        data-key=${key}
        data-size=${size}
        ?hidden=${ctx.empty(key)}
        @hp-empty=${emptyOf(key, ctx)}
      >
        <hp-smart-stack .mode=${'home'}></hp-smart-stack>
      </div>`,
  },
  {
    prefix: 'card:security',
    sizes: ['l', 'row'],
    default: 'l',
    known: always,
    name: (_key, env) => env.store.t('security.title'),
    template: (key, size) =>
      html`<div id="hsec" data-key=${key} data-size=${size} data-fit><hp-security-card></hp-security-card></div>`,
  },
  {
    prefix: 'card:scenes',
    sizes: ['row'],
    default: 'row',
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
    prefix: 'card:glance.',
    sizes: ['s', 'w'],
    default: 's',
    // the tile's reader says null where the house has nothing for it; that does not depend on the history
    known: (key, env, cls) => {
      const source = glanceSource(key);
      return !!source && source.read(env.store, NO_DEPS, {compact: cls === 'phone'}) !== null;
    },
    name: (key, env) => glanceSource(key)?.read(env.store, NO_DEPS, {compact: false})?.label ?? key,
    template: (key, size, _env, ctx) =>
      html`<div class="hgi" data-key=${key} data-size=${size} data-fit>
        <hp-glance-tile .source=${glanceSource(key)} .deps=${ctx.deps} .active=${ctx.active}></hp-glance-tile>
      </div>`,
  },
  {
    prefix: 'room:',
    sizes: ['w', 'l'],
    default: 'w',
    known: (key, env) => env.rooms.some(r => `room:${r.areaId}` === key),
    name: (key, env) => env.rooms.find(r => `room:${r.areaId}` === key)?.name ?? key,
    template: (key, size, env, ctx) =>
      html`<hp-room-item
        data-key=${key}
        data-size=${size}
        .env=${env}
        .areaId=${key.slice('room:'.length)}
        .active=${ctx.active}
      ></hp-room-item>`,
  },
];

/** The kind of a key, or undefined for a key no kind here knows. */
export const itemKind = (key: string): ItemKind | undefined => KINDS.find(k => key.startsWith(k.prefix));

/** The `known` argument of `resolveLayout`: the kind's rules for a key the house has, else null. */
export const itemKnown =
  (env: FeatureEnv, cls: LayoutClass) =>
  (key: string): KindRules | null => {
    const kind = itemKind(key);
    return kind?.known(key, env, cls) ? {sizes: kind.sizes, default: kind.default} : null;
  };

/** An item's name; the key itself for one no kind knows. */
export const itemName = (key: string, env: FeatureEnv): string => itemKind(key)?.name(key, env) ?? key;
