# 0046: Layouts and pages are the house's, in Home Assistant's system data

Status: accepted (2026-12-01); takes effect with the saved shape ticket of [spec 40](../specs/40-arrange-and-pages.md)

## Context

An arranged page has to be the same on every screen of the house, written by an admin and read by everyone, and it has to survive a reload and a new browser. The panel already keeps the Lights tab's order that way: the key `home_panel` of Home Assistant's system data holds `light_order` and `light_links`, written through the API client's `setSystemData` and read by `SystemDataController`. The other places a layout could live were the browser's storage, which is one screen's and not the house's, the config, which nobody should type a layout into, and an integration, which a zip install does not have. A person's own layout, a start page per device and a per-user dock are [spec 41](../specs/41-yours-and-wall-tablet.md)'s.

## Decision

- **One value for the house, under the key `home_panel`**, beside `light_order` and `light_links`: `layouts` (per page id and layout class, `{items: [{key, size}], hidden: [key]}`), `dock` (`{order, hidden}`) and `pages` (the custom pages, `{id, name, icon}`).
- **Written only by an admin, read by everyone.** A non-admin sees the pages as arranged and cannot enter edit mode. Home Assistant's system data is the store, so no integration and no YAML is needed, and a zip install has it.
- **It is parsed at the edge** with a superstruct schema beside the config's (ADR 0015). A bad layout is dropped and the default applies. It is never a config problem on the admin's card, because nobody typed it.
- **`light_order` migrates on read.** When `layouts.lights` is absent and `light_order` is present, the Lights page's layout for every class is that order with each tile's default size. The first save writes `layouts.lights` and leaves `light_order` in place, untouched, for a panel of an older version on another screen. A later major release removes it. `light_links` stays where it is.
- **Two screens editing at once: the last save wins**, per key of the patch. A refused save puts the old value back and shows the toast Lights shows today.
- **A person's own layout is not here.** Spec 41 adds it beside this value and does not change it.

## Consequences

- Every screen shows the same arrangement, with no sync of its own, and a household with the Lights tab already arranged keeps its order and its linked rooms.
- Only admins can write, so a wall tablet that is not an admin's cannot change a page by a stray hold.
- A panel of an older version on another screen keeps working from `light_order`, but does not see a layout saved after the migration until it is updated.
- Two admins editing the same page at once can overwrite each other's change. This is accepted for a household.
- The key's value grows with the house's pages, so it stays one small value. Layouts hold keys and sizes, never names, entities' states or pictures.
- A later per-person layout has a place to be read from and fall back to.

## Read

[Spec 40](../specs/40-arrange-and-pages.md), "What is saved, and the migration"; [spec 23](../specs/23-lights.md) (the order today); [ADR 0015](0015-parse-dont-validate-config.md) (parse, don't validate); [ADR 0045](0045-a-page-is-an-ordered-list-of-sized-items-flowed-by-the-panel.md).
