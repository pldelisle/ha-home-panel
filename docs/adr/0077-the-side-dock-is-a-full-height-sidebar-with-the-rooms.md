# 0077: On the side, the dock is a full-height sidebar that lists the sections and the rooms

Status: accepted (2026-12-09); amends [0048](0048-the-dock-can-sit-on-the-side.md) (the shape of the side layouts) and [0074](0074-more-is-a-page-on-the-tablet-too.md) (More on a tablet with the dock on the side)

## Context

ADR 0048 drew the side dock as a pill centred on the screen's height: with names it looked like a box floating in the middle of the left edge, not part of the window. The owner asked for it to be "dynamic and much better integrated", like the sidebar of Apple's Home app on a Mac: a full bar, the same glass but darker, with every room, small headings over the groups (Apple's Categories and Rooms), and a button to show or hide the names, keeping the icons alone. He asked that the headings do not fold the lists away: the one thing that changes is whether the names show. Until now the rooms were reached on a tablet through More (ADR 0074), a page with no button in the dock for a room.

## Decision

- **Both side layouts are one sidebar, with or without names.** The bar runs the screen's height, 12 px (`--dock-side-edge`) from the left, top and bottom edges and clear of the safe area, rounded, of the dock's glass under a darker tint (`--sb-tint`, deeper in the dark theme). It scrolls as a whole when the screen is too short, Home first.
- **The button at its top shows or hides the names.** It flips the Navigation setting between `side-labels` and `side`, the same per-screen setting the popup writes (ADR 0048), so the choice survives a reload and the popup shows it. It is a toggle button (`aria-pressed`), named "Names in the sidebar", its tooltip saying what a tap does.
- **Two small headings: Sections, then Rooms.** Sections heads the dock's buttons (the tablist, Home first, unchanged); Rooms heads a row for each room, in the room cards' order. Without the names a heading is a hairline between the groups. A heading does not fold its list.
- **A room's row opens its view** and is marked the current page (`aria-current="page"`) with the dock's selection fill. The rows are ordinary buttons in a group named Rooms, outside the tablist: a room is not a section, and the tablist's single tab stop and arrow keys stay the sections' alone. Without the names a room is its icon (`roomIcon`), named by its text and tooltip.
- **The sidebar has no More.** Every section and every room is in it, so the More button is not drawn on a tablet with the dock on the side; the bottom dock and the phone keep More as ADR 0069 and 0074 have it.
- **Rows are 44 px** (`--sb-row`), the touch target, instead of the dock's 50 px buttons, so the sections and the rooms fit a tablet's height; in edit mode the icons-only buttons take the dock's 50 px again, so the remove badge stays off the icon's drawing.

## Consequences

- The side layouts' tests and the wide layout's measure follow the new edge (12 px; the column, the edge and the air are 100 px with icons alone).
- The side baselines move: the pill becomes the sidebar.
- The Rooms heading's string is the More page's (`nav.rooms`); three strings are new (`nav.names`, `nav.showNames`, `nav.hideNames`), in English and French.

## Read

ADR 0043, 0048, 0069, 0074; Apple Human Interface Guidelines, Sidebars; Apple's Home app on macOS 26.
