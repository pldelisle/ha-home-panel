# 0050: A look is resolved from three owners: the device, the person and the house

Status: accepted (2026-12-02); takes effect with the tracer ticket of [spec 41](../specs/41-yours-and-wall-tablet.md) (D4)

## Context

Every setting of the panel is a key in the browser's storage (`src/core/settings.ts`). Someone who picks dark, large text and a wallpaper on their phone finds none of it on their tablet, and the code cannot tell "the person's", "this screen's" and "the house's" apart. Home Assistant already keeps two remote values the panel can use without an integration: the signed-in person's frontend user data (`frontend/get_user_data` and `frontend/set_user_data`) and the house's system data (`frontend/get_system_data`, ADR 0046). A wall tablet must still be able to differ from the phone of the person signed in on it.

## Decision

- **A look is a closed set of keys** (`Look`: theme, the dark times, design, seed, accent, wallpaper, glass, glass level, cards, surface, text), and it is **resolved per key**: the device's value, else the person's, else the house's, else the default. One pure function, `resolveLook(device, person, house, defaults)`, answers "what is the look here".
- **Where each lives.** The device's is the browser's storage, as today. The person's is Home Assistant's frontend user data under the key `home_panel` (`look`). The house's is the system data's `look`, beside the layouts of ADR 0046, written only by an admin.
- **The scope** is one browser setting, `home-panel-scope`: `person` (the default) writes a choice to the person's user data, and `device` ("Only on this screen") writes it to the browser alone, whose values then win. The device's values are ignored while the scope is `person`.
- **Migration, once per browser.** When the scope has never been stored, the browser's values become the person's look if the person has none yet, and are dropped in favour of the person's if they have one; either way the scope becomes `person`. The owner's devices keep today's look, and the first one opened sets the person's.
- **The first frame** is painted from the browser's copy of the last resolved look, then corrected when the user data arrives, so a reload shows no flash of the default.
- Only the look follows a person. Sleep, night, presence, the start page and kiosk are the device's (ADR 0051); the tab and the dock's side stay the browser's.

## Consequences

- The settings module keeps its interface; a `LookController` in the shell sits between it and the two remote values, and the appearance reads the resolved look as it reads the settings today.
- A person's choice made on one device appears on another the next time it opens, not live: user data has no subscription.
- A wall tablet that should look different turns on "Only on this screen", and so does one that needs larger text.
- Every read of a remote value is parsed at the edge (`parseLook`): a bad or unknown key is absent, never thrown, so a value written by a later version cannot break an older panel.
- Two round trips more on load, through the API client (ADR 0014), and one more value to fake in the harness.

## Read

[Spec 41](../specs/41-yours-and-wall-tablet.md), "The look model"; ADR 0014 (the API client), ADR 0037 (the design setting), ADR 0046 (the house's system data).
