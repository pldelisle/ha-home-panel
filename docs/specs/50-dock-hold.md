# Spec 50: Press and hold a dock icon. A hold on a dock icon opens a small menu of that page's quickest actions (Lights: All off and the scenes; Media: play or pause), and a tap still opens the page

Parent: none; idea 5 of `docs/origami-ideas-2026-12-07.md` (PR #1037, not yet merged). Issue: #1041.
Depends on: nothing open. Builds on the dock (spec 30 A8, [ADR 0043](../adr/0043-a-dock-replaces-the-sidebar-under-liquid-glass.md), [ADR 0048](../adr/0048-the-dock-can-sit-on-the-side.md)), the feature registry (ADR 0017), commands as data (ADR 0023), providers (ADR 0025), `PressHold` (spec 40) and Ask about's long press (spec 36, ADR 0057), and the dock's page menu (#1031), all on main.
Blocks: nothing. Spec 51 (One lights key) MAY later add its "on" to Lights' dock actions.
Ships as: one pull request for the tickets #1048 (docs), #1049, #1050 and #1051; #1052 is the owner's live check. ADR: [0071](../adr/0071-a-dock-buttons-hold-offers-its-pages-actions.md).

## Parent

Idea 5 of `docs/origami-ideas-2026-12-07.md` ("Press and hold a dock icon", PR #1037). It follows no open spec: it builds on the dock (spec 30 ticket A8, ADR 0043; the side dock, [ADR 0048](../adr/0048-the-dock-can-sit-on-the-side.md)), the feature registry (ADR 0017), the commands as data (ADR 0023), the kit's press-and-hold (`PressHold`, spec 40) and its second user, Ask about's long press (spec 36, ADR 0057), and the dock's page menu (`<hp-page-menu>`, spec 40 ticket C14, opened by the menu key since #1031), all of which exist. One new ADR, 0071 (reserved): "A dock button's hold offers its page's actions, declared as data by the feature and run by the shell". Committed as `docs/specs/50-dock-hold.md`, with ADR 0071, in the one pull request that builds the whole spec.

The key words MUST, MUST NOT, SHOULD, SHOULD NOT and MAY are to be read as in RFC 2119.

## Problem Statement

**The household.** The quickest things a person does on the wall tablet are always two steps: open Lights, then tap All off; open Media, then find the speaker that plays and tap pause. Leaving the house or answering the phone, the person wants the one action, not the page. An iPhone answers the same need with a hold on a Home Screen icon: a small menu of that app's quickest actions, and a tap still opens the app.

**The owner.** The panel switches only what a person taps; nothing new may be switchable from the dock that is not already switchable from the page, and a hold must never get in the way of the tap that opens a page, or of edit mode, which already owns a hold (on the page) and the dock's drag (in edit mode).

**The maintainer.** The dock is the shell's (`renderRail`, `src/shell/home-panel.ts`); what a page can do is its feature's. The shell must not import a feature (dependency-cruiser: `features-import-inward-only`, `features-not-each-other`), and the hold must not be a fourth copy of the press machinery: `PressHold` (`src/ui/controllers/press-hold.ts`) already handles the finger, the mouse, the right click, the menu key, the tap a hold swallows and the browser's own long-press menu, and the dock already answers the menu key on `keydown` for WebKit (#1000, #1031).

## Solution

Holding a dock button for half a second (a finger or a mouse button), right-clicking it, or pressing the menu key or Shift+F10 on it opens a small menu at the button with that page's quickest actions. Choosing one runs it and closes the menu; Escape, a tap elsewhere or Tab closes it with nothing run. A tap shorter than the hold opens the page, exactly as today.

- **Lights** offers **All off** (only while a light is on: the Lights bar's own `allOff`), then the house's scenes (at most four, in the config's `scenes:` order, as Home's Scenes row lists them).
- **Media** offers **Pause** for each speaker that plays and for the television when it reports `playing`, then **Play** for each speaker that is `paused` and for the television when it reports `paused` (at most four entries, the ones that play first).
- **Every other page** (Home, Climate, Weather, Car, Energy, Review, Air, Devices, Security, Network, Automations, a custom page, Rooms, More) declares nothing in this spec, so a hold on it shows no menu, and a right click on it is the browser's own, as today. A page that has actions but none right now (Lights with every light off and no scene) shows no menu either.

Nothing is configured: the scenes follow the existing `scenes:` order. A look-only screen (spec 41, ADR 0052), edit mode, an open sheet and an idle panel show no menu.

## User Stories

1. As a household member, I want to hold the Lights icon in the dock and choose All off, so that I turn the house's lights off without opening Lights.
2. As a household member, I want the house's scenes in the same menu, so that "Movie night" is one hold away from any page.
3. As a household member, I want to hold the Media icon and pause what is playing, so that I silence the house when the phone rings.
4. As a household member, I want a paused speaker offered as Play in that menu, so that I resume it the same way.
5. As a household member, I want each entry to name the room or the scene ("Pause Living room", "Movie night"), so that I know what I am switching.
6. As a household member, I want a tap on a dock icon to still open its page, so that nothing I already do changes.
7. As a household member, I want a hold on a page with no quick action to do nothing, so that an empty menu never appears.
8. As a household member, I want no All off entry while every light is already off, so that the menu offers only what does something.
9. As a household member on the iPad, I want no callout, magnifier or text selection while I hold, so that the menu is the only thing that appears.
10. As a household member, I want a small haptic when the menu opens, so that my finger knows the hold worked.
11. As a household member, I want the menu to sit beside the icon, above the bottom dock and to the right of a side dock, so that my finger does not cover it.
12. As a household member who uses the Material design, I want the same hold on the rail and the bar, in Material's look.
13. As a household member on the phone, I want the hold on the bar's icons, so that Lights' All off is one hold away there too.
14. As a household member with Reduce Motion on, I want the menu to appear without an animation.
15. As a French-speaking household member, I want every entry and the menu's name in Québec French.
16. As a mouse user, I want a right click on a dock icon to open its menu at once.
17. As a keyboard user, I want the menu key or Shift+F10 on a focused dock icon to open its menu with the focus on the first entry, the arrow keys to move, Enter to choose and Escape to close with the focus back on the icon.
18. As a screen-reader user, I want an icon with actions to say it has a menu, so that I know there is more than the tap.
19. As a screen-reader user, I want the menu named after its page ("Lights quick actions"), so that I know whose actions they are.
20. As a household member, I want a short toast when a scene runs or a speaker pauses, as the page's own buttons say it.
21. As an admin in edit mode, I want the dock to behave as today (drag, remove badge, page menu), so that the hold never fights arranging the dock.
22. As the owner, I want every dock action to be a command the page already sends, so that the dock switches nothing new.
23. As the owner, I want a look-only screen to offer no menu, so that a refusal is not one hold away.
24. As an adopter, I want the scenes in the menu to follow my `scenes:` order, so that I choose which four come first without a new option.
25. As a maintainer, I want a feature to declare its dock actions on its descriptor, so that the shell imports no feature.
26. As a maintainer, I want the actions as data (a label, an icon and commands), so that they are tested as pure functions.
27. As a maintainer, I want the hold built on `PressHold`, so that the finger, the mouse, the right click, the menu key and the swallowed tap are the kit's one implementation.
28. As a maintainer, I want the menu built like `<hp-page-menu>` on `PopoverMenuController`, so that its keys, its place and its focus are the kit's.
29. As a maintainer, I want the scenes rule in a provider, so that Lights and Media read the same scenes without importing each other.
30. As a learner, I want the ADR to say why actions are descriptor data run by the shell, and not elements a feature draws in the dock.

## Implementation Decisions

### Fit to the v3 redesign (2026-12-07, verified on main)

- **The dock** is the frame's `nav#rail` with its `.rtabs` tablist, drawn by `renderRail` in `src/shell/home-panel.ts`: every row is a `<button class="rtab" role="tab" data-tab=…>` whose `@click` calls `setTab`. Under Liquid Glass it is the floating pill (bottom, `side` or `side-labels`, ADR 0048; `sideDock`), under Material the rail and the phone's bar (`docked` is false). The rows come from `dockRows` (`src/shell/dock.ts`, pure). The hold applies to the rows of kind `feature` whose descriptor answers actions; `page:` rows, `#addtab`, Rooms and More get none.
- **The handlers already on `.rtabs`**: `onDockDown`, `dockReorder.onPointerMove`, `onDockUp`, `onDockClick` (capture), `onDockContext`, `onDockKey`, `onDockFocus`/`onDockBlur`. Each starts with `if (!this.dockEditing) return` or branches on it. The hold lives in the other branch: **outside edit mode only**. In edit mode the dock is the drag's and the page menu's, unchanged.
- **The page menu** (`<hp-page-menu>`, `src/shell/page-menu.ts`, `page-menu.element.css`): a `popover="auto"` `role="menu"` over `PopoverMenuController` (`src/ui/popover-menu.ts`), hung under the button or beside it on the side (`side`, its own `onBeforeToggle`). The menu key opens it on `keydown` (`isMenuKey`, `KEY_MENU_MS` from `src/ui/controllers/ask-about-press.ts`), and the host's `onKeyMenuEcho` drops the `contextmenu` Chromium sends after the key (`dockMenuKeyAt`, `keyMenuEcho()`). The dock hold reuses that stamp and that guard.
- **Edit mode's hold** is a `PressHold` bound on `.panes` (`hold`, `onPanesDown`), not on the dock, at 800 ms; Ask about's is an `AskAboutPress` on a tile, at 500 ms (`ASK_HOLD_MS`). Neither hears the dock, so the dock's hold conflicts with neither.
- **Open tickets that touch the dock**: #1019 (names on the phone's bar, `side-labels` the tablet's default) and #1022 (More as a page on the phone). The hold reads the tablist's orientation and the button's box, not the layout's name, so it works the same after either.
- **Docs.** `docs/design.md` "The dock" gains a bullet; `CONTEXT.md` gains **Dock menu** and **Dock action**; no token is new.

### The decision this spec records (ADR 0071)

**A dock button's hold offers its page's actions, declared as data by the feature and run by the shell's menu.**

- `FeatureDescriptor` (`src/ui/feature.ts`) gains `dockActions?: (env: FeatureEnv) => readonly DockAction[]`, and the kit exports `DockAction`: `{id: string; label: string; icon: IconName; commands: readonly Command[]}` (`Command` from `src/core/commands.ts`). `id` is stable for tests (`lights.allOff`, `scene.<entity_id>`, `media.pause.<entity_id>`, `media.play.<entity_id>`); `label` is worded in the house's language by the feature; `commands` are built by the feature's own command tables (ADR 0023). Pattern: plug-in (Fowler, PoEAA) as the rest of the descriptor (ADR 0017); Command as data (Gamma et al.).
- The shell asks `feature.dockActions?.(this.env)` when a press begins (to decide whether a hold may start) and again when it completes (the list the menu shows). An empty list or an absent member means no hold.
- The menu element runs the chosen entry's `commands` through the kit's `CommandRunner` (`src/ui/commands.ts`): it is the invoker, as `<hp-lights-all-off>` is for the bar's pill. A failure is the runner's sticky toast; a `done` is its toast. It holds no optimistic value: the page's own tiles follow Home Assistant's answer.
- Consequences: the shell never imports a feature beyond the registry; the dock can only send what a feature's tables already build; a new page's quick actions are one function on its descriptor. The price: the list is a snapshot of the moment the hold completed (an entry chosen a few seconds later sends what it said then: All off sends `light.turn_off` to lights that may already be off, which is harmless).
- Rejected: a feature drawing an element into the dock (the shell would draw a feature's element in its own tablist, and each feature would re-implement the menu); the shell building the commands itself (it would know what Lights and Media are); a `dock-action` event that the page answers (the page is not drawn while another tab shows).

### What each subject offers

- **Lights** (`src/features/lights/dock-actions.ts`, new, pure): `lightsDockActions(store)`:
  1. `allOff(houseLightTiles(store))` (`src/features/lights/commands.ts`, `src/features/lights/inputs.ts`) when it is not empty: `{id: 'lights.allOff', label: t('lights.allOff'), icon: 'lpow', commands}`.
  2. Then the house's scenes from the new provider (below), at most `DOCK_SCENES = 4`, each `{id: 'scene.<id>', label: names.name(id), icon: sceneIcon(id), commands: [sceneOn(id, name)]}`.
     Config `modes:` (the routine toggles) are not offered: a toggle in a menu would need a checked state the menu does not draw.
- **Media** (`src/features/media/dock-actions.ts`, new, pure): `mediaDockActions(inputs: MediaInputs, names, t)` over `mediaOf(store)`:
  - each speaker whose `state` is `playing`, in the house's order: `speakerPlayPause({id, room}, false)` labelled `media.dock.pause` with the room's name (`names.name(speaker.areaId, speaker.name)`, as `model.ts` names it), icon `pause`;
  - the television when `tv.playback === 'playing'`: `tvPlayPause(tv)` labelled `media.dock.pause` with the set's name (`tv.name ?? t(tv.defaultName)`), icon `pause`;
  - each speaker whose `state` is `paused`, then the television when `tv.playback === 'paused'`, as above with `speakerPlayPause(…, true)` and `media.dock.play`, icon `play`;
  - at most `DOCK_MEDIA = 4` entries. A set that reports only `on` (`playback: 'unknown'`) offers nothing: its button cannot say what a press does.
- **The scenes provider** (`src/providers/scenes.ts`, new): `houseSceneIds(states, registries, order)` (the visible `scene.*`, `!isHidden`, in `order` then alphabetically: the rule now inside `sceneTiles` in `src/features/media/scenes.ts`), `sceneIcon(id)` (moved from the same file) and `sceneOn(id, name): Command` (`scene.turn_on`, `done: {key: 'media.sceneOn', values: {name}}`). `sceneTiles` and `runScene` (`src/features/media/commands.ts`) are rewritten on it with no change of behaviour (`runScene` adds its `holds: [K.ran(id)]`). Pattern: a read two features need lives in a provider (ADR 0025).

### The hold

- A new shell controller, `DockHold` (`src/shell/dock-hold.ts`), composes the kit's `PressHold` at `DOCK_HOLD_MS = 500` (Ask about's length: a dock button has no 800 ms meaning), as `AskAboutPress` does. It records the button at `pointerdown` (the `.rtab[data-tab]` in `composedPath()`: the path is empty once the timer fires) and the actions asked for it. `enabled()` is: not `editing`, `idleState === 'active'`, `sheets.shown === null`, not `looksOnly`, and the recorded button's actions are not empty. `onHold` opens the menu at the recorded button.
- Wiring in `home-panel.ts`: `onDockDown`, the `pointermove`, `onDockUp` and `pointercancel` handlers call the controller's handlers when `!this.dockEditing`; the controller's `onClickCapture` runs first in the capture-phase click handling of `.rtabs`, so the click after a completed hold never reaches the button's `setTab`; `onDockContext` outside edit mode calls the controller's context handler (a right click opens the menu at once; a touch's own long-press menu is prevented while a hold may start); `onDockKey` outside edit mode answers `isMenuKey(e)` on a row with actions by opening the menu, `preventDefault`, and setting `dockMenuKeyAt`, so `onKeyMenuEcho` drops Chromium's following `contextmenu`, as for the page menu. Arrow keys, Home, End, Enter and Space stay `onTabsKey`'s.
- A press that moves past `HOLD_SLOP` (the dock scrolling sideways on a narrow screen) or a scroll is no hold, as `PressHold` already decides. A second finger cancels.
- **Haptic.** `haptic('medium')` (`src/ui/haptics.ts`) when a pointer hold opens the menu; none for a right click or a key.
- **iPad WebKit.** The frame's dock rules (`src/shell/frame/tabs.css` for the tablist both designs share) set `-webkit-touch-callout: none` and `user-select: none` (with `-webkit-user-select`) on `.rtabs .rtab`, so no callout, magnifier or selection of the clipped name starts before the half second. It is unconditional: the dock's text is never meant to be selected.
- **The menu closes** when edit mode begins (`onEditChange`), when the panel goes idle, when a sheet opens and when the tab changes; the popover's light dismiss closes it on any press outside.

### The menu

- A new element, `<hp-dock-menu>` (`src/shell/dock-menu.ts`, `dock-menu.element.css`), modelled on `<hp-page-menu>`: one for the whole dock, drawn beside `<hp-page-menu>` in the frame, `data-modal-keep`, opened by `openFor(anchor, name, actions)`. A `popover="auto"` `role="menu"` named `t('dock.menu', {name})` ("Lights quick actions"), one `<button role="menuitem">` per action with its icon (20 px, `aria-hidden`) and its label, rows of 44 px (48 px under Material), the look of `.pagemenu` (`--card`, `--shape-menu`, `--pop-shadow`; Material's `--md-surface-container` and `--elevation-2`).
- **Its place.** When the tablist is vertical (`aria-orientation="vertical"`: the side dock, the named side dock and Material's tablet rail) it hangs beside the button, to its right; otherwise the kit's rule puts it under the button or, where the room below is short (the bottom dock, the phone's bar), above it. The beside rule now inside `PageMenu.onBeforeToggle` moves to `src/ui/popover-menu.ts` as an exported `placeBeside(menu, anchor, height)` used by both menus; `<hp-page-menu>` behaves as before.
- **Keys and focus** are `PopoverMenuController`'s: the focus goes to the first entry on open, the arrows, Home and End move, Enter or Space choose, Escape closes and returns the focus to the dock button (`stopEscape`), Tab closes and moves on. After a choice the focus returns to the dock button. The menu is a menu, not a dialog: the page behind is not inert.
- **Motion.** The menu fades and scales from 0.96 over `--motion-state-ms` with `--motion-standard`, its origin at the button's side (`@starting-style`, as `security-card.element.css` already uses); nothing under `prefers-reduced-motion: reduce`.
- **The dock button** says it has a menu: a row with actions carries `aria-haspopup="menu"` and `aria-expanded` (`true` while its menu is open), allowed on `role="tab"` (WAI-ARIA 1.2), and `aria-describedby` to one hidden hint (`#dockquick`, `t('dock.holdHint')`: "Hold, or press Shift+F10, for quick actions"). In edit mode the attributes are absent and the existing `dockhint`/`dockhintpage` description is used, as today.

### Words (English and Québec French, `src/core/i18n/en.ts`, `fr.ts`)

- `dock.menu`: "{name} quick actions" / "Actions rapides : {name}"
- `dock.holdHint`: "Hold, or press Shift+F10, for quick actions" / "Maintenez, ou appuyez sur Maj+F10, pour les actions rapides"
- `media.dock.pause`: "Pause {name}" / "Pause : {name}"
- `media.dock.play`: "Play {name}" / "Lecture : {name}"
- Reused: `lights.allOff`, `media.sceneOn`, `media.speakerPlaying`, `media.speakerPaused`.

### What does not change

- A tap, the arrow keys, edit mode (its hold on the page, the dock's drag, the remove badge, the page menu and its menu key), Ask about, the swipe between sections, the More sheet and the Rooms sheet.
- No config option, no token, no new service: every command is one a page already sends.

### The test houses

- The full test house (`test/houses/full.mjs`) already has what the spec needs: lights on, `scene.movie_night` and `scene.dinner`, `media_player.living_room_speaker` `playing` and `media_player.living_room_tv` `on`. A spec that needs a paused speaker sets it with the harness's `setState`. The bare house (`test/houses/bare.mjs`) has no scene and no player: Media offers nothing there.

## Testing Decisions

A good test says what a person sees and gets (the menu opens at the icon with these entries; choosing one sends this call; a tap opens the page), never how the shell binds its handlers. The seams of ADR 0005:

- **Pure functions (Vitest).** `lightsDockActions` and `mediaDockActions` over literal inputs: every light off and no scene (empty), lights on (All off first), five scenes (four, in `scenes:` order), a speaker playing and one paused (Pause first), a TV with `playback: 'unknown'` (nothing), the cap. The provider's `houseSceneIds`, `sceneIcon` and `sceneOn` (100 % statements, as the other providers); `test/unit/features/media/scenes.test.ts` passes unchanged. The descriptors: `lightsFeature.dockActions` and `mediaFeature.dockActions` exist, every other descriptor's is absent (`test/unit/features.test.ts`). `placeBeside` (a box, a viewport, a clamp).
- **The hass boundary (Playwright, `test/e2e/dock-hold.spec.ts`, new; runs in `tablet`, `phone`, `tablet-webkit` and `phone-webkit`).** With the full house: a mouse held 600 ms on the Lights button (on the page's clock, as `holdMouse` in `test/e2e/ask-about.spec.ts`) opens a menu named "Lights quick actions" whose first entry is All off, and the Lights page does not open; choosing All off sends `light.turn_off` with the lit lights (the harness records calls); a finger held (`holdTouch`'s pointer events) does the same; a press of 100 ms opens Lights; a right click opens the menu at once; Shift+F10 on the focused button opens it with the focus on the first entry, ArrowDown moves, Escape closes and the focus is back on the button; a hold on Climate opens nothing and the page does not change; in edit mode the hold lifts the button for a drag as today and no menu opens; Media's menu says "Pause Living room" and choosing it sends `media_player.media_pause`; under Material the rail's button does the same; on the side dock the menu's left edge is right of the button's right edge; on the bottom dock its bottom is above the button's top; under Reduce Motion the menu has no transition. Axe finds nothing serious on the open menu (`test/e2e/a11y.spec.ts` is the prior art).
- **Baselines (the visual project).** New: the Lights menu open on the bottom dock (tablet, light and dark), on the named side dock (tablet, light, English and French), under Material (tablet rail, light) and on the phone's bar (light). Every existing baseline MUST stay identical: nothing changes until a hold.

## Out of Scope

- A hold on the More sheet's tiles, the Rooms sheet's rows, Home's room cards or a custom page's dock button (outside edit mode).
- Actions for Home, Climate, Security and the rest; a config option to choose them.
- The routine toggles of `modes:`; a volume control in the menu.
- Reordering or hiding entries; a "Open the page" entry (the tap does that).
- Spec 51's one lights key: when it lands, Lights MAY offer its "on" in the same list; this spec does not.

## Further Notes

- The phone's bar holds Lights by default; Media sits under More until a house arranges its dock, so on most phones only Lights offers a menu. #1022 (More as a page) does not change that.
- iOS's own long-press menu on an app icon is the model for the gesture, not for any drawing: the menu is the panel's page menu.
