// homeDefaults: today's Home as a list of items (spec 40, "Home's default layout"), for a tablet and for a phone, with only the items this house has, and sizes that leave no hole in the grid.
// Pattern: a pure function over the item registry's `known` (Bernhardt, functional core); it is the `defaults` argument of `resolveLayout` (`src/core/layout.ts`). The grid flows by row and never packs
// (ADR 0045), so a hole is what the default has to avoid: the tiles are small ones, and the last of them wide where a row would end short; the room cards pair up, and an odd count starts with a large one.
// The order is the status view's: on a tablet the weather hero, Who's home, the smart stack, the tiles, the Rooms row (where the rooms are chips), the Security card, the device tiles, the scenes row and the room cards; on a
// phone the scenes row comes first, there is no smart stack, and the cards take the full row.
// Must not: touch the DOM, read an entity but through the registry, or know how the items are drawn.
import type {Item, LayoutClass, Size} from '../core/layout.ts';
import type {FeatureEnv} from '../ui/feature.ts';
import {GLANCE_SOURCES} from './home-tiles.ts';
import {itemKnown} from './items.ts';

/** How many columns a layout class has: the pane's grid (4 on a tablet, 2 on a phone). */
export const homeColumns = (cls: LayoutClass): number => (cls === 'phone' ? 2 : 4);

const WIDTH: Record<Size, number> = {s: 1, w: 2, l: 2, row: 4};

/** The cells a run of items leaves empty in a grid of `columns` that flows by row, with `start` cells of its first row already taken; the final row's rest counts. */
function holes(widths: number[], columns: number, start: number): number {
  let col = start % columns;
  let empty = 0;
  for (const raw of widths) {
    const width = Math.min(raw, columns);
    if (col + width > columns) {
      empty += columns - col;
      col = 0;
    }
    col = (col + width) % columns;
  }
  return empty + (col === 0 ? 0 : columns - col);
}

/** The sizes of `n` tiles (`s` or `w`) that fill their rows: the fewest wide ones, the earliest tiles small. `taken` is how many cells of the first row are already used. */
export function tileSizes(n: number, columns: number, taken = 0): Size[] {
  let best: {sizes: Size[]; empty: number; wide: number} | null = null;
  for (let mask = 0; mask < 1 << n; mask++) {
    const sizes = Array.from({length: n}, (_, i): Size => (mask & (1 << i) ? 'w' : 's'));
    const empty = holes(
      sizes.map(s => WIDTH[s]),
      columns,
      taken,
    );
    const wide = sizes.filter(s => s === 'w').length;
    const better =
      !best ||
      empty < best.empty ||
      (empty === best.empty && (wide < best.wide || (wide === best.wide && sizes.join('') < best.sizes.join('')))); // 's' sorts before 'w', so the later wide tile wins a tie
    if (better) best = {sizes, empty, wide};
  }
  return best?.sizes ?? [];
}

/** The sizes of `n` room cards, which are 2 wide: they pair up, an odd count of three or more starts with a large one beside the next two, and a lone card takes the row. */
export function roomSizes(n: number): Size[] {
  return Array.from({length: n}, (_, i): Size => (n === 1 ? 'row' : n % 2 === 1 && i === 0 ? 'l' : 'w'));
}

/**
 * The items of Home with nothing saved: those the house has, in the order the status view draws them. `absent` names the cards that are in the list but have nothing to show now (the smart stack, hidden
 * until it has a card), so that what flows after them fills the room they leave.
 */
export function homeDefaults(env: FeatureEnv, cls: LayoutClass, absent: ReadonlySet<string> = new Set()): Item[] {
  const phone = cls === 'phone';
  const columns = homeColumns(cls);
  const known = itemKnown(env, cls);
  const has = (key: string) => known(key) !== null;
  const card = (name: string, size: Size): Item => ({key: `card:${name}`, size});
  const glanceKeys = GLANCE_SOURCES.map(s => `card:glance.${s.key}`).filter(has);
  // beside a large weather card there is room for Who's home and, under it, the smart stack; with no stack its cell is the first two tiles'
  const taken = !phone && absent.has('card:stack') ? 2 : 0;
  const tiles = tileSizes(glanceKeys.length, columns, taken);
  const glances = glanceKeys.map((key, i): Item => ({key, size: tiles[i]}));
  const rooms = env.roomCards && !phone ? env.rooms.map(r => `room:${r.areaId}`) : [];
  const sizes = roomSizes(rooms.length);
  const roomItems = rooms.map((key, i): Item => ({key, size: sizes[i]}));
  const list: Item[] = phone
    ? [
        card('scenes', 'row'),
        card('weather', 'row'),
        card('people', 'row'),
        ...glances,
        card('rooms', 'row'),
        card('security', 'row'),
        card('devices', 'row'),
      ]
    : [
        card('weather', 'l'),
        card('people', 'w'),
        card('stack', 'w'),
        ...glances,
        card('rooms', 'row'),
        card('security', 'row'),
        card('devices', 'row'),
        card('scenes', 'row'),
        ...roomItems,
      ];
  return list.filter(item => has(item.key));
}
