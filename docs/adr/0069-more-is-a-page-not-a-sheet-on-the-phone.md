# 0069: On the phone, More is a page of the tab bar, not a sheet

Status: accepted (2026-12-06); amends the phone's More sheet of [0019](0019-elements-in-their-own-shadow-roots.md) and [0021](0021-one-sheet-host.md)

## Context

The phone's bar holds four sections and a fifth button, More. That button opened a sheet over the page: a grabber, a heading, a Close button, the sections the bar does not hold as tiles, and the rooms. The audit of 2026-11-07 (item 3, still open on 2026-12-06) says what Apple's Human Interface Guidelines say of tab bars: a tab shows a page. A sheet over the bar covers the bar, so the one control that should say where the person is hides it, and the person has to close the sheet to see it. iOS's own More tab is a list in the tab's place with the bar still drawn.

## Decision

- **Tapping More shows the More page in place of the view, with the bar visible and More the selected tab** (`aria-selected`, the bar's selected look). The page is one pane, `#pane-more`, a `tabpanel` named by the More tab, with a heading, the sections as tiles (`#morelist`) and the rooms (`#morerooms`). No grabber, no Close button, no scrim, nothing is made inert, and Escape has nothing to close.
- **More stays the selected tab while a section reached from it shows**, as iOS's does. A section the bar does not hold (or a custom page placed under More) shows with a **Back** control above its bar, named More, which returns to the list; so does the More tab again. A tab of the bar leaves More. A room opened from the page is the Rooms view's, with its own Back to Home, and More is not selected there.
- **The page is no remembered tab.** The `tab` setting keeps the last view, so a reload opens on it, and the page shows over that view without changing it (the tile of the view that was open keeps the ring). The shell keeps one boolean for it, `moreList`, which `setTab` and a tablet's shape clear; the shell's view id is `more` while it is up, so a swipe has no neighbour, and edit mode ends as for any other view, except that the dock being arranged goes on while the page shows, because its cells carry the remove badges and the page menus (the dock's edits are made from there).
- **The tablet is unchanged**: its rail holds every section and has no More. (Superseded by [0074](0074-more-is-a-page-on-the-tablet-too.md): the docked tablet's dock ends with More, which shows this page.)
- **The sheet is gone.** `<hp-more-sheet>` is `<hp-more-page>` (`src/shell/more-page.ts`): the same tiles, summaries and cells, no `<hp-sheet>`. `shell.more` leaves the sheet host and the accessibility spec's sheet list; the page is scanned as a tab is.
- The tiles and the rooms keep their ids, so the specs that reach a section through More are unchanged.

## Consequences

- The Close string (`more.close`) is gone from both catalogs; Back says the page's name, the catalog's existing `nav.more`.
- A phone's sheets that were opened from More (a page's rename editor, the menu) open over the page, as they do over any pane.
- The phone's overflow sections gain a 44 px Back row above their bar, so their visual baselines move, and the More baselines are of a page and not a sheet.
- The sheet host has one sheet fewer to know; nothing in it was specific to More.

## Read

Apple Human Interface Guidelines, Tab bars; WAI-ARIA Authoring Practices, Tabs; ADR 0019, 0021, 0043 (the phone's bar), 0039 (the room view's Back).
