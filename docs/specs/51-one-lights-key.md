# Spec 51: One lights key. All off while a light is on, Back on when the house is dark, turned on bare so Adaptive Lighting decides the look; scene tiles show their colours and the one used last

Parent: none; idea 6 of [origami-ideas-2026-12-07.md](../origami-ideas-2026-12-07.md). Issue: #1039.
Depends on: nothing open; it builds on spec 23 (Lights), spec 44 (Dashboards: the bar's All off pill), spec 16 (the Scenes row), spec 13 (config), spec 42 (House settings) and ADR 0028 (the statistics cache), all of which exist.
Blocks: nothing; spec 50 (Press and hold a dock icon) may reuse `lightsKeyView` and `lightsOn` once this lands.
Ships as: one pull request for #1055 to #1058; #1059 is the owner's (the live house). ADR: [0072](../adr/0072-the-lights-key-turns-lights-on-bare.md).

## Parent

Idea 6 of `docs/origami-ideas-2026-12-07.md` ("One lights key"; PR #1037). It builds on the Lights dashboard (spec 44, the bar's All off pill, `src/features/lights/all-off.ts`), the Lights commands (spec 23, ADR 0023), the Adaptive Lighting provider (`src/providers/adaptive-lighting.ts`), the Scenes row (`<hp-scene-tiles>`, spec 16 and spec 44), the statistics cache (ADR 0028), the config schema (spec 13) and the House settings editor (spec 42), all of which exist. It follows no open spec. One new ADR, **0072**: "The lights key turns lights on bare and never touches Adaptive Lighting". Committed as `docs/specs/51-one-lights-key.md`, with ADR 0072, in the one pull request that builds the whole spec.

The key words MUST, MUST NOT, SHOULD, SHOULD NOT and MAY are to be read as in RFC 2119.

## Problem Statement

**The household.** The Lights bar has an All off pill, drawn only while a light is on. Once the house is dark it is gone, and bringing the evening's lights back means a tap on each room's bulb, one room at a time. The Scenes row says a scene's name and when it last ran ("Last 2 h ago"), but not what it looks like, and not which scene the house is in now.

**The owner.** The house runs Adaptive Lighting, one instance per room (`switch.adaptive_lighting_<room>` with its `_sleep_mode`, `_adapt_brightness` and `_adapt_color` twins); some rooms have none. Adaptive Lighting decides brightness and colour all day and holds the sleep look at night. Anything that turns a light on _with_ a brightness or a colour takes that light out of adaptation (with `adapt_only_on_bare_turn_on` it is marked "manually controlled"; with `take_over_control` a later change is too), and the house then sits in the wrong light until somebody notices. A "lights on" key that fights Adaptive Lighting is worse than no key. The house's rules also stand: no scene that overlaps an automation, and the panel switches only what the household taps; it adds no automation, scene or helper.

**The maintainer.** The bar's pill is one element over one command (`allOff`). "Back on" needs three answers the panel does not have today: _which_ lights, _how_ (bare, a scene, an Adaptive Lighting service), and _where_ the answer to "which" lives so that every screen of the house gives the same one without an admin writing anything.

## Solution

The bar's pill becomes the **lights key**: one key that is always there while the house has something to switch.

1. While any light is on, the key is **All off**, exactly as today (same pixels, same command).
2. While every light is off, the key is **Back on**. A tap turns back on the lights that were on when the house last went dark (the **lights brought back**), each the way the house would have it now:
   - a light that an Adaptive Lighting instance runs is turned on **bare**: `light.turn_on` with its entity id and nothing else. Adaptive Lighting then sets brightness and colour from its own settings, including its sleep mode when that room's Night is on and its `_adapt_brightness` or `_adapt_color` twin when the house has turned one off. No light is marked as manually controlled, no Adaptive Lighting switch is touched;
   - a light in a room without Adaptive Lighting is turned on bare as well (the bulb comes back as it was), unless the household has named a **scene for the time of day** in the config, and that scene's lights are all in rooms without Adaptive Lighting: then that scene runs for them.
3. With nothing to bring back (no memory, no configured set and no room under an Adaptive Lighting switch that is on), the key is not drawn while the house is dark: today's behaviour.

Which lights come back is, by default, the house's own memory: the lights that turned off within ten minutes of the moment the last one did, read from Home Assistant's recorder, so the answer is the same on every screen and needs nothing written. A house that prefers a fixed set names it in the config (`lights_key.lights`), and with `bring_back: set` uses it always.

The Scenes row learns two things, display only: each scene tile shows **its colours and brightness** (small dots, one per light, read from the recorder at the moment the scene last ran), and the scene **used last** is marked when at least two scenes of the row have run.

## User Stories

1. As a household member, I want one key in the Lights bar that is there whether the lights are on or off, so that I always know where to tap.
2. As a household member, I want the key to say All off while any light is on and to turn every lit light off, as it does today.
3. As a household member, I want the key to say Back on when every light is off, so that one tap gives me the evening's lights again.
4. As a household member, I want Back on to bring back the lights that were on when the house went dark, not every light of the house, so that the bedroom does not light up because I came home.
5. As a household member, I want the lights that Adaptive Lighting runs to come back in the look it chooses for this hour, so that a tap at 22:00 is warm and dim and a tap at noon is bright.
6. As a household member, I want a room in Night (its Adaptive Lighting sleep mode on) to come back in its sleep look, so that the key never wakes anyone.
7. As a household member, I want a room whose brightness the house holds at night (its `_adapt_brightness` off) to keep that hold, so that the key respects the house's own night rules.
8. As a household member, I want a light that Adaptive Lighting runs to keep adapting after Back on, so that the light changes with the day as if I had used a wall switch.
9. As a household member, I want Back on never to mark a light as set by hand, so that no room is left out of Auto by the key.
10. As a household member, I want a room without Adaptive Lighting to come back as its bulbs were, so that the key has no opinion where the house has none.
11. As a household member, I want a short toast ("3 lights back on") after Back on, so that I know it worked when the lights are in another room.
12. As a household member, I want the key's accessible name to say how many lights it will turn back on, so that a screen reader says what will happen.
13. As a household member who speaks French, I want the key and its toast in Québec French ("Rallumer", "3 lumières rallumées").
14. As a household member, I want each scene tile to show the colours its lights took and how bright, so that I can tell Dinner from Movie night without reading.
15. As a household member, I want the scene used last marked, so that I know which scene the house is in.
16. As a household member, I want a scene that has never run, or ran before the recorder's memory, to look as it does today, so that the row never shows a guess.
17. As the owner, I want the key never to call an `adaptive_lighting` service or switch an Adaptive Lighting switch, so that it can never fight the integration.
18. As the owner, I want the key's light calls to carry no brightness, colour or transition, so that Adaptive Lighting's own `initial_transition` and settings apply.
19. As the owner, I want a time-of-day scene used only where I name one and only for rooms without Adaptive Lighting, so that the key adds no scene that overlaps an automation and none that takes an adaptive light out of adaptation.
20. As the owner, I want a named scene whose lights include one run by Adaptive Lighting to be skipped (the bare turn-on is used instead), so that a config mistake cannot fight the integration.
21. As the owner, I want the key to add no automation, scene, helper or stored value to the house, so that monitoring first stays true.
22. As an adopter, I want "which lights" to work with no config at all (the recorder's memory, then the rooms Adaptive Lighting runs), so that the key is useful on first install.
23. As an adopter, I want to name a fixed set of lights instead, and to choose that it is always used, so that a house without a recorder or with odd habits still gets a predictable key.
24. As an adopter, I want each option in House settings with its words in English and French, and a line in the README and the example config, so that I can find and set it.
25. As a maintainer, I want "what Back on sends" as one pure function over the tiles and the lights to bring back, so that "never fights Adaptive Lighting" is a unit test of every call's shape.
26. As a maintainer, I want "which lights were on when the house went dark" as one pure function over recorder rows, so that it is tested without a browser.
27. As a maintainer, I want the key's two faces in one element, so that the bar's slot stays one pill.
28. As a maintainer, I want every existing screenshot baseline unchanged, so that the change is proved additive.
29. As a learner, I want the ADR to say why bare `light.turn_on` was chosen over `adaptive_lighting.apply` and over a stored list, so that the trade is on record.

## Implementation Decisions

### Fit to the v3 redesign (2026-12-07)

- **The bar.** The Lights dashboard's descriptor (`src/features/lights/index.ts`, `dashboard.header`) hands the shell `pills: html\`<hp-lights-all-off slot="chips">\``. The element becomes `<hp-lights-key>`in a new`src/features/lights/key.ts`(with`key.element.css`, the rules of `all-off.element.css`moved unchanged);`all-off.ts`and`all-off.element.css`are deleted. While a light is on it draws the same`<button class="pill btn-clear" data-l="alloff">`with`lights.allOff`, so every Lights baseline (`lights-_-_.png`, `material-lights-_`, `bare-lights-_`) stays identical. Dark, it draws the same button with `data-l="backon"`, `lights.key.backOn`.
- **The chips.** `lightsBar` in `src/features/lights/dashboard.ts` is unchanged: the "All off" chip says the state, the key says the action.
- **Glass and Material.** The key is the bar's existing pill; no new surface, no new token for it.
- **The Scenes row** is `<hp-scene-tiles>` (`src/features/media/scene-tiles.ts`) over `sceneTiles` (`src/features/media/scenes.ts`). It is drawn on Home, Lights (`card:scenes`), Media and a room's dashboard, and as one-scene items (`scene-item.ts`). The dots and the mark are drawn in all of them.
- **The editor.** Options are edited in House settings, one field descriptor each in `src/core/config-fields.ts` (spec 42, ADR 0055), section `lights`, beside `adaptive_lighting_areas`.
- **Docs.** `docs/design.md` gains "The lights key" and "A scene's look" rules and `src/ui/styles/tokens.css` the `--scene-last-ring` token, in the same pull request.

### The decision this spec records (ADR 0072)

**The lights key turns lights on bare and never touches Adaptive Lighting.** What Back on sends is, in order:

1. At most one `scene.turn_on` with `entity_id` the time-of-day scene, only when the config names one for this hour, every `light.*` in that scene's `entity_id` attribute is in a tile with no Adaptive Lighting switch (`tile.al === null`), and at least one of them is a light to bring back. Its lights are then removed from the rest.
2. One bare `light.turn_on` per Adaptive Lighting switch, with `entity_id` the lights to bring back of the tiles that switch runs (switches in id order), then one for the lights of tiles with no switch. The data has the key `entity_id` and nothing else.

It never sends `brightness*`, `color_*`, `hs_color`, `rgb_color`, `xy_color`, `kelvin`, `transition`, a `switch.*` call or an `adaptive_lighting.*` call. All off is unchanged: one `light.turn_off` on every lit light (Adaptive Lighting does not treat a turn-off as manual control).

Why bare (from the integration's README and its light-handling docs, basnijholt/adaptive-lighting):

- On a bare `light.turn_on` of a light that is off, Adaptive Lighting adapts it at once (it intercepts `light.turn_on` and adds its values to the call; without interception it adapts on the off-to-on change). The result is the switch's own settings: sleep mode when `_sleep_mode` is on, only the parts whose `_adapt_brightness` and `_adapt_color` twins are on.
- `adapt_only_on_bare_turn_on: true` marks any light turned on _with_ brightness or colour as manually controlled; a bare call is the one call that is adapted under every setting of that option.
- An off-to-on change clears a light's manual control, so a room left "set by hand" yesterday comes back adapted.
- One call per switch: when one request names lights of different Adaptive Lighting profiles, the integration skips interception for the whole request (the lights then show their old look for a moment before adapting). Grouping by switch keeps each call one profile.

Rejected alternatives the ADR names:

- **`adaptive_lighting.apply` with `turn_on_lights: true`.** It works only where the integration's services exist, its own `adapt_brightness` and `adapt_color` default to true, so the panel would have to mirror each twin switch to respect a house's night hold, and it is a second path to the same result.
- **A scene for every room by time of day.** A scene sets brightness and colour, which takes an adaptive light out of adaptation; it is kept only for rooms without the integration and only when named.
- **Remembering the set the key turned off, in the frontend system data.** Only an admin may write the system data (a wall tablet often is not), and it would miss lights turned off by a switch or an automation. The recorder already holds the answer, the same on every screen.
- **Each light's `last_changed`.** A restart of Home Assistant sets every light's `last_changed` to the start, so every light would look like it went dark together.

### What Back on brings back

Resolved in order; the first that gives at least one light wins:

1. **Memory** (`bring_back: last`, the default). From the recorder's state history of every light of the Lights tiles (`tile.ids`, a group's members) over the last `remember_hours` (default 24): find each light's last change from `on` to `off`; the house went dark at the latest of those; the lights brought back are those whose last `on`-to-`off` change is within ten minutes before it (`GONE_DARK_WINDOW_MS`). A change from or to `unavailable` or `unknown` is not a turn-off, so a restart does not count. The recorder writes with a delay, so for a light whose last recorded state is `on` while its live state is `off`, the live `last_changed` is its turn-off time.
2. **The configured set** (`lights_key.lights`): every light id named, a light group's members by its `entity_id` attribute, kept only when a Lights tile has it. With `bring_back: set` this comes first and the memory is not read.
3. **The rooms Adaptive Lighting runs**: every light of a tile whose switch is on (`tile.mode.alOn`): they come back in the look of the hour.
4. Nothing: the key is not drawn while dark.

The memory is a recorder read only while the house is dark and the key is drawn: one `history` call through the panel's statistics cache (ADR 0028), `minimal: true`, no attributes, asked two seconds after the house goes dark and again at most every ten minutes; a failure counts as no memory (step 2 then 3).

### The config

A new optional block, all keys optional:

```yaml
lights_key:
  bring_back: last        # last (default): the lights on when the house went dark; set: lights_key.lights
  lights: [light.living_room_1, light.kitchen_island]   # the set; a group counts as its members
  remember_hours: 24      # 1 to 168: how far back the memory looks
  scenes:                 # optional, rooms without Adaptive Lighting only; default none
    - {at: '06:00', scene: scene.morning}
    - {at: '18:00', scene: scene.evening}
```

The scene in force is the one whose `at` is the latest at or before now, wrapping to the last of the list before the first `at` of the day. The resolved config carries `lightsKey: {bringBack, lights, rememberMs, scenes: [{at: minutes, scene}]}`. Each key is a House settings field in the `lights` section, with English and French label and help; the help of `scenes` says that a scene with a light run by Adaptive Lighting is skipped and that the scene should be one no automation also runs.

### The scene tiles

- `SceneTileView` gains `swatches: {color: string; level: number; on: boolean}[]` (at most five) and `last: boolean`.
- **Used last**: among the visible scenes of the house whose state is a valid time, the latest; drawn only when at least two have a time (with one, its "Last 2 h ago" line already says it). The tile gets the class `last`: a ring of `--scene-last-ring` around its icon, and its line reads "Used last, 2 h ago" (`media.usedLast`).
- **The look**: for a scene whose `entity_id` attribute names lights and whose state is a time, one recorder read of those lights from that time to fifteen seconds after, with attributes, through the cache (ten minutes). Each light's last point in that span gives one dot: its `rgb_color`, else `kelvinRGB(color_temp_kelvin)` (`src/core/color.ts`), else the 2700 K white; its level is `brightness / 255`; an `off` light is a hollow dot. No reply, no point or no lights: no dots, the tile as today. The dots are `aria-hidden`; the tile's name and line are unchanged for a screen reader but for "Used last".
- A tap still runs the scene as today. The tiles never call anything new.

### What does not change

- All off's command, the bar's chips, every tile, sheet and command of Lights, the scenes' and modes' taps.
- No automation, scene, helper, stored value or Adaptive Lighting setting is required of the house.

### The test houses

- The full test house (`test/houses/full.mjs`) already has what the key needs: the Office light run by `switch.adaptive_lighting_office` (with all three twins), the Living room lamp and the Kitchen groups with no switch. It gains nothing that changes a baseline.
- The fake recorder (`historyOf` in `test/houses/read.mjs`) answers a read that asks for attributes (`no_attributes: false`) of a light with a point carrying `brightness`, `color_mode`, `color_temp_kelvin` and `rgb_color`, so a scene tile's dots can be drawn; reads without attributes are unchanged.
- The specs give `scene.dinner` its lights and `scene.movie_night` a time with the harness's `setState`, so the full house's own scenes and every existing baseline stay as they are.

## Testing Decisions

A good test says what the household gets (which lights come back, that the calls are bare, which tile is marked) and never how the element draws it. The seams of ADR 0005:

- **Pure functions (Vitest).** `lastLit` over literal recorder rows (one light, several within and outside ten minutes, an `unavailable` gap, a restart, the live-state merge, an empty reply); `bringBack` over tiles and config (memory, set, `bring_back: set`, the Adaptive Lighting fallback, nothing); `sceneFor` (the wrap past midnight); `lightsOn` (one bare call per switch in order, the scene used, the scene skipped because one light is adaptive, the scene skipped because none of its lights is to be brought back), with one property test that every command it returns is `light.turn_on` with only `entity_id` or `scene.turn_on`; the config's new block and its errors; `sceneTiles` with swatches and the Used last rule; `sceneLook` over history points.
- **The hass boundary (Playwright over the harness).** In `test/e2e/lights-dashboard.spec.ts`: turning every light off with `setState` makes the key say Back on; a tap sends `light.turn_on {"entity_id":["light.office_1"]}` and a separate bare call for the lights without a switch, never an `adaptive_lighting` or `switch` call; a config with `bring_back: set` sends that set; a time-of-day scene sends `scene.turn_on` for the Living room and still a bare call for the Office; the French key says Rallumer. In the Media or Home spec: a scene with lights and a time shows dots, the later of two scenes is marked.
- **Baselines.** Every existing baseline MUST stay identical. New ones: the Lights bar with the key as Back on (tablet and phone, light theme), and the Scenes row with dots and the Used last mark (tablet, light and dark).

## Out of Scope

- Changing what a scene tile's tap does, or making scenes Adaptive-Lighting-aware.
- Any control of Adaptive Lighting from the key (Auto, Night and the twins stay in the room's sheet).
- A per-room Back on (the room's bulb already switches the room).
- A key on Home or on the idle screen; the dock's hold menu (spec 50) may offer the key's current action by calling the same functions.
- Writing anything to the house or to the system data.

## Further Notes

- The integration's own options decide some edges, and the owner's ticket checks them on the live house: with `intercept` off, a light shows its old look for an instant before adapting; with `adapt_only_on_bare_turn_on` on, a scene tile's tap marks adaptive lights manual, as today.
- A scene tile's dots show what the lights did when the scene last ran, which under Adaptive Lighting may already be adapted: the honest picture of that scene in this house.
- Spec 50 (Press and hold a dock icon) offers "Lights: All off and the scenes"; once this lands it SHOULD offer the key's current face (All off or Back on) through `lightsKeyView` and `lightsOn`.
