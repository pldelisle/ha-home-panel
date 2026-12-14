// The shape of a plug-in: what the frame needs to know about one subject of the panel, as data.
// Pattern: plug-in (Fowler, Patterns of Enterprise Application Architecture, Plugin): configuration, not code, decides
// which implementation of a subject is linked, and the registry (features.ts) is the list of these descriptors.
// Lives in the kit so a feature can type its descriptor without importing the shell (ADR 0017); the registry is the shell's.
// Must not: hold state, import a feature or the shell's elements, or draw: `pane` only returns a template.
import type {TemplateResult} from 'lit';
import type {Command} from '../core/commands.ts';
import type {HeaterPicture, LightType, PanelSystemData} from '../core/ha.ts';
import type {MessageKey} from '../core/i18n/en.ts';
import type {Item as LayoutItem, KindRules, LayoutClass, Size} from '../core/layout.ts';
import type {PanelStore} from '../core/store.ts';
import type {Chip} from './card-parts.ts';
import type {RangeTab} from './range-tabs.ts';
import type {Range} from './ranges.ts';
import type {IconName} from './icons.ts';

/** The subjects of the panel, in dock order: the fourteen tabs, and Devices, which has a room part and a tab only while some device has no room (spec 31). */
export type FeatureKey =
  | 'home'
  | 'lights'
  | 'climate'
  | 'weather'
  | 'car'
  | 'energy'
  | 'quebec'
  | 'review'
  | 'air'
  | 'media'
  | 'devices'
  | 'cams'
  | 'network'
  | 'auto';

/** What a descriptor may read: this panel's store and the sheet host's answers. */
export interface FeatureEnv {
  readonly store: PanelStore;
  /** Whether the sheet host has this element's sheet open: a pane binds it to its sheet's `open` (ADR 0021). */
  sheetOpen(id: string): boolean;
  /** What the open sheet was asked to show (the tile of a history: `{key}`), or undefined when it is not the sheet open. */
  sheetDetail(id: string): unknown;
  /** The area of the room view shown (ADR 0039), or null while a section is: a feature draws its tiles for that room only. */
  readonly room: string | null;
  /** The rooms of the house, by area and name, sorted by name (ADR 0039): Home's room cards or its Rooms row draw them, the More page of the phone's bar and the tablet's dock lists them. */
  readonly rooms: readonly {readonly areaId: string; readonly name: string}[];
  /** Whether Home shows its rooms as room cards under the scenes row, and no chips row: the Liquid Glass design on a screen that is not a phone (ADR 0043). The phone and Material keep the chips row. */
  readonly roomCards: boolean;
  /** The subjects of the panel, in registry order: Home's room cards ask each for its chip and its capsule for a room (spec 30, A6). */
  readonly features: readonly FeatureDescriptor[];
  /** Edit mode is on (spec 40): the page, if it is arrangeable, takes no taps of its own and lets its items be dragged. Absent for a panel that has no edit mode. */
  readonly editing?: boolean;
  /**
   * The house's system data as the page that draws the descriptor's items has read it (null: it has none): what a subject needs to list its items in the order the house arranged elsewhere, as Lights lists a room's
   * tiles in the order of the Lights page. Absent where no page has read it.
   */
  readonly systemData?: PanelSystemData | null;
}

/** What every item's template is given by the page that draws it: its shape, whether it is on screen and what a card says upward (a card with nothing to show hides its item). */
export interface ItemContext {
  /** The phone's shape. */
  compact: boolean;
  /** The page is on screen. */
  active: boolean;
  /** The pictures an admin chose for the rooms' heaters, by the room's key, as the page has read them with its layout; absent where the page has read none. Climate's thermostat tiles draw them, so a page of a dozen tiles reads the house's system data once. */
  pictures?: Readonly<Record<string, HeaterPicture>>;
  /** The type an admin chose for each Lights tile, by its key, as the page has read it with its layout; absent where the page has read none. Lights' tiles draw it. */
  lightTypes?: Readonly<Record<string, LightType>>;
  /**
   * The house's system data as the page has read it (its saved links, pictures and old orders), where the page reads it: the dashboards do, Home and the room views do not. An item that must act on a saved value that
   * a read of the config alone cannot give (a pair of rooms linked in a sheet) takes it from here; the page reads it once for every item.
   */
  systemData?: PanelSystemData | null;
  /** Whether the card at this key said it has nothing: its item is hidden, as the legacy panel hid it. */
  empty(key: string): boolean;
  setEmpty(key: string, empty: boolean): void;
}

/** Where the library lists a kind of item (spec 40, "The library"). */
export type ItemGroup = 'cards' | 'rooms' | 'scenes' | 'cameras' | 'devices' | 'sensors';

/**
 * A kind of item an arrangeable page can hold (spec 40, "The item registry and the page grid"): the sizes it allows, the one it takes by default, whether the house has it, its
 * name and its template. The shell's own kinds (`card:*`) are in the shell; a feature contributes its kinds through its descriptor's `items` (the shell asks, ADR 0017).
 * `Ctx` is what a page adds to the base context for its own kinds.
 */
export interface ItemKind<Ctx extends ItemContext = ItemContext> extends KindRules {
  /** The key of the kind: the whole key (`card:weather`), or a prefix ending in `:` or `.` (`room:`, `card:glance.`) that a longer key follows. */
  prefix: string;
  /** The library's group for it. */
  group: ItemGroup;
  /** Every key of this kind the house has, for the library. */
  keys(env: FeatureEnv, cls: LayoutClass): string[];
  /** Whether the house has the item, for a layout class (a phone has no smart stack, a house with no car no Car tile). */
  known(key: string, env: FeatureEnv, cls: LayoutClass): boolean;
  /** The item's name, for the library and a screen reader. */
  name(key: string, env: FeatureEnv): string;
  /** The keys of this kind that Home draws as a part of its own, not as items of its layout: what the config pins (a pinned sensor, under its heading). The library shows them as on the page, and they cannot be added a second time. Absent for a kind that has none. */
  onHome?(env: FeatureEnv, cls: LayoutClass): string[];
  /** The area the item sits in, or null: the library lists Devices by room and says a sensor's room under its name. Absent for a kind that has no area (a card, a scene). */
  area?(key: string, env: FeatureEnv): string | null;
  /** The item as the page grid's child: one element carrying `data-key` and `data-size`. */
  template(key: string, size: Size, env: FeatureEnv, ctx: Ctx): TemplateResult;
}

/** What a room card's capsule says and which kind of thing it is about (the shell draws the icon): "2 lights on", "Blinds closed", "Heating to 21°". */
export interface RoomCapsuleFact {
  kind: 'lights' | 'blinds' | 'heating';
  label: string;
}

/** What plays in a room now (spec 52): a speaker there is `playing`, the room's television is on. */
export interface RoomPlaying {
  music: boolean;
  tv: boolean;
}

/**
 * What a room's dashboard is made of, in the order it is laid out (spec 44, "A room"): the room's lights as a group tile, its media, its thermostat, its blinds and other devices, its Scenes row, its sensors and its temperature
 * chart. A subject says which of them an item is, so that the room opens in this order whichever subject lists it; an item with none (a block of a subject that lists no items) comes after them.
 */
export type RoomSlot = 'lights' | 'media' | 'climate' | 'devices' | 'scenes' | 'sensors' | 'chart';

/** An item of a room's default layout: its key and size, and the place it takes among the room's items (`RoomSlot`). */
export interface RoomItem extends LayoutItem {
  slot?: RoomSlot;
}

/** A subject's part of a room view (ADR 0039): which areas it has tiles in, and its tiles for one of them. */
export interface RoomPart {
  /** The areas this subject has a tile in, by area id: asked on every change, as `available` is. */
  areas(env: FeatureEnv): readonly string[];
  /** Its tiles for one area; its element asks for the feature's own sheets as the pane does. */
  part(env: FeatureEnv, areaId: string): TemplateResult;
  /**
   * The items of this subject's tiles in one room (spec 40, C12), by key and default size, each with the `slot` that places it among the room's other items (spec 44, "A room"): the keys of this feature's `items` (`light:<key>`, `device:<entity_id>`), so that an admin
   * arranges each tile. Absent means the part is one block, which the room's page places as a whole at the end (`card:part.<key>`, the shell's own kind, which draws `part`).
   */
  items?(env: FeatureEnv, areaId: string, cls: LayoutClass): readonly RoomItem[];
  /**
   * The items of `items` that are one unit in this room, each as its keys, the first's first (a linked pair of Lights, which the Lights page moves, sizes and removes as one block): the room's page draws a unit
   * as one wide block, and moves, removes and names it whole. Absent means every item stands alone.
   */
  units?(env: FeatureEnv, areaId: string, cls: LayoutClass): readonly (readonly string[])[];
  /**
   * Whether the part draws its own category headings (Security's Alarm, Locks, Cameras, Doors & motion): the room's page then draws no heading over its block (ADR 0075). Absent means the page heads it with the subject's title.
   */
  headed?: boolean;
  /**
   * The words at the end of a category's heading row in the room (ADR 0075), "1 of 5 on", for the room's items of one `slot` (null for the subject's block), or null for none. Absent means the subject's `reading`, if it has one.
   */
  summary?(env: FeatureEnv, areaId: string, slot: RoomSlot | null): string | null;
  /** Whether the room part shows; absent means it follows the tab's `available`. Devices draws its rooms before it has a tab (spec 31). */
  shown?(env: FeatureEnv): boolean;
  /** A short reading for the room's header ("21°", "45 %"), or null; Climate fills it, the Air ticket will. */
  chip?(env: FeatureEnv, areaId: string): string | null;
  /**
   * The same reading as a chip of the room's header bar (spec 44): its icon, the figure and the words a screen reader says for it ("Temperature 21°"), or null where the subject has none for the room. Climate gives the
   * room's temperature and Air its humidity.
   */
  reading?(env: FeatureEnv, areaId: string): Chip | null;
  /**
   * The capsule of each room's card ("2 lights on", "Heating to 21°") for the areas asked, as a map by area id with no entry for an area the subject has nothing to say about;
   * asked once for all the cards of a render, so a subject reads the house once and not once for each room. Lights and Climate fill it.
   */
  capsules?(env: FeatureEnv, areaIds: readonly string[]): ReadonlyMap<string, RoomCapsuleFact>;
  /**
   * What plays in each room (spec 52) for the areas asked: a speaker `playing`, the room's television on; a map by area id with no entry for an area where nothing plays;
   * asked once for all the cards of a render, as `capsules` is. Media fills it.
   */
  playing?(env: FeatureEnv, areaIds: readonly string[]): ReadonlyMap<string, RoomPlaying>;
}

/** The header bar's period stepper (`HeaderBarView.period`): the period's words, the steps either way and the buttons' names. */
export interface PeriodStepper {
  label: string;
  previous?: () => void;
  next?: () => void;
  previousLabel: string;
  nextLabel: string;
}

/** What a chip of the shell's header row says, which a bar's own chips may already say (`HeaderBarView.covers`). */
export type ShellChip = 'weather' | 'peak';

/**
 * The properties of the header bar a dashboard pane opens with (`<hp-header-bar>`, spec 44): the page's badge, its name (the page's `h1`, already in the panel's language), an optional
 * short sub-line and the chips on the right. The clock, Settings and the rest of the shell's header row take the bar's end slot; the shell does that, not the feature.
 */
export interface HeaderBarView {
  /** The badge's icon. */
  icon: IconName;
  /** A colour token for the badge, such as `var(--m-blue)`. */
  color: string;
  /** The page's name, worded. */
  heading: string;
  /** An optional short line under the name. */
  sub?: string;
  /** The chips at the right, in order. */
  chips: readonly Chip[];
  /**
   * The pane's range choice (Day, Week, Month, Year) as the bar's segmented control, its tabs worded: present means the pane has one. The shell's dashboard pane holds the range chosen and gives it to the pane's items
   * and sheets (`dashboardRangeContext`); a pane that has no range leaves it out.
   */
  ranges?: readonly RangeTab[];
  /**
   * The range the subject holds itself, shown chosen in `ranges` in place of the pane's own (the Review's Month or Year, which its period stepper and its cards read): a tab tapped then goes to `onRange` and not to the
   * pane's context. Absent means the pane holds the range (`dashboardRangeContext`).
   */
  range?: Range;
  /** What a tab tapped chooses when the subject holds the range (`range`). */
  onRange?: (range: Range) => void;
  /**
   * A period stepper beside the range choice (the Review's ‹ October 2026 ›): the period's words, and the step to the previous and the next one, each absent at an end (its button is then disabled); the buttons'
   * names are worded by the subject ("Previous month"). The bar asks the page for its properties again after a step (`bar-change`).
   */
  period?: PeriodStepper;
  /**
   * The shell's header chips that these chips already give, which the shell then leaves out of the bar's end: `weather` for the weather chip, `peak` for the peak-rate chip. Absent means
   * none, so the bar carries both beside the clock and Settings (the live pill and the Ask button always stay: they are not chips of a subject).
   */
  covers?: readonly ShellChip[];
  /**
   * What the subject draws in the bar beside its chips that is no figure, as a template of its own element (the Lights bar's "All off" pill): the shell slots it in the bar's `chips` slot, so the element carries `slot="chips"`.
   * The element reads and sends what it needs itself; absent means none.
   */
  pills?: TemplateResult;
}

/**
 * A subject drawn as a dashboard (spec 44, ADR 0047): a header bar over a page of items. The shell draws the bar from `header` (and again when a card says what the bar reads has changed: `BarChangeEvent`), then the page grid with the layout
 * `resolveLayout(saved[<feature key>] ?? defaultLayout(cls), known, cls)`, the items' templates coming from the feature's own `items`; edit mode works on it as on Home, and a save is
 * kept under the feature's key. The bar is not an item: an admin cannot move or remove it.
 */
export interface Dashboard {
  /** The bar's properties, asked on every change of the house the page reads. */
  header(env: FeatureEnv): HeaderBarView;
  /**
   * The items the page shows with nothing saved, in order, for a class: the keys of this feature's `items` (or of the shell's), with the sizes that leave no hole in the grid. An item the house
   * does not have is left out by the kind's `known`, so a default may list it. Phone, tablet and wide take the same order. A subject whose items are the house's own things (the Devices page: one tile for each device; the Climate page: one thermostat tile for each room) reads
   * the house through `env`; one whose items are fixed cards ignores it.
   */
  defaultLayout(cls: LayoutClass, env: FeatureEnv): LayoutItem[];
  /** The entity ids the page's own draw (the bar and the order of its items) depends on, so that it is told of nothing else (ADR 0012). Absent means every change. */
  ids?(store: PanelStore): readonly string[];
  /**
   * The element sheets this subject's items open over the screen (the Devices pane's cover sheet, the Automations flow's sheet), drawn after the grid whether this is the pane on screen or another is
   * (`overSheets`): a sheet exists only while the sheet host has it open. Absent means none.
   */
  sheets?(env: FeatureEnv): TemplateResult;
  /**
   * Draw the bar and the grid only while this is the tab on screen (the Devices page: a tile for every device in the house, whose questions and sheets would otherwise exist twice with the room views'). Its `sheets` are
   * drawn all the same. Absent means always drawn, as Home's and the cards' are.
   */
  shownOnly?: boolean;
  /**
   * What Reset this page writes for a class, where `defaultLayout` reads an order the house saved before layouts (Lights' `light_order`, which an older panel still reads and is never removed): `remove` takes the
   * class's layout away, `shadow` saves an empty one of its own (which resolves to the defaults, the old order no longer read), `none` writes nothing. Absent means the shell's `resetPlan` over the saved layouts.
   */
  resetPlan?(data: PanelSystemData, cls: LayoutClass): 'none' | 'remove' | 'shadow';
  /**
   * A second way to see the page's own things, which each person chooses for themselves (their user data's `views`): `tiles`, the layout as it is, or `list`, the items whose key starts with `prefix` drawn as one
   * full-row item `key` (a kind of this feature's `items`) where the first of them was (`listed`, core/page-view.ts). The bar then carries the choice. The layout saved is never changed by it, and edit mode
   * arranges the tiles. Absent means the page has only its tiles.
   */
  list?: {prefix: string; key: string};
}

/** One entry of a dock button's menu (spec 50): what it says, its icon and the calls it sends, built by the feature's own command tables (ADR 0023). */
export interface DockAction {
  /** Stable, for tests: `lights.allOff`, `scene.<entity_id>`, `media.pause.<entity_id>`, `media.play.<entity_id>`. */
  id: string;
  /** Worded, in the house's language. */
  label: string;
  icon: IconName;
  commands: readonly Command[];
}

export interface FeatureDescriptor {
  key: FeatureKey;
  /** The rail label, the pane heading and the More list. */
  title: MessageKey;
  /** The name for a place too narrow for the title, the phone bar's button under its icon (a name is never cut mid-word): absent when the title fits. The title stays the tooltip and the accessible name. */
  shortTitle?: MessageKey;
  icon: IconName;
  /** A colour token such as `var(--m-blue)`. */
  color: string;
  /** One of the four tabs of the phone's bar; the others sit under More. */
  phoneBar: boolean;
  /** Whether the tab is shown; absent means always. */
  available?: (env: FeatureEnv) => boolean;
  /**
   * What needs a look now, in words ("Alarm triggered", "Water leak"), or null: the section's navigation entry takes the attention glow and says it to a screen
   * reader. Absent means never (spec 31: an alarm going off, a leak).
   */
  alert?: (env: FeatureEnv) => string | null;
  /** The page's quickest actions, offered by a hold on its dock button (spec 50, ADR 0071), now; an empty list or absent means a hold shows no menu. */
  dockActions?: (env: FeatureEnv) => readonly DockAction[];
  /** The word under the section in More; absent or null means none. */
  summary?: (env: FeatureEnv) => string | null;
  /**
   * What this subject found in the house, in a line of its own words with a count where one makes sense ("12 lights in 5 rooms", "3 thermostats", "A car"), or null when the house gives it nothing to show: the welcome
   * sheet lists it (spec 42, Install 14). The subject counts its own entities and words its own line; the shell never does. Absent means the subject has no source of its own to find: it is found whenever its tab is shown, as its title.
   */
  found?: (env: FeatureEnv) => string | null;
  /**
   * The id of the element sheet that shows this subject's detail (`air.detail`): inline in the pane on a tablet, over the screen on
   * a phone, whichever tab is shown (the pane stays behind the sheet and the tab is not changed).
   */
  detailSheet?: string;
  /**
   * The ids of the other element sheets this subject's pane draws over the screen (`weather.history`): the pane stays in the page
   * behind them, whichever tab is shown, so the tab does not change.
   */
  overSheets?: readonly string[];
  /** This subject's part of a room view (ADR 0039); absent means it has none. */
  room?: RoomPart;
  /** The kinds of item this subject contributes to the pages that can be arranged; absent means none. */
  items?: readonly ItemKind[];
  /** The pane as a dashboard (spec 44): when present the shell draws the bar and the page grid, and `pane` is not drawn; absent means the pane is drawn as it is, until its ticket. */
  dashboard?: Dashboard;
  /** The pane's content: a feature's element. */
  pane: (env: FeatureEnv) => TemplateResult;
}
