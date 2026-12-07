# 0048: The dock can sit on the side, with or without names

Status: accepted (2026-12-01); amends [0043](0043-a-dock-replaces-the-sidebar-under-liquid-glass.md) (where the dock is, and when a name is drawn); ticket C18 of [spec 40](../specs/40-arrange-and-pages.md)

## Context

[ADR 0043](0043-a-dock-replaces-the-sidebar-under-liquid-glass.md) put the navigation in a pill at the bottom of the screen, icons only. On 2026-12-01, with the dock arranged by the household (spec 40), the owner asked: "Can we make the navigation bar configurable to be at the bottom or on the side? And on the side, with or without the names?" A wall tablet and a phone in the same house do not want the same thing, and a tall tablet has room for a column that a wide one does not need.

## Decision

- **Three places, one setting.** `dock` is `bottom` (today's pill, the default), `side` (a vertical pill of round icon buttons) or `side-labels` (a floating column, each row an icon and the section's name). It is stored in the browser as `home-panel-dock`, per screen, like the theme and the glass level, and parsed at the edge: nothing stored, or anything else, is `bottom`. The retired `home-panel-sidebar` key stays unread (0043).
- **The side is the left edge only.** There is no right edge and no top; the owner chose the left.
- **Names are drawn only in the side-with-names layout.** This amends 0043's "a button's label is its accessible name and its tooltip, never drawn": in the bottom dock and in the icon-only column that is still so, and the name is still every button's accessible name and tooltip. In `side-labels` the text the button already holds is unclipped, so there is no second label to keep in step.
- **The markup and the keyboard do not change except by orientation.** The same `<nav>` and tablist, drawn as a column by a class on `.app` (`dks`, `dkn`) beside `dk`. On the side the tablist is `aria-orientation="vertical"` and Up and Down move between tabs as Left and Right still do; there is still one tab stop. The registry is not touched.
- **A phone always keeps its bottom bar, and Material keeps its rail.** The choice is drawn in the settings only on a tablet under Liquid Glass; a phone draws the bottom bar whatever is stored, so the stored choice comes back on a tablet. The swipe between sections is unchanged.
- **The page keeps clear of it on the left, not at the bottom,** and the bottom scroll edge is not drawn. A column too tall for the screen scrolls; Home stays first.
- **Edit mode follows the axis.** The dock's buttons stay arrangeable, by the drag and by the arrow keys; the edit bar stays at the bottom of the screen, centred in the room the column leaves.
- **The wide layout measures the pane.** Entering it takes the column's width (and its edge and air) from the panel's width, and the two lines, 1500 and 1480 px, still hold; the first answer after the panel connects is the entering line's, with the column taken off.
- **The column belongs to the panel, not the window.** Home Assistant's own sidebar may be beside the panel, so the column sits at the panel's left edge, measured by the shell (`--panel-left`), and the edit bar and a toast centre in the room the column leaves of the panel.

## Consequences

- The dock tokens gain the column's widths and gaps (`--dock-side-w`, `--dock-side-w-labels-min` and `-max`, `--dock-side-edge`, `--dock-side-air`, `--dock-label-gap`) and for the page `--dock-clear-l`, `--dock-rise`, `--dock-end-air` and `--panel-left`; `--dock-clear` is the bottom's alone.
- The wide layout's measure needs the column's width, and the named column's is as wide as its longest name: it is measured on the screen for the page's inset and counted at its widest (`--dock-side-w-labels-max`) for the line of 1500 px, so that the line does not move with a language.
- Baselines for both side layouts (tablet, light and dark, English and French) are recorded once, at 3.0.0.
- Not decided here: a dock on the right or at the top, and a choice per person rather than per screen (spec 41).

## Update, 2026-12-06 (#1019)

The owner decided, after the HIG audit (finding 3), that names help people learn the dock, on the phone only. The phone's bottom bar draws each button's name under its icon, with the section's short name where the whole one does not fit (never cut mid-word). On a tablet nothing changes: `bottom` stays the default, the bottom pill stays icon-only, and the side dock with names stays a choice under Navigation. A phone and Material still draw their own bar and rail whatever is stored. This amends "Names are drawn only in the side-with-names layout" above for the phone.

## Read

[0043](0043-a-dock-replaces-the-sidebar-under-liquid-glass.md); [spec 40](../specs/40-arrange-and-pages.md); WAI-ARIA Authoring Practices, Tabs (a vertical tablist); HIG, Sidebars and Tab bars.
