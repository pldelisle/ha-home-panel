# 0071: A dock button's hold offers its page's actions, declared as data by the feature and run by the shell's menu

Status: accepted (2026-12-07)

## Context

The quickest things a person does on the wall tablet are two steps: open Lights, then tap All off. A hold on a dock button can offer that action at once, and a tap must still open the page.

The dock is the shell's tablist (`renderRail`, ADR 0043 and ADR 0048); what a page can do is its feature's. The shell must not import a feature (dependency-cruiser: `features-import-inward-only`, `features-not-each-other`), so it cannot know that Lights has All off and the scenes, or that Media can pause a speaker. The kit already has the parts of the gesture: `PressHold` (spec 40) handles the finger, the mouse, the right click, the menu key, the tap a hold swallows and the browser's own long-press menu, and `PopoverMenuController` handles a menu's place, keys and focus (the dock's page menu uses both).

Three other ways were weighed: a feature drawing an element into the dock, the shell building the commands itself, and a `dock-action` event that the page answers.

## Decision

A feature declares its dock actions as data on its descriptor, and the shell's menu runs them:

```ts
interface DockAction { id: string; label: string; icon: IconName; commands: readonly Command[] }
// FeatureDescriptor: dockActions?: (env: FeatureEnv) => readonly DockAction[]
```

`label` is worded by the feature in the house's language; `commands` come from the feature's own command tables (ADR 0023). The shell's `DockHold` controller composes `PressHold` at 500 ms and asks `dockActions` when a press begins (may a hold start?) and again when it completes (the list to show). An empty list or an absent member means no hold. `<hp-dock-menu>` lists the actions and runs the chosen entry's commands through the kit's `CommandRunner`, as `<hp-lights-all-off>` does for the bar's pill. Pattern: plug-in (Fowler, _Patterns of Enterprise Application Architecture_), as the rest of the descriptor (ADR 0017); Command as data (Gamma et al., _Design Patterns_).

## Consequences

- The shell never imports a feature beyond the registry.
- The dock can only send what a feature's tables already build: nothing is switchable from the dock that is not switchable from the page.
- A new page's quick actions are one function on its descriptor.
- The price: the list is a snapshot of the moment the hold completed. An entry chosen a few seconds later sends what it said then (All off sends `light.turn_off` to lights that may already be off, which is harmless).

Rejected:

- **A feature drawing an element into the dock**: the shell would draw a feature's element in its own tablist, and each feature would re-implement the menu.
- **The shell building the commands itself**: it would know what Lights and Media are.
- **A `dock-action` event that the page answers**: the page is not drawn while another tab shows.

## Read

[Spec 50](../specs/50-dock-hold.md), "The decision this spec records"; ADR 0017 (the feature registry); ADR 0023 (commands as data); ADR 0025 (providers); ADR 0043 and ADR 0048 (the dock).
