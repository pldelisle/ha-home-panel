// The dock's rows and its edits: which sections the dock, the phone's bar and the More sheet show, with what name (the whole one, or the short one under a phone's icon), and in what order, from the registry, the house's custom pages and the saved `dock` (`order` and `hidden`).
// Pattern: pure functions over plain data (Bernhardt, functional core); the saved value is a list of changes of mind against the registry, read tolerantly as a layout is (spec 40, "The dock and custom pages"):
// the saved order first, then every other section in the registry's order, a key nothing registers dropped. Each edit returns the whole `dock` to save, so the shell only writes it.
// Home is always first and cannot be hidden. On a phone the first `BAR_SIZE` rows are the bar and the rest go under More, so the order also chooses the bar.
// Must not: touch the DOM or a global, mutate its arguments, save anything, or know what a section draws (it walks keys and the descriptor it was given).
import type {PanelSystemData} from '../core/ha.ts';
import type {Translate} from '../core/i18n/messages.ts';
import {pageKey} from '../core/pages.ts';
import type {FeatureDescriptor, FeatureKey} from '../ui/feature.ts';
import {pageIcon, type IconName} from '../ui/icons.ts';

/** How many rows the phone's bar holds before More, once the dock is arranged. */
export const BAR_SIZE = 4;

/** A custom page of the house (`pages` of the system data): its dock key is `page:<id>`. */
export type DockPage = NonNullable<PanelSystemData['pages']>[number];

/** The saved dock, as the system data holds it. */
export type SavedDock = NonNullable<PanelSystemData['dock']>;

/** What Undo gives back after a change of the dock: the dock as it was saved before it (an empty one when none was), which saves again whole. It joins the layouts' snapshots on the edit controller's one stack. */
export interface DockSnapshot {
  dock: SavedDock;
}

/** One row of the dock: a section of the registry or a page of the house. */
export type DockRow =
  {kind: 'feature'; key: FeatureKey; feature: FeatureDescriptor} | {kind: 'page'; key: string; page: DockPage};

/** Which sections the house shows (the descriptors' `available`); a section it has no answer for counts as shown. */
export type DockShown = Readonly<Partial<Record<FeatureKey, boolean>>>;

const HOME = 'home';

/** What a row is called: a section by its title in the house's language, a page by the name it was given (not translated). */
export const rowName = (row: DockRow, t: Translate): string =>
  row.kind === 'feature' ? t(row.feature.title) : row.page.name;

/** What a row is called under its icon on the phone's bar, where a long name does not fit: the section's short name when it has one, else its name. */
export const rowShortName = (row: DockRow, t: Translate): string =>
  row.kind === 'feature' && row.feature.shortTitle ? t(row.feature.shortTitle) : rowName(row, t);

/** The icon of a row: a section's own, a page's from the grid (an icon the grid does not offer shows the default). */
export const rowIcon = (row: DockRow): IconName =>
  row.kind === 'feature' ? row.feature.icon : pageIcon(row.page.icon);

/** Every row that could be in the dock, in registry order and then the pages' (the order an unsaved dock has), and whether the house shows it. */
function candidates(
  features: readonly FeatureDescriptor[],
  pages: readonly DockPage[],
  shown: DockShown,
): {row: DockRow; shown: boolean}[] {
  return [
    ...features.map(feature => ({
      row: {kind: 'feature' as const, key: feature.key, feature},
      shown: shown[feature.key] !== false,
    })),
    ...pages.map(page => ({row: {kind: 'page' as const, key: pageKey(page.id), page}, shown: true})),
  ];
}

const unique = (keys: readonly string[]): string[] => [...new Set(keys)];

/**
 * The rows of the dock, which the dock, the phone's bar and the More sheet are drawn from: Home, then the saved order's rows, then every other shown row in registry order (the sections, then the pages).
 * A saved key nothing registers, a row the house does not show and a hidden one are left out; Home is never hidden and never moves.
 */
export function dockRows(
  features: readonly FeatureDescriptor[],
  pages: readonly DockPage[],
  dock: SavedDock | null | undefined,
  shown: DockShown,
): DockRow[] {
  const all = candidates(features, pages, shown).filter(c => c.shown);
  const hidden = new Set((dock?.hidden ?? []).filter(key => key !== HOME));
  const byKey = new Map(all.map(c => [c.row.key, c.row]));
  const wanted = unique([HOME, ...(dock?.order ?? []), ...all.map(c => c.row.key)]);
  return wanted.flatMap(key => {
    const row = byKey.get(key);
    return row && !hidden.has(key) ? [row] : [];
  });
}

/** The rows the admin hid, in the order they were hidden: those that exist and that the house shows. Home is never one. */
export function hiddenRows(
  features: readonly FeatureDescriptor[],
  pages: readonly DockPage[],
  dock: SavedDock | null | undefined,
  shown: DockShown,
): DockRow[] {
  const byKey = new Map(
    candidates(features, pages, shown)
      .filter(c => c.shown)
      .map(c => [c.row.key, c.row]),
  );
  return unique(dock?.hidden ?? []).flatMap(key => {
    const row = key === HOME ? undefined : byKey.get(key);
    return row ? [row] : [];
  });
}

/**
 * The dock to save for `order` and `hidden`: the saved order's keys that are still in the registry but that the house does not show now stay at the end, so a section that comes back (a house that gets
 * a car) finds its place; a key nothing registers goes.
 */
function saved(
  dock: SavedDock | null | undefined,
  features: readonly FeatureDescriptor[],
  pages: readonly DockPage[],
  order: readonly string[],
  hidden: readonly string[],
): SavedDock {
  const known = new Set(candidates(features, pages, {}).map(c => c.row.key));
  const hiddenKeys = unique(hidden).filter(key => key !== HOME);
  const kept = unique(order);
  const away = (dock?.order ?? []).filter(key => known.has(key) && !kept.includes(key) && !hiddenKeys.includes(key));
  return {order: [...kept, ...unique(away)], hidden: hiddenKeys};
}

const keysOf = (rows: readonly DockRow[]): string[] => rows.map(row => row.key);

/**
 * The dock after a drag or an arrow key: `moved` is the new order of the rows after Home that were dragged (all of them on a tablet, the bar's on a phone); the rows it does not hold follow, in the
 * order they had. What is hidden stays hidden.
 */
export function reorderedDock(
  dock: SavedDock | null | undefined,
  features: readonly FeatureDescriptor[],
  pages: readonly DockPage[],
  shown: DockShown,
  moved: readonly string[],
): SavedDock {
  const rows = keysOf(dockRows(features, pages, dock, shown));
  const order = unique([HOME, ...moved.filter(key => rows.includes(key)), ...rows]);
  return saved(dock, features, pages, order, dock?.hidden ?? []);
}

/**
 * The dock with `key` on the hidden list; null for Home and for what is not a row of the dock. Only `hidden` changes: the saved order is left alone, so hiding on one screen does not reorder another (a
 * phone and a tablet start from different registry orders until a drag writes the whole order).
 */
export function hideFromDock(
  dock: SavedDock | null | undefined,
  features: readonly FeatureDescriptor[],
  pages: readonly DockPage[],
  shown: DockShown,
  key: string,
): SavedDock | null {
  if (key === HOME || !keysOf(dockRows(features, pages, dock, shown)).includes(key)) return null;
  return {order: [...(dock?.order ?? [])], hidden: unique([...(dock?.hidden ?? []), key])};
}

/** The dock with the hidden `key` off the hidden list, back where the order (or, with none saved, the registry) puts it; null when `key` is not hidden. Only `hidden` changes. */
export function showInDock(
  dock: SavedDock | null | undefined,
  features: readonly FeatureDescriptor[],
  pages: readonly DockPage[],
  shown: DockShown,
  key: string,
): SavedDock | null {
  if (!keysOf(hiddenRows(features, pages, dock, shown)).includes(key)) return null;
  return {order: [...(dock?.order ?? [])], hidden: (dock?.hidden ?? []).filter(k => k !== key)};
}

/** `shown` with the sections the dock hides as not shown, which is what `visibleTab` asks: a `tab` setting that names a hidden section shows Home. Home cannot be hidden. */
export function reachable(shown: DockShown, dock: SavedDock | null | undefined): DockShown {
  return {...shown, ...Object.fromEntries((dock?.hidden ?? []).filter(key => key !== HOME).map(key => [key, false]))};
}

/** Whether the house has arranged its dock: an order or a hidden section is saved. */
export const dockArranged = (dock: SavedDock | null | undefined): boolean =>
  !!dock && (dock.order.length > 0 || dock.hidden.length > 0);

/**
 * How many of `rows` the phone's bar holds, the rest being under More. Once the dock is arranged it is the first `BAR_SIZE` rows, so the order chooses the bar. Until then it is what it always was: the sections the
 * descriptors put on the bar that the house shows (a house with no car has three of them), which a phone's registry order (`PHONE_ORDER`) lists first; so a house that never arranges sees no change.
 */
export function barSize(rows: readonly DockRow[], dock: SavedDock | null | undefined): number {
  if (dockArranged(dock)) return Math.min(BAR_SIZE, rows.length);
  const end = rows.findIndex(row => !(row.kind === 'feature' && row.feature.phoneBar));
  return end < 0 ? rows.length : Math.min(end, BAR_SIZE);
}
