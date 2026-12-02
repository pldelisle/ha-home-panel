// The custom pages' rules: the key a page has in the dock and the `tab` setting, the name it may take, the id it is made once with, and the writes that add, change and delete one (spec 40, "The dock and custom pages").
// Pattern: pure functions over plain data (Bernhardt, functional core) and patches in the shape of `withLayout` (`system-data.ts`): each gives the keys to hand to `SystemDataController.set` and names nothing else, so the
// layouts of the other pages, the dock's other keys and the keys of another version stay as they are (each write copies the RAW value and changes only what it names). The id is made once and never derived from the name, so a rename moves nothing that was saved under it.
// Must not: touch the DOM or a global (the random source is given), mutate its arguments, throw, or save anything: the shell does, in one save.
import type {PanelSystemData} from './ha.ts';
import {MAX_PAGES, MAX_PAGE_NAME, parseSystemData} from './system-data.ts';

/** A custom page of the house: what `pages` of the system data holds. */
export type CustomPage = NonNullable<PanelSystemData['pages']>[number];

const PREFIX = 'page:';

/** The key a custom page has in the dock, in the `tab` setting and in the layouts. */
export const pageKey = (id: string): string => `${PREFIX}${id}`;

/** Whether a key (of the dock, the `tab` setting or the layouts) is a custom page's. */
export const isPageKey = (key: string): boolean => key.startsWith(PREFIX);

/** The id of the page a `tab` setting names, when the house has that page; null for anything else (a section, a room, a page that was deleted). */
export function pageIdOf(tab: string, pages: readonly CustomPage[]): string | null {
  return isPageKey(tab) ? (pages.find(page => pageKey(page.id) === tab)?.id ?? null) : null;
}

/** The name without the spaces around it, or null when it is not one: 1 to `MAX_PAGE_NAME` characters, counted as code points (`Array.from`): a letter with its accent, a picture, is one; a letter built of two code points counts as two. */
export function cleanPageName(raw: string): string | null {
  const name = raw.trim();
  const length = Array.from(name).length;
  return length >= 1 && length <= MAX_PAGE_NAME ? name : null;
}

const DRAWS = 16;

/**
 * An id for a new page: the first eight characters of a random id (the shell gives it, see `randomSeed`), asked again for one a page has, `DRAWS` times at most. When every draw was taken
 * (which only a broken source does) the id is the whole random id and the count of pages, so the loop ends.
 */
export function newPageId(pages: readonly CustomPage[], uuid: () => string): string {
  let last = '';
  for (let draw = 0; draw < DRAWS; draw++) {
    last = uuid().replaceAll('-', '');
    const id = last.slice(0, 8);
    if (!pages.some(page => page.id === id)) return id;
  }
  return `${last}${pages.length}`;
}

/** What `crypto` gives where it is there: `randomUUID` only in a secure context (HTTPS or localhost), `getRandomValues` anywhere. */
export type RandomSource = {randomUUID?: () => string; getRandomValues: (bytes: Uint8Array<ArrayBuffer>) => unknown};

/** A random id from `source`: `randomUUID` when the page may use it, else sixteen random bytes as hex (a house served over plain HTTP on its address has no `randomUUID`, or one that throws). */
export function randomSeed(source: RandomSource): string {
  try {
    if (typeof source.randomUUID === 'function') return source.randomUUID();
  } catch {
    // an insecure context: the bytes are the same randomness
  }
  const bytes = new Uint8Array(16);
  source.getRandomValues(bytes);
  return Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** The pages the house has, as this panel reads them. */
const pagesOf = (data: PanelSystemData | null | undefined): CustomPage[] => parseSystemData(data).pages ?? [];

/** The saved `pages` array as it is (an entry of another version keeps its fields), or empty. */
const rawPagesOf = (data: PanelSystemData | null | undefined): unknown[] =>
  Array.isArray(data?.pages) ? data.pages : [];

const isPageOf = (entry: unknown, id: string): boolean => isRecord(entry) && entry.id === id;

/** Whether the house can have one more page: up to `MAX_PAGES`. */
export const canAddPage = (pages: readonly CustomPage[]): boolean => pages.length < MAX_PAGES;

/** The patch that adds `page` at the end; null when the house has eight, the name is not one or the id is taken. Give it the RAW value: the pages already saved are copied as they are. */
export function withPageAdded(
  data: PanelSystemData | null | undefined,
  page: CustomPage,
): Pick<PanelSystemData, 'pages'> | null {
  const pages = pagesOf(data);
  const name = cleanPageName(page.name);
  if (!canAddPage(pages) || name === null || pages.some(p => p.id === page.id)) return null;
  return {pages: [...rawPagesOf(data), {id: page.id, name, icon: page.icon}] as CustomPage[]};
}

/** The patch that gives a page its new name and icon, where it stands; null for a page the house does not have or a name that is not one. Give it the RAW value: the page keeps the fields it has beside these. */
export function withPageChanged(
  data: PanelSystemData | null | undefined,
  id: string,
  change: {name: string; icon: string},
): Pick<PanelSystemData, 'pages'> | null {
  const name = cleanPageName(change.name);
  if (name === null || !pagesOf(data).some(page => page.id === id)) return null;
  return {
    pages: rawPagesOf(data).map(entry =>
      isPageOf(entry, id) ? {...(entry as Record<string, unknown>), name, icon: change.icon} : entry,
    ) as CustomPage[],
  };
}

/**
 * The patch that deletes a page in one save: the page, its layouts and its place in the dock's order and hidden list. A key the house has not saved (no layouts, no dock) is not named.
 * Null for a page the house does not have. Give it the RAW value, as `withLayout`: the layouts of the other pages and classes, the dock's other keys and the other pages' fields are copied as they are.
 */
export function withoutPage(
  data: PanelSystemData | null | undefined,
  id: string,
): Pick<PanelSystemData, 'pages' | 'layouts' | 'dock'> | null {
  if (!pagesOf(data).some(page => page.id === id)) return null;
  const key = pageKey(id);
  const patch: Pick<PanelSystemData, 'pages' | 'layouts' | 'dock'> = {
    pages: rawPagesOf(data).filter(entry => !isPageOf(entry, id)) as CustomPage[],
  };
  const layouts: unknown = data?.layouts;
  if (isRecord(layouts) && key in layouts) {
    const rest = {...layouts};
    delete rest[key];
    patch.layouts = rest as PanelSystemData['layouts'];
  }
  const dock: unknown = data?.dock;
  if (isRecord(dock)) {
    const without = (list: unknown): string[] =>
      Array.isArray(list) ? (list as unknown[]).filter((k): k is string => k !== key && typeof k === 'string') : [];
    patch.dock = {...dock, order: without(dock.order), hidden: without(dock.hidden)};
  }
  return patch;
}
