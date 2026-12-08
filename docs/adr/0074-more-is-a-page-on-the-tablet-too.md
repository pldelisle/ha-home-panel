# 0074: On the tablet too, More is a page of the dock, in place of the Rooms sheet

Status: accepted (2026-12-08); amends [0069](0069-more-is-a-page-not-a-sheet-on-the-phone.md) ("the tablet is unchanged") and the Rooms entry of [0043](0043-a-dock-replaces-the-sidebar-under-liquid-glass.md)

## Context

Since ADR 0069 the phone's More shows a page: the sections its bar does not hold, each a tile with the word under it, then the rooms. The tablet's dock holds every section and ended with a Rooms entry that opened a sheet over the page, a list of the rooms and a Close button. The owner reads the phone's page as the better of the two and asked for it on the tablet: the dock's last button covered the screen with a sheet where the phone shows a page, and the sheet listed only the rooms, with no word about the house.

## Decision

- **The docked tablet's last button is More, the phone's More.** It shows the same `<hp-more-page>` in `#pane-more`, in place of the view, the dock still drawn and More the selected tab. It is there once the house has a room, where the Rooms entry was; Material's rail has none, as it had no Rooms entry.
- **On a tablet the page lists every section after Home**, in the dock's order, and the house's pages, each with the word under it, then the rooms. The tiles and the rooms fill the screen's width in columns of at least 240 px.
- **A section opened from the page is the dock's**: its own button is selected and it has no Back above it (the dock holds it). A room opened from the page, or from a room card, keeps More selected, as the Rooms entry was: the dock has no button for a room, and More is the way to them; More then names `pane-room`.
- **The Rooms sheet is gone**: `<hp-rooms-sheet>`, its id `shell.rooms` and its two strings.

## Consequences

- The dock's last icon is More's and not the door: the tablet baselines with the dock move.
- Every test that reached a room through the sheet reaches it through the page; the specs that opened the Rooms sheet to have a sheet over the dock open the library.

## Read

ADR 0043, 0069; Apple Human Interface Guidelines, Tab bars.
