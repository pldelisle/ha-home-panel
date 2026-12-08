// The page view: how a person chose to see a dashboard's things, as tiles (the default) or as one list (Climate's rooms), and the layout the list makes of the page's items.
// Pattern: pure functions over plain data (Bernhardt, functional core); parse at the edge, so a bad value is the default (King, Parse, don't validate). The choice is the person's own, in their user data
// (`views`, ADR 0050's place for what follows a person), and never the house's: the house's layout stays as the admin arranged it, and the list only draws its tiles together.
// Must not: read storage, `hass` or the DOM, save anything (the pane does), mutate its arguments, or know a page's items beyond the prefix and the key it is given.
import type {PanelUserData} from './ha.ts';
import type {Item, PageId} from './layout.ts';

/** How a page shows its things: `tiles`, each its own item of the grid, or `list`, one card of rows. */
export type PageView = 'tiles' | 'list';

/** The views the person chose, by page: only `list` is kept, since `tiles` is what a page shows with nothing chosen. */
export type PageViews = Partial<Record<string, 'list'>>;

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** The views as stored, read at the edge: a page whose value is not `list` is left out, and none at all is undefined. */
export function parseViews(raw: unknown): PageViews | undefined {
  if (!isRecord(raw)) return undefined;
  const views = Object.fromEntries(Object.entries(raw).filter(([, value]) => value === 'list')) as PageViews;
  return Object.keys(views).length > 0 ? views : undefined;
}

/** The view of a page: `list` when the person chose it, else `tiles`. */
export const viewOf = (views: PageViews | undefined, page: PageId): PageView =>
  views?.[page] === 'list' ? 'list' : 'tiles';

/**
 * The patch that saves a page's view for `RemoteDataController.set` (it merges one level deep, so the whole `views` is here). Give it the RAW value: another page's view, or a newer panel's, is copied as it is.
 * `tiles` takes the page out, so a person who goes back stores nothing for it.
 */
export function withView(
  data: PanelUserData | null | undefined,
  page: PageId,
  view: PageView,
): Pick<PanelUserData, 'views'> {
  const views: Record<string, unknown> = isRecord(data?.views) ? {...data.views} : {};
  if (view === 'list') views[page] = 'list';
  else delete views[page];
  return {views: views as PageViews};
}

/**
 * The page's items as the list shows them: every item whose key starts with `prefix` taken out, and one item `key`, a full row, where the first of them was. A page with none of them is unchanged, so a house with
 * no thermostat has no empty list.
 */
export function listed(items: readonly Item[], prefix: string, key: string): Item[] {
  const first = items.findIndex(item => item.key.startsWith(prefix));
  if (first < 0) return [...items];
  return items.flatMap((item, index) =>
    index === first ? [{key, size: 'row' as const}] : item.key.startsWith(prefix) ? [] : [item],
  );
}
