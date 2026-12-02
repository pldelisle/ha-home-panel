// The custom pages' rules: the key a page has in the dock and the `tab` setting, the name it may take, the id it is made once with, and the writes that add, change and delete one (spec 40, "The dock and custom pages").
// Pattern: pure functions over plain data (Bernhardt, functional core) and patches in the shape of `withLayout` (`system-data.ts`): each gives the keys to hand to `SystemDataController.set` and names nothing else, so the
// layouts of the other pages, the dock's other keys and the keys of another version stay as they are. The id is made once and never derived from the name, so a rename moves nothing that was saved under it.
// Must not: touch the DOM or a global (the random id is given, as a function), mutate its arguments, throw, or save anything: the shell does, in one save.
import type {PanelSystemData} from './ha.ts';
import {MAX_PAGES, MAX_PAGE_NAME, parseSystemData} from './system-data.ts';

/** A custom page of the house: what `pages` of the system data holds. */
export type CustomPage = NonNullable<PanelSystemData['pages']>[number];

const PREFIX = 'page:';

/** The key a custom page has in the dock, in the `tab` setting and in the layouts. */
export const pageKey = (id: string): string => `${PREFIX}${id}`;

/** The id of the page a `tab` setting names, when the house has that page; null for anything else (a section, a room, a page that was deleted). */
export function pageIdOf(tab: string, pages: readonly CustomPage[]): string | null {
  return tab.startsWith(PREFIX) ? (pages.find(page => pageKey(page.id) === tab)?.id ?? null) : null;
}

/** The name without the spaces around it, or null when it is not one: 1 to `MAX_PAGE_NAME` characters, as a person counts them (a letter with its accent, a picture, is one). */
export function cleanPageName(raw: string): string | null {
  const name = raw.trim();
  const length = Array.from(name).length;
  return length >= 1 && length <= MAX_PAGE_NAME ? name : null;
}

/** An id for a new page: the first eight characters of a random id (`crypto.randomUUID()`, which the shell gives), asked again for one a page has. */
export function newPageId(pages: readonly CustomPage[], uuid: () => string): string {
  for (;;) {
    const id = uuid().replaceAll('-', '').slice(0, 8);
    if (!pages.some(page => page.id === id)) return id;
  }
}

/** The pages the house has, as this panel reads them. */
const pagesOf = (data: PanelSystemData | null | undefined): CustomPage[] => parseSystemData(data).pages ?? [];

/** Whether the house can have one more page: up to `MAX_PAGES`. */
export const canAddPage = (pages: readonly CustomPage[]): boolean => pages.length < MAX_PAGES;

/** The patch that adds `page` at the end; null when the house has eight, the name is not one or the id is taken. Give it the RAW value. */
export function withPageAdded(
  data: PanelSystemData | null | undefined,
  page: CustomPage,
): Pick<PanelSystemData, 'pages'> | null {
  const pages = pagesOf(data);
  const name = cleanPageName(page.name);
  if (!canAddPage(pages) || name === null || pages.some(p => p.id === page.id)) return null;
  return {pages: [...pages, {id: page.id, name, icon: page.icon}]};
}

/** The patch that gives a page its new name and icon, where it stands; null for a page the house does not have or a name that is not one. Give it the RAW value. */
export function withPageChanged(
  data: PanelSystemData | null | undefined,
  id: string,
  change: {name: string; icon: string},
): Pick<PanelSystemData, 'pages'> | null {
  const pages = pagesOf(data);
  const name = cleanPageName(change.name);
  if (name === null || !pages.some(page => page.id === id)) return null;
  return {pages: pages.map(page => (page.id === id ? {id, name, icon: change.icon} : page))};
}

/**
 * The patch that deletes a page in one save: the page, its layouts and its place in the dock's order and hidden list. A key the house has not saved (no layouts, no dock) is not named.
 * Null for a page the house does not have. Give it the RAW value: the other pages' layouts are copied as the panel reads them (a leaf of a bad shape is dropped, as `parseSystemData` drops it) and the keys of another version stay as they are.
 */
export function withoutPage(
  data: PanelSystemData | null | undefined,
  id: string,
): Pick<PanelSystemData, 'pages' | 'layouts' | 'dock'> | null {
  const pages = pagesOf(data);
  if (!pages.some(page => page.id === id)) return null;
  const key = pageKey(id);
  const patch: Pick<PanelSystemData, 'pages' | 'layouts' | 'dock'> = {pages: pages.filter(page => page.id !== id)};
  const parsed = parseSystemData(data);
  if (parsed.layouts && key in parsed.layouts) {
    patch.layouts = Object.fromEntries(Object.entries(parsed.layouts).filter(([k]) => k !== key));
  }
  if (parsed.dock)
    patch.dock = {order: parsed.dock.order.filter(k => k !== key), hidden: parsed.dock.hidden.filter(k => k !== key)};
  return patch;
}
