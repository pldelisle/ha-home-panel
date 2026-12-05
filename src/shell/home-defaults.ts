// homeDefaults: today's Home as a list of items (spec 40, "Home's default layout"), for a tablet, a phone and a wide screen, with only the items this house has, and sizes that leave no hole in the grid.
// Pattern: a pure function over the item registry's `known` (Bernhardt, functional core); it is the `defaults` argument of `resolveLayout` (`src/core/layout.ts`). The grid flows by row and never packs
// (ADR 0045), so a hole is what the default has to avoid: the tiles are small ones, and the last of them wide where a row would end short; the room cards pair up, and an odd count starts with a large one.
// The order is the status view's: on a tablet the weather hero as a tall column with the tiles three to a row beside it, the smart stack under it with the Security card beside that, the Rooms row (where the rooms are chips),
// the scenes row, the device tiles and the room cards (the 2.x layout, which keeps the cameras on the first screen; no Who's home card, since the header's people say it); on a wide screen the large hero with Who's home and the stack beside it, then the tiles; on a
// phone the scenes row comes first, there is no smart stack, and the cards take the full row.
// Must not: touch the DOM, read an entity but through the registry, or know how the items are drawn.
import {columnsFor, type Item, type LayoutClass, type Size} from '../core/layout.ts';
import type {FeatureEnv} from '../ui/feature.ts';
import {GLANCE_SOURCES} from './home-tiles.ts';
import {itemKnown} from './items.ts';

/** How many columns a layout class has: the pane's grid (4 on a tablet, 2 on a phone, 6 on a wide screen). */
export const homeColumns = (cls: LayoutClass): number => columnsFor(cls);

const WIDTH: Record<'s' | 'w', number> = {s: 1, w: 2};

/**
 * The cells a run of tiles leaves empty in a grid of `columns` that flows by row. `lead` is the room the first rows have, as their free cells at the end of each (a large card
 * beside them leaves the rest taken); every row after is the grid's whole width. The final row's rest counts.
 */
function holes(widths: number[], columns: number, lead: number[]): number {
  const rows = [...lead];
  let row = 0;
  let free = rows[0] ?? columns;
  let empty = 0;
  for (const raw of widths) {
    const width = Math.min(raw, columns);
    while (width > free) {
      empty += free;
      row++;
      free = rows[row] ?? columns;
    }
    free -= width;
    if (free === 0) {
      row++;
      free = rows[row] ?? columns;
    }
  }
  // the rest of the row the tiles end in, when it is not the grid's whole row (or the lead's untouched one)
  return empty + (free === (rows[row] ?? columns) ? 0 : free);
}

/**
 * The sizes of `n` tiles (`s` or `w`) that fill their rows: the fewest wide ones, the earliest tiles small. `lead` is the free cells of the first rows, where something large takes the rest of them.
 * Small tiles fill whole rows, so only the last two rows can need a wide one: every tile before them is small, and the combinations tried are those of the last `2 * columns` tiles (all of them, for a short run).
 */
export function tileSizes(n: number, columns: number, lead: number[] = []): Size[] {
  const tail = Math.min(n, 2 * columns);
  const head = Array.from({length: n - tail}, (): 's' | 'w' => 's');
  let best: {sizes: ('s' | 'w')[]; empty: number; wide: number} | null = null;
  for (let mask = 0; mask < 1 << tail; mask++) {
    const sizes = [...head, ...Array.from({length: tail}, (_, i): 'w' | 's' => (mask & (1 << i) ? 'w' : 's'))];
    const empty = holes(
      sizes.map(s => WIDTH[s]),
      columns,
      lead,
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

/**
 * The sizes of `n` room cards, which are 2 wide. On four columns they pair up, an odd count of three or more starts with a large one beside the next two, and a lone card takes the row. On six they come three to a row:
 * a remainder of one starts with a card across the row, two cards are both across it, and five or more leave a large one beside four.
 */
export function roomSizes(n: number, columns = 4): Size[] {
  if (columns < 6)
    return Array.from({length: n}, (_, i): Size => (n === 1 ? 'row' : n % 2 === 1 && i === 0 ? 'l' : 'w'));
  const lead: Size[] = n % 3 === 0 ? [] : n % 3 === 1 ? ['row'] : n === 2 ? ['row', 'row'] : ['l'];
  return [...lead, ...Array.from({length: n - lead.length}, (): Size => 'w')];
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
  // beside a large weather card there is room for Who's home and, under it (on four columns) or after it (on six), the smart stack; with no stack its cell is the first two tiles':
  // on six columns they go after Who's home in the first row, then the second row's four cells
  const stackAbsent = absent.has('card:stack');
  // on a tablet the weather card is a tall column at the start of the first two rows (the 2.x status view), and the tiles fill the three cells beside it in each; it takes
  // four tiles at least to fill them, so a house with fewer keeps the large card with Who's home and the stack beside it, as a wide screen does
  const tall = cls === 'tablet' && glanceKeys.length >= 4;
  const lead = phone ? [] : tall ? [3, 3] : columns === 6 ? (stackAbsent ? [2, 4] : [4]) : stackAbsent ? [2] : [];
  const tiles = tileSizes(glanceKeys.length, columns, lead);
  const glances = glanceKeys.map((key, i): Item => ({key, size: tiles[i]}));
  const rooms = env.roomCards && !phone ? env.rooms.map(r => `room:${r.areaId}`) : [];
  const sizes = roomSizes(rooms.length, columns);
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
    : tall
      ? [
          card('weather', 't'),
          ...glances,
          // the smart stack under the weather card, a column wide, with the Security card in the three columns beside it; with nothing in the stack (hidden), the Security card takes the row
          card('stack', 's'),
          card('security', stackAbsent ? 'row' : 'x'),
          card('rooms', 'row'),
          card('scenes', 'row'),
          card('devices', 'row'),
          ...roomItems,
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
