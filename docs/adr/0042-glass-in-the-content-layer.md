# 0042: Under Liquid Glass, cards and tiles are glass over a wallpaper

Status: accepted (2026-11-30); takes effect with the glass recipe and wallpaper tickets of [spec 30](../specs/30-design-refresh.md)

## Context

`design.md` holds Apple's rule as "Two layers": Liquid Glass is the navigation layer only, and everything a pane shows stays opaque. The audit of 2026-11-07 put that rule first, and the panel has followed it since: a card's fill is near-opaque and the wallpaper barely shows.

On 2026-11-30 the owner compared the panel with the reference dashboard and approved sketches in which every card and tile is translucent, tinted by its state, over a blurred picture of the house. The look is the point of the v3 release. It cannot be drawn while the rule stands, and a rule the code breaks is worse than no rule.

## Decision

- **Under Liquid Glass the content layer is glass.** A card and a device tile draw a translucent fill, a rim and a soft shadow over the wallpaper, and may take a tone wash that shows their state. Material is not affected: its surfaces stay tonal and opaque (ADR 0037).
- **One recipe.** The fill, rim, wash and lift come from one stylesheet in the UI kit, driven by custom properties registered with `inherits: false`, so a surface inside another never takes its parent's tint. No feature writes its own glass.
- **One blur per stack.** A surface inside a glass surface tints and does not blur again.
- **What the old rule protected stays protected.** Text never sits on a picture without a veil. A control still reads as raised above a well. Colour never carries a state alone. Text keeps 4.5:1 and large figures 3:1, measured over the lightest and the darkest wallpaper.
- **Three strengths.** The Blur setting is Live (backdrop blur), Light (a pre-blurred copy of the wallpaper under the fill, no backdrop filter) or Off (solid surfaces). Reduce Transparency forces Off; More Contrast gives solid surfaces with a visible border.
- **This departs from the Human Interface Guidelines on purpose.** `design.md` says so where it used to quote the rule, and names this record.

## Consequences

- Every Liquid Glass baseline changes, twice at most (the recipe, then the wallpaper).
- Contrast depends on what is behind a surface, so the accessibility tests gain a lightest and a darkest synthetic wallpaper per pane.
- Backdrop blur costs frames on an old wall tablet. Light exists for that, and the owner judges Live on the real device after the first two tickets, before any pane is redrawn.
- The "Two layers" and "Three surfaces" sections of `design.md` are rewritten by the ticket that lands the recipe, not before: until then they describe the code.
- The rules are written for the panel's tokens; no third-party code is copied, so no licence notice is needed. Code copied or adapted later carries its licence notice in the file's header.

## Read

[Spec 30](../specs/30-design-refresh.md); [what to borrow from the reference dashboard](../reference-what-to-borrow-2026-11-30.md); Apple Human Interface Guidelines, Materials; ADR 0037 (the two designs); ADR 0004 (baselines).
