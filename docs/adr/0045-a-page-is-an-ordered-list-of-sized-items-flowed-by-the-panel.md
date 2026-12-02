# 0045: A page is an ordered list of sized items, flowed by the panel

Status: accepted (2026-12-01); takes effect with the layout model ticket of [spec 40](../specs/40-arrange-and-pages.md)

## Context

The panel decides where everything goes: Home's blocks are placed by its pane's stylesheet, a room view lists its tiles by subject, and only the Lights tab can be reordered, by an admin, through a button. [Spec 40](../specs/40-arrange-and-pages.md) lets a household arrange its pages. Two shapes were possible. A free grid, as the reference dashboard has, puts each tile at a cell the household picks. An ordered list gives each tile a place in a sequence and a size, and leaves the placing to the panel. The owner chose the second on 2026-11-30, and asked that the panel stay composed by default and become arrangeable on top of that, not instead of it. v3 is for other houses too, so nothing here may assume the author's rooms or devices.

## Decision

- **A page is an ordered list of items; each item has a size.** The sizes are `s` (1 × 1), `w` (2 × 1), `l` (2 × 2) and `row` (every column), and a kind of item allows only some of them. The household chooses the order and the sizes; the panel chooses the cells.
- **The items flow into a grid of two columns on a phone, four on a tablet and six on a wide screen.** The grid never packs densely: `grid-auto-flow: row`, never `dense`. The visual order is the list's order, so the reading order, the keyboard order and the screen reader's order agree (WCAG 2.2, success criterion 1.3.2, Meaningful Sequence).
- **Every page has a default layout that is exactly what the panel shows today.** A saved layout is a list of changes of mind against it, read tolerantly: an item that no longer exists is dropped, a new one goes at the end, and a removed default item stays removed. One pure function, `resolveLayout`, is the whole rule, and it never throws.
- **A layout is kept per layout class** (phone, tablet, wide), so a wide tile on the wall is not forced on the phone. Wide falls back to the tablet's layout until it has its own.
- **The grid knows nothing of subjects.** `<hp-page-grid>` in the UI kit draws a list of keyed, sized templates; an item registry in the shell maps each key's prefix to a kind, its sizes and its template.
- **The household never places a tile by coordinates**, and nothing in this decision is a YAML option.

## Consequences

- A device added to the house later appears at the end of its page without leaving a hole, and nobody keeps per-breakpoint coordinates.
- One drag controller serves every page, since moving is changing a position in a list, and every move has a control without a drag (earlier, later, a size).
- A tile cannot be put "in that corner", and a large tile can leave a gap at the end of a row, because the next item does not jump back to fill it. The editor shows the gap rather than hiding it.
- A new page is a default list and nothing else, and a new kind of item is a registry entry that declares its sizes.
- The saved shape is small (keys and sizes), so it can be validated at the edge and a bad value dropped without harm.
- A room view with a saved layout loses its subject headings, which narrows ADR 0039's grouping by subject to the room's default.
- Going to a free grid later would be a new decision and a migration, since a list carries no coordinates.

## Read

[Spec 40](../specs/40-arrange-and-pages.md); [ADR 0044](0044-one-device-tile.md) (the tile that is arranged, sized by its container); [ADR 0039](0039-room-views.md) (room views); W3C, _Understanding Success Criterion 1.3.2: Meaningful Sequence_.
