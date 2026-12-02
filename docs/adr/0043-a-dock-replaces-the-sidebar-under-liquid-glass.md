# 0043: Under Liquid Glass a floating dock replaces the sidebar and the phone's bar

Status: accepted (2026-11-30); supersedes [0038](0038-liquid-glass-sidebar-replaces-the-rail-on-the-tablet.md), as the dock ticket of [spec 30](../specs/30-design-refresh.md) (A8) landed; amended by [0048](0048-the-dock-can-sit-on-the-side.md)

## Context

ADR 0038 made the tablet's navigation a sidebar: a strip of icons that opens to rows, with the rooms of ADR 0039 listed under the sections. It takes a column of the screen at every moment. The sketches the owner approved on 2026-11-30 give that column back to the content and put navigation in a pill that floats at the bottom of the screen, on the tablet and the phone alike. Asked whether he was sure, given that the sidebar had shipped two weeks before, the owner answered that the dock is better and that it shows icons only.

## Decision

- **Under Liquid Glass, navigation is a dock**: a glass pill centred at the bottom, one round button per section. Material keeps its navigation rail and bar.
- **Icons only.** A button's label is its accessible name and its tooltip, never drawn. The current section is shown by the selection fill, the one blue on its icon and a soft glow.
- **The markup and the keyboard do not change.** The dock is the same `<nav>` and tablist, drawn differently: `role="tab"`, one tab stop, arrow keys, `aria-controls`. The feature registry is not touched.
- **Tablet and phone.** The tablet's dock shows every section the house has, as wide as the screen allows, and scrolls sideways only on a screen too narrow for all of them (amended 2026-12-01: it scrolled past eight, which cut a button in half on an iPad with room to spare). The phone's shows the four `phoneBar` sections and More, as its bar did.
- **Rooms leave the navigation.** The room list of ADR 0039 moves to room cards on Home and a Rooms entry; the `room:<area_id>` route and the room pane stay as ADR 0039 decided.
- **The `home-panel-sidebar` setting is retired.** Both of its values mean the dock; the panel neither reads nor writes it, and a value left in the browser's storage is left as it was.
- **The page keeps clear of the dock**: panes end with the dock's height plus the safe area, and a sheet covers it.

## Consequences

- Every baseline that shows navigation is re-recorded once.
- Reaching a room from another section is two taps (Home, then the room) where the open sidebar took one. Accepted by the owner.
- A section's name is no longer on screen. The tooltip, the pane's own title and the accessible name carry it.
- On a screen too narrow for every section the dock scrolls, which hides entries. Home stays first.
- ADR 0038's section-coloured icon goes with the sidebar: the dock's current icon is the one blue.

## Read

[Spec 30](../specs/30-design-refresh.md); ADR 0038 (superseded); ADR 0039 (room views); ADR 0037 (the two designs); WAI-ARIA Authoring Practices, Tabs.
