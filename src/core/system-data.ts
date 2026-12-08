// The panel's value in the frontend's system data, read at the edge: a tolerant parser, the Lights layout that `light_order` migrates to, and the writes of a layout, of a heater picture and of a light's type;
// who is look-only (`lookOnly`, ADR 0052) and the write that names them; whether sensitive kinds are hidden from people who are not admins (`hidesSensitive`, spec 41 D16); the house's look (`look`, read with `parseLook`, spec 41 D5); the person's `seen_version`, kept only when it is a version (spec 42, Install 16), and their `tour`, kept only as `done` (Install 15);
// and the Review's kept summaries under their own key (spec 45, Review 17), read and written the same way.
// Pattern: parse, don't validate (King, 2019) and tolerant reader (Fowler), with superstruct as `src/core/config.ts` does (ADR 0015); spec 40, "The layout model" and "Saving".
// A bad leaf is dropped and the rest kept; a key this panel does not know stays as it is, for an older or newer panel on another screen that wrote it.
// Must not: throw, mutate its argument, touch the DOM or a global, remove `light_order` (an older panel still reads it), or import outside `src/core/`.
import {is, number, size, string, type, type Infer} from 'superstruct';
import type {
  HeaterPicture,
  LightType,
  PanelSystemData,
  PanelUserData,
  ReviewSummaryData,
  ReviewSummaryEntry,
} from './ha.ts';
import {parseLook} from './look.ts';
import {parseViews} from './page-view.ts';
import {isVersion} from './whats-new.ts';
import {pickSaved, type Item, type LayoutClass, type PageId, type SavedLayout} from './layout.ts';

/** The pictures an admin can give a room's heater, in the order the Picture menu offers them. The core cannot import the kit, so a test holds them to its drawn objects. */
export const HEATER_PICTURES: readonly HeaterPicture[] = ['baseboard', 'convector', 'radiator', 'thermostat'];

/** The value is one of the four heater pictures. */
export const isHeaterPicture = (value: unknown): value is HeaterPicture =>
  HEATER_PICTURES.some(known => known === value);

/** The kinds of fixture an admin can give a light, in the order the Type menu offers them. */
export const LIGHT_TYPES: readonly LightType[] = ['suspended', 'recessed', 'lamp', 'wall'];

/** The value is one of the four light types. */
export const isLightType = (value: unknown): value is LightType => LIGHT_TYPES.some(known => known === value);

/** The frontend system data's key that holds the panel's value, for every screen of the house (ADR 0046): the order and links of Lights, the layouts, the dock, the pages and the heater pictures. */
export const SYSTEM_DATA_KEY = 'home_panel';

const CLASSES: readonly LayoutClass[] = ['phone', 'tablet', 'wide'];

/** How many custom pages the house can have, and how long a page's name can be. */
export const MAX_PAGES = 8;
export const MAX_PAGE_NAME = 24;

// `type` lets a field of a later version through; the size is any text, and `resolveLayout` gives a size the kind does not allow its default
const ItemStruct = type({key: size(string(), 1, Infinity), size: size(string(), 1, Infinity)});
const PageStruct = type({id: size(string(), 1, Infinity), name: string(), icon: size(string(), 1, Infinity)});

type PageEntry = Infer<typeof PageStruct>;

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const strings = (v: unknown): string[] => (Array.isArray(v) ? v.filter((k): k is string => typeof k === 'string') : []);

/** A saved layout, or null when it has no list of items; the items of a bad shape are dropped, so are the keys of `hidden` that are not text. */
function parseLayout(raw: unknown): SavedLayout | null {
  if (!isRecord(raw) || !Array.isArray(raw.items)) return null;
  const items = raw.items.filter((i): i is Item => is(i, ItemStruct)).map(({key, size}) => ({key, size}));
  return {items, hidden: strings(raw.hidden)};
}

function parseLayouts(raw: unknown): NonNullable<PanelSystemData['layouts']> | null {
  if (!isRecord(raw)) return null;
  const layouts: NonNullable<PanelSystemData['layouts']> = {};
  for (const [page, byClass] of Object.entries(raw)) {
    if (!isRecord(byClass)) continue;
    const kept: Partial<Record<LayoutClass, SavedLayout>> = {};
    for (const cls of CLASSES) {
      const parsed = parseLayout(byClass[cls]);
      if (parsed) kept[cls] = parsed;
    }
    if (Object.keys(kept).length) layouts[page] = kept;
  }
  return layouts;
}

function parseDock(raw: unknown): NonNullable<PanelSystemData['dock']> | null {
  return isRecord(raw) ? {order: strings(raw.order), hidden: strings(raw.hidden)} : null;
}

/** The entries of `light_types` whose value is one of the four light types; null when it is not a record. */
function parseLightTypes(raw: unknown): Record<string, LightType> | null {
  if (!isRecord(raw)) return null;
  const types: Record<string, LightType> = {};
  for (const [key, value] of Object.entries(raw)) if (isLightType(value)) types[key] = value;
  return types;
}

/** The entries of `pictures` whose value is one of the four heater pictures; null when it is not a record. */
function parsePictures(raw: unknown): Record<string, HeaterPicture> | null {
  if (!isRecord(raw)) return null;
  const pictures: Record<string, HeaterPicture> = {};
  for (const [key, value] of Object.entries(raw)) if (isHeaterPicture(value)) pictures[key] = value;
  return pictures;
}

/** The pages that are whole, once each by id, the name trimmed and cut, the first eight. */
function parsePages(raw: unknown): PageEntry[] | null {
  if (!Array.isArray(raw)) return null;
  const seen = new Set<string>();
  const pages: PageEntry[] = [];
  for (const entry of raw) {
    if (!is(entry, PageStruct) || seen.has(entry.id)) continue;
    const name = Array.from(entry.name.trim()).slice(0, MAX_PAGE_NAME).join('').trimEnd();
    if (!name) continue;
    seen.add(entry.id);
    pages.push({id: entry.id, name, icon: entry.icon});
  }
  return pages.slice(0, MAX_PAGES);
}

/** What Home Assistant answered for the panel's key, as the panel reads it. A value that is not a record is an empty one; it never throws. */
export function parseSystemData(raw: unknown): PanelSystemData {
  if (!isRecord(raw)) return {};
  const {
    layouts,
    dock,
    pages,
    pictures,
    light_types: lightTypes,
    look_only: lookOnlyIds,
    look,
    hide_sensitive: hideSensitive,
    welcomed,
    ...rest
  } = raw;
  const data: PanelSystemData = {...rest};
  const parsedLayouts = parseLayouts(layouts);
  if (parsedLayouts) data.layouts = parsedLayouts;
  const parsedDock = parseDock(dock);
  if (parsedDock) data.dock = parsedDock;
  const parsedPages = parsePages(pages);
  if (parsedPages) data.pages = parsedPages;
  const parsedPictures = parsePictures(pictures);
  if (parsedPictures) data.pictures = parsedPictures;
  const parsedLightTypes = parseLightTypes(lightTypes);
  if (parsedLightTypes) data.light_types = parsedLightTypes;
  if (Array.isArray(lookOnlyIds)) data.look_only = [...new Set(strings(lookOnlyIds).filter(Boolean))];
  const parsedLook = parseLook(look);
  if (Object.keys(parsedLook).length > 0) data.look = parsedLook;
  if (typeof hideSensitive === 'boolean') data.hide_sensitive = hideSensitive;
  if (typeof welcomed === 'string' && welcomed !== '') data.welcomed = welcomed;
  return data;
}

/**
 * Locks, garage doors and gates, the alarm and cameras are hidden from the signed-in person (spec 41, D16, ADR 0052): the house's `hide_sensitive` is on and they are not
 * an admin. No person is hidden nothing until they are known. Read it on the PARSED value. A courtesy of the interface, not access control.
 */
export function hidesSensitive(
  user: {is_admin?: boolean} | null | undefined,
  data: PanelSystemData | null | undefined,
): boolean {
  return !!user && !user.is_admin && data?.hide_sensitive === true;
}

/**
 * The signed-in person's screens only look (spec 41, ADR 0052): their id is in the house's `look_only` and they are not an admin. No person, or a person
 * with no id, is not look-only. Read it on the PARSED value. A courtesy of the interface, not access control.
 */
export function lookOnly(
  user: {id?: string; is_admin?: boolean} | null | undefined,
  data: PanelSystemData | null | undefined,
): boolean {
  if (!user?.id || user.is_admin) return false;
  return (data?.look_only ?? []).includes(user.id);
}

/**
 * The patch that names one person look-only, or no longer, to give to `SystemDataController.set` (the whole `look_only` is here). Give it the RAW value,
 * read just before: the other ids, a newer panel's included, are copied as they are; an id is listed once.
 */
export function withLookOnly(
  data: PanelSystemData | null | undefined,
  userId: string,
  on: boolean,
): Pick<PanelSystemData, 'look_only'> {
  const kept = Array.isArray(data?.look_only) ? data.look_only.filter(id => id !== userId) : [];
  return {look_only: on ? [...kept, userId] : kept};
}

/** The frontend user data's key that holds the panel's value for the signed-in person (ADR 0050): their look, and the pages they arranged for themselves. */
export const USER_DATA_KEY = 'home_panel';

/**
 * The person's value read at the edge, as the house's is: the look by `parseLook` (absent when nothing in it is good), the layouts by the house's own rule, the views by `parseViews`,
 * and a key this panel does not know kept as it is.
 */
export function parseUserData(raw: unknown): PanelUserData {
  if (!isRecord(raw)) return {};
  const {look, layouts, seen_version: seen, tour, views, ...rest} = raw;
  const data: PanelUserData = {...rest};
  const parsedViews = parseViews(views);
  if (parsedViews) data.views = parsedViews;
  if (isVersion(seen)) data.seen_version = seen.trim();
  if (tour === 'done') data.tour = 'done';
  const parsedLook = parseLook(look);
  if (Object.keys(parsedLook).length > 0) data.look = parsedLook;
  const parsedLayouts = parseLayouts(layouts);
  if (parsedLayouts) data.layouts = parsedLayouts;
  return data;
}

/**
 * The saved layout of the Lights page for a class (its own, else for `wide` the tablet one). With none, the old `light_order` is read as one:
 * `light:<key>` items at size `s`, nothing hidden; a `light_order` that is not a list (reset, or never saved) is no layout.
 * Give the page's `defaults` and a wide screen lent the tablet's layout takes the sizes they give (`pickSaved`).
 */
export function lightsLayout(
  data: PanelSystemData | null | undefined,
  cls: LayoutClass,
  defaults?: Item[],
): SavedLayout | null {
  const saved = pickSaved(data?.layouts?.lights, cls, defaults);
  if (saved) return saved;
  const order = data?.light_order;
  if (!Array.isArray(order)) return null;
  const keys = [...new Set(strings(order))];
  return {items: keys.map(key => ({key: `light:${key}`, size: 's' as const})), hidden: []};
}

/**
 * The patch that saves `layout` for a page and class, to give to `SystemDataController.set` (it merges one level deep, so the whole `layouts` is here).
 * Give it the RAW value (`SystemDataController.value`), not the parsed one: the other pages and classes a newer panel wrote are copied as they are.
 * It names nothing else, so `light_order` and the keys of another version stay as they are.
 */
export function withLayout(
  data: PanelSystemData | null | undefined,
  page: PageId,
  cls: LayoutClass,
  layout: SavedLayout,
): Pick<PanelSystemData, 'layouts'> {
  const layouts = {...data?.layouts};
  layouts[page] = {...layouts[page], [cls]: layout};
  return {layouts};
}

/**
 * The patch that takes the saved layout of a page and class away (the key removed, not an empty list), so the page shows what the panel composes. A page left with no class goes too.
 * Give it the RAW value, as `withLayout`: the other pages and classes a newer panel wrote are copied as they are.
 */
export function withoutLayout(
  data: PanelSystemData | null | undefined,
  page: PageId,
  cls: LayoutClass,
): Pick<PanelSystemData, 'layouts'> {
  const layouts = {...data?.layouts};
  const rest = {...layouts[page]};
  delete rest[cls];
  if (Object.keys(rest).length) layouts[page] = rest;
  else delete layouts[page];
  return {layouts};
}

/**
 * The patch that saves the picture of one room's heater, to give to `SystemDataController.set` (it merges one level deep, so the whole `pictures` is here).
 * Give it the RAW value, the fresh one `SystemDataController.set((fresh) => …)` reads before it writes: the entries of the other rooms, a newer panel's
 * and another screen's included, are copied as they are.
 * It names nothing else, so the layouts, the dock and the keys of another version stay as they are.
 */
export function withPicture(
  data: PanelSystemData | null | undefined,
  key: string,
  picture: HeaterPicture,
): Pick<PanelSystemData, 'pictures'> {
  const kept: Record<string, unknown> = isRecord(data?.pictures) ? data.pictures : {};
  // the raw entries are copied whatever they are, so a newer panel's survive; the type is only what this panel reads
  return {pictures: {...(kept as Record<string, HeaterPicture>), [key]: picture}};
}

/**
 * The patch that saves the type of one light, to give to `SystemDataController.set` (it merges one level deep, so the whole `light_types` is here).
 * Give it the RAW value, the fresh one `SystemDataController.set((fresh) => …)` reads before it writes: the entries of the other lights, a newer panel's
 * and another screen's included, are copied as they are. It names nothing else.
 */
export function withLightType(
  data: PanelSystemData | null | undefined,
  key: string,
  type: LightType,
): Pick<PanelSystemData, 'light_types'> {
  const kept: Record<string, unknown> = isRecord(data?.light_types) ? data.light_types : {};
  return {light_types: {...(kept as Record<string, LightType>), [key]: type}};
}

/** The frontend system data's key that holds the Review's summaries written by AI, kept for every screen of the house (spec 45, Review 17). */
export const REVIEW_SUMMARY_KEY = 'home_panel_review';

/** How many periods' summaries are kept: the newest written. */
export const KEPT_SUMMARIES = 36;

const SummaryStruct = type({hash: string(), lang: string(), text: size(string(), 1, Infinity), at: number()});

/** The kept summaries, each whole one by its period's key; a value that is not a record is none, a bad entry is dropped. */
export function parseReviewSummaries(raw: unknown): ReviewSummaryData {
  if (!isRecord(raw)) return {};
  const kept: ReviewSummaryData = {};
  for (const [key, entry] of Object.entries(raw))
    if (is(entry, SummaryStruct)) kept[key] = {hash: entry.hash, lang: entry.lang, text: entry.text, at: entry.at};
  return kept;
}

/**
 * The value that keeps `entry` for the period `key`, beside the others as they were read (give it the RAW value, read just before, so another screen's are kept, and an entry
 * of a shape this panel does not read stays as it is), the oldest it reads dropped past `KEPT_SUMMARIES`.
 */
export function withReviewSummary(raw: unknown, key: string, entry: ReviewSummaryEntry): ReviewSummaryData {
  // the raw entries are copied whatever they are, so a newer panel's survive; the type is only what this panel reads
  const all = {...(isRecord(raw) ? (raw as ReviewSummaryData) : {}), [key]: entry};
  const read = Object.entries(parseReviewSummaries(all)).sort(([, a], [, b]) => b.at - a.at);
  for (const [old] of read.slice(KEPT_SUMMARIES)) delete all[old];
  return all;
}
