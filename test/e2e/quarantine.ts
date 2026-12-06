// The WebKit quarantine: the tests that fail in WebKit today, each with the issue that tracks it, and the pure lookup the `quarantine` fixture applies.
// Pattern: quarantine (Fowler, "Eradicating Non-Determinism in Tests"), kept in one registry so it is countable; ADR 0066, spec 39.
// A `fails` entry is run and expected to fail, so a pass breaks the build until the entry is deleted; a `flaky` entry is not run.
// A test that fails by running out of its time is `flaky`: Playwright counts a timeout as neither a failure nor the expected one, so a `fails` entry that times out breaks the build.
// Must not: hold a Chromium entry, or an entry with no issue (test/unit/quarantine.test.ts checks both); no spec file carries an engine conditional, this list does.

export type Quarantined = {
  engine: 'webkit';
  /** the spec file, relative to test/e2e: 'sheets.spec.ts' */
  file: string;
  /** the test's full title: its describe titles and its own, joined with ' › ' */
  title: string;
  /** fails: run and expected to fail by an assertion, so a pass breaks the build; flaky: not run (a test that times out, or passes some runs) */
  kind: 'fails' | 'flaky';
  /** the issue that tracks it */
  issue: number;
  /** only on one screen, when the other passes */
  project?: 'tablet-webkit' | 'phone-webkit';
};

/** the test being run, as the fixture knows it */
export type QuarantineQuery = {
  browserName: string;
  /** the project's name: 'tablet', 'phone-webkit' */
  project: string;
  /** the spec file, relative to test/e2e */
  file: string;
  /** the test's full title, joined with ' › ' */
  title: string;
};

export const QUARANTINE: readonly Quarantined[] = [
  {
    engine: 'webkit',
    file: 'form-kit.spec.ts',
    title: 'the entity picker, by keyboard alone › a click on a row chooses it, and says it once',
    kind: 'flaky',
    issue: 996,
    project: 'phone-webkit',
  },
  {
    engine: 'webkit',
    file: 'form-kit.spec.ts',
    title: 'the entity picker, by keyboard alone › a click on a row chooses it, and says it once',
    kind: 'flaky',
    issue: 996,
    project: 'tablet-webkit',
  },
  {
    engine: 'webkit',
    file: 'house-settings-lights-devices.spec.ts',
    title:
      'Lights › the areas with lights are a check list, an area maps to an Adaptive Lighting switch, and the light links are shown, not edited',
    kind: 'flaky',
    issue: 996,
    project: 'phone-webkit',
  },
  {
    engine: 'webkit',
    file: 'house-settings-lights-devices.spec.ts',
    title:
      'Lights › the areas with lights are a check list, an area maps to an Adaptive Lighting switch, and the light links are shown, not edited',
    kind: 'flaky',
    issue: 996,
    project: 'tablet-webkit',
  },
  {
    engine: 'webkit',
    file: 'home-remove.spec.ts',
    title: 'Undo › the toast’s Undo takes back the removal and closes the toast',
    kind: 'fails',
    issue: 997,
  },
  {
    engine: 'webkit',
    file: 'lights-remove.spec.ts',
    title: 'a room’s tile › the menu’s Remove removes it too, and the toast’s Undo brings it back where it was',
    kind: 'fails',
    issue: 997,
    project: 'phone-webkit',
  },
  {
    engine: 'webkit',
    file: 'home-remove.spec.ts',
    title: 'Undo › the toast’s Undo, left until something else was done, takes back nothing',
    kind: 'flaky',
    issue: 997,
  },
  {
    engine: 'webkit',
    file: 'climate-tile.spec.ts',
    title: 'on a phone › a slide from 20 to 22 sets the setpoint: shown at once, one call once the hand rests',
    kind: 'fails',
    issue: 998,
    project: 'phone-webkit',
  },
  {
    engine: 'webkit',
    file: 'light-colour.spec.ts',
    title: 'the wheel sends the hue and saturation under the pointer when it lifts',
    kind: 'fails',
    issue: 998,
    project: 'phone-webkit',
  },
  {
    engine: 'webkit',
    file: 'light-colour.spec.ts',
    title: 'the wheel sends the hue and saturation under the pointer when it lifts',
    kind: 'fails',
    issue: 998,
    project: 'tablet-webkit',
  },
  {
    engine: 'webkit',
    file: 'arrange-keyboard.spec.ts',
    title:
      'entering, Done and Escape put the focus on the page without scrolling it: the header and the item the person looked at stay where they were',
    kind: 'fails',
    issue: 999,
    project: 'phone-webkit',
  },
  {
    engine: 'webkit',
    file: 'arrange-keyboard.spec.ts',
    title:
      'entering, Done and Escape put the focus on the page without scrolling it: the header and the item the person looked at stay where they were',
    kind: 'fails',
    issue: 999,
    project: 'tablet-webkit',
  },
  {
    engine: 'webkit',
    file: 'arrange-keyboard.spec.ts',
    title: 'a custom page › is added, renamed and deleted with the keyboard, and each is said',
    kind: 'fails',
    issue: 1000,
    project: 'tablet-webkit',
  },
  {
    engine: 'webkit',
    file: 'a11y.spec.ts',
    title: 'the section tabs keyboard pattern › Material rail and bar › the rail on the tablet',
    kind: 'flaky',
    issue: 1001,
    project: 'tablet-webkit',
  },
  {
    engine: 'webkit',
    file: 'device-tile.spec.ts',
    title:
      'it feels like glass: the fill › it eases over the morph duration when the level changes from outside, and is fixed to the finger while sliding',
    kind: 'fails',
    issue: 1002,
    project: 'phone-webkit',
  },
  {
    engine: 'webkit',
    file: 'device-tile.spec.ts',
    title:
      'it feels like glass: the fill › it eases over the morph duration when the level changes from outside, and is fixed to the finger while sliding',
    kind: 'fails',
    issue: 1002,
    project: 'tablet-webkit',
  },
  {
    engine: 'webkit',
    file: 'car.spec.ts',
    title:
      'the page, on a phone › the charger’s sheet takes a tap on the amps and sends its service call, and the tile has no amps to tap',
    kind: 'fails',
    issue: 1003,
    project: 'phone-webkit',
  },
  {
    engine: 'webkit',
    file: 'room-card.spec.ts',
    title: 'Material › dark › has no serious or critical accessibility finding, with a picture',
    kind: 'fails',
    issue: 1004,
    project: 'phone-webkit',
  },
  {
    engine: 'webkit',
    file: 'room-card.spec.ts',
    title: 'Material › dark › has no serious or critical accessibility finding, with a picture',
    kind: 'fails',
    issue: 1004,
    project: 'tablet-webkit',
  },
  {
    engine: 'webkit',
    file: 'room-card.spec.ts',
    title: 'Material › dark › has no serious or critical accessibility finding, without',
    kind: 'fails',
    issue: 1004,
    project: 'tablet-webkit',
  },
  {
    engine: 'webkit',
    file: 'room-card.spec.ts',
    title: 'Material › light › has no serious or critical accessibility finding, with a picture',
    kind: 'fails',
    issue: 1004,
    project: 'tablet-webkit',
  },
  {
    engine: 'webkit',
    file: 'room-card.spec.ts',
    title: 'Material › light › has no serious or critical accessibility finding, without',
    kind: 'fails',
    issue: 1004,
    project: 'tablet-webkit',
  },
  {
    engine: 'webkit',
    file: 'stack-elements.spec.ts',
    title: 'tablet › a thermostat change gives zero mutations in the stack and the header’s people',
    kind: 'fails',
    issue: 1005,
    project: 'tablet-webkit',
  },
  {
    engine: 'webkit',
    file: 'wallpaper-contrast.spec.ts',
    title:
      'over the darkest wallpaper, in dark, with live blur › the device sheets and the Status popup hold 4.5:1 too',
    kind: 'fails',
    issue: 1006,
    project: 'tablet-webkit',
  },
  {
    engine: 'webkit',
    file: 'wallpaper-contrast.spec.ts',
    title:
      'over the darkest wallpaper, in dark, with live blur › the sheets, the popup and the idle clock hold 4.5:1 too',
    kind: 'fails',
    issue: 1006,
    project: 'tablet-webkit',
  },
  {
    engine: 'webkit',
    file: 'wallpaper-contrast.spec.ts',
    title:
      'over the darkest wallpaper, in light, with live blur › with the dock on the side (side-labels) › its pages and its edit mode hold 4.5:1',
    kind: 'fails',
    issue: 1006,
    project: 'tablet-webkit',
  },
  {
    engine: 'webkit',
    file: 'wallpaper-contrast.spec.ts',
    title:
      'over the lightest wallpaper, in dark, with live blur and the transparency at 100 › the device sheets and the Status popup hold 4.5:1 too',
    kind: 'fails',
    issue: 1006,
    project: 'tablet-webkit',
  },
  {
    engine: 'webkit',
    file: 'wallpaper-contrast.spec.ts',
    title:
      'over the lightest wallpaper, in dark, with live blur and the transparency at 100 › the sheets, the popup and the idle clock hold 4.5:1 too',
    kind: 'fails',
    issue: 1006,
    project: 'tablet-webkit',
  },
  {
    engine: 'webkit',
    file: 'wallpaper-contrast.spec.ts',
    title:
      'over the lightest wallpaper, in dark, with live blur › arranging, over a house that has arranged › the library, the menus, the note and the dialogs hold 4.5:1',
    kind: 'flaky',
    issue: 1006,
    project: 'tablet-webkit',
  },
  {
    engine: 'webkit',
    file: 'wallpaper-contrast.spec.ts',
    title:
      'over the lightest wallpaper, in dark, with live blur › the device sheets and the Status popup hold 4.5:1 too',
    kind: 'fails',
    issue: 1006,
    project: 'tablet-webkit',
  },
  {
    engine: 'webkit',
    file: 'wallpaper-contrast.spec.ts',
    title:
      'over the lightest wallpaper, in dark, with live blur › the sheets, the popup and the idle clock hold 4.5:1 too',
    kind: 'fails',
    issue: 1006,
    project: 'tablet-webkit',
  },
  {
    engine: 'webkit',
    file: 'wallpaper-contrast.spec.ts',
    title:
      'over the darkest wallpaper, in dark, with live blur and the transparency at 100 › the sheets, the popup and the idle clock hold 4.5:1 too',
    kind: 'fails',
    issue: 1006,
    project: 'tablet-webkit',
  },
  {
    engine: 'webkit',
    file: 'wallpaper-contrast.spec.ts',
    title:
      'over the darkest wallpaper, in dark, with live blur and the transparency at 100 › the device sheets and the Status popup hold 4.5:1 too',
    kind: 'fails',
    issue: 1006,
    project: 'tablet-webkit',
  },
  {
    engine: 'webkit',
    file: 'wallpaper-contrast.spec.ts',
    title:
      'over the darkest wallpaper, in dark, with light blur › a house that has arranged › every page that can be arranged holds 4.5:1 in edit mode',
    kind: 'flaky',
    issue: 1007,
    project: 'tablet-webkit',
  },
  {
    engine: 'webkit',
    file: 'wallpaper-contrast.spec.ts',
    title:
      'over the darkest wallpaper, in dark, with live blur › a house that has arranged › every page that can be arranged holds 4.5:1 in edit mode',
    kind: 'flaky',
    issue: 1007,
    project: 'tablet-webkit',
  },
  {
    engine: 'webkit',
    file: 'wallpaper-contrast.spec.ts',
    title:
      'over the darkest wallpaper, in dark, with live blur › arranging, over a house that has arranged › the library, the menus, the note and the dialogs hold 4.5:1',
    kind: 'flaky',
    issue: 1007,
    project: 'tablet-webkit',
  },
  {
    engine: 'webkit',
    file: 'wallpaper-contrast.spec.ts',
    title:
      'over the darkest wallpaper, in dark, with live blur › every pane holds 4.5:1 for text and 3:1 for a large figure',
    kind: 'flaky',
    issue: 1007,
    project: 'tablet-webkit',
  },
  {
    engine: 'webkit',
    file: 'wallpaper-contrast.spec.ts',
    title:
      'over the darkest wallpaper, in light, with light blur › a house that has arranged › every page that can be arranged holds 4.5:1 in edit mode',
    kind: 'flaky',
    issue: 1007,
    project: 'tablet-webkit',
  },
  {
    engine: 'webkit',
    file: 'wallpaper-contrast.spec.ts',
    title:
      'over the darkest wallpaper, in light, with live blur and the transparency at 0 › arranging, over a house that has arranged › the library, the menus, the note and the dialogs hold 4.5:1',
    kind: 'flaky',
    issue: 1007,
    project: 'tablet-webkit',
  },
  {
    engine: 'webkit',
    file: 'wallpaper-contrast.spec.ts',
    title:
      'over the darkest wallpaper, in light, with live blur and the transparency at 100 › arranging, over a house that has arranged › the library, the menus, the note and the dialogs hold 4.5:1',
    kind: 'flaky',
    issue: 1007,
    project: 'tablet-webkit',
  },
  {
    engine: 'webkit',
    file: 'wallpaper-contrast.spec.ts',
    title:
      'over the darkest wallpaper, in light, with live blur › a house that has arranged › every page that can be arranged holds 4.5:1 in edit mode',
    kind: 'flaky',
    issue: 1007,
    project: 'tablet-webkit',
  },
  {
    engine: 'webkit',
    file: 'wallpaper-contrast.spec.ts',
    title:
      'over the darkest wallpaper, in light, with live blur › arranging, over a house that has arranged › the library, the menus, the note and the dialogs hold 4.5:1',
    kind: 'flaky',
    issue: 1007,
    project: 'tablet-webkit',
  },
  {
    engine: 'webkit',
    file: 'wallpaper-contrast.spec.ts',
    title:
      'over the darkest wallpaper, in light, with live blur › every pane holds 4.5:1 for text and 3:1 for a large figure',
    kind: 'flaky',
    issue: 1007,
    project: 'tablet-webkit',
  },
  {
    engine: 'webkit',
    file: 'wallpaper-contrast.spec.ts',
    title:
      'over the darkest wallpaper, in light, with off blur › a house that has arranged › every page that can be arranged holds 4.5:1 in edit mode',
    kind: 'flaky',
    issue: 1007,
    project: 'tablet-webkit',
  },
  {
    engine: 'webkit',
    file: 'wallpaper-contrast.spec.ts',
    title:
      'over the lightest wallpaper, in dark, with light blur › a house that has arranged › every page that can be arranged holds 4.5:1 in edit mode',
    kind: 'flaky',
    issue: 1007,
    project: 'tablet-webkit',
  },
  {
    engine: 'webkit',
    file: 'wallpaper-contrast.spec.ts',
    title:
      'over the lightest wallpaper, in dark, with live blur and the transparency at 0 › arranging, over a house that has arranged › the library, the menus, the note and the dialogs hold 4.5:1',
    kind: 'flaky',
    issue: 1007,
    project: 'tablet-webkit',
  },
  {
    engine: 'webkit',
    file: 'wallpaper-contrast.spec.ts',
    title:
      'over the lightest wallpaper, in dark, with live blur and the transparency at 100 › arranging, over a house that has arranged › the library, the menus, the note and the dialogs hold 4.5:1',
    kind: 'flaky',
    issue: 1007,
    project: 'tablet-webkit',
  },
  {
    engine: 'webkit',
    file: 'wallpaper-contrast.spec.ts',
    title:
      'over the lightest wallpaper, in dark, with live blur › a house that has arranged › every page that can be arranged holds 4.5:1 in edit mode',
    kind: 'flaky',
    issue: 1007,
    project: 'tablet-webkit',
  },
  {
    engine: 'webkit',
    file: 'wallpaper-contrast.spec.ts',
    title:
      'over the lightest wallpaper, in dark, with live blur › every pane holds 4.5:1 for text and 3:1 for a large figure',
    kind: 'flaky',
    issue: 1007,
    project: 'tablet-webkit',
  },
  {
    engine: 'webkit',
    file: 'wallpaper-contrast.spec.ts',
    title:
      'over the lightest wallpaper, in dark, with off blur › a house that has arranged › every page that can be arranged holds 4.5:1 in edit mode',
    kind: 'flaky',
    issue: 1007,
    project: 'tablet-webkit',
  },
  {
    engine: 'webkit',
    file: 'wallpaper-contrast.spec.ts',
    title:
      'over the lightest wallpaper, in light, with light blur › a house that has arranged › every page that can be arranged holds 4.5:1 in edit mode',
    kind: 'flaky',
    issue: 1007,
    project: 'tablet-webkit',
  },
  {
    engine: 'webkit',
    file: 'wallpaper-contrast.spec.ts',
    title:
      'over the lightest wallpaper, in light, with live blur and the transparency at 0 › arranging, over a house that has arranged › the library, the menus, the note and the dialogs hold 4.5:1',
    kind: 'flaky',
    issue: 1007,
    project: 'tablet-webkit',
  },
  {
    engine: 'webkit',
    file: 'wallpaper-contrast.spec.ts',
    title:
      'over the lightest wallpaper, in light, with live blur › a house that has arranged › every page that can be arranged holds 4.5:1 in edit mode',
    kind: 'flaky',
    issue: 1007,
    project: 'tablet-webkit',
  },
  {
    engine: 'webkit',
    file: 'wallpaper-contrast.spec.ts',
    title:
      'over the lightest wallpaper, in light, with live blur › arranging, over a house that has arranged › the library, the menus, the note and the dialogs hold 4.5:1',
    kind: 'flaky',
    issue: 1007,
    project: 'tablet-webkit',
  },
  {
    engine: 'webkit',
    file: 'wallpaper-contrast.spec.ts',
    title:
      'over the lightest wallpaper, in light, with live blur › every pane holds 4.5:1 for text and 3:1 for a large figure',
    kind: 'flaky',
    issue: 1007,
    project: 'tablet-webkit',
  },
  {
    engine: 'webkit',
    file: 'wallpaper-contrast.spec.ts',
    title:
      'over the lightest wallpaper, in light, with off blur › a house that has arranged › every page that can be arranged holds 4.5:1 in edit mode',
    kind: 'flaky',
    issue: 1007,
    project: 'tablet-webkit',
  },
  {
    engine: 'webkit',
    file: 'wallpaper-contrast.spec.ts',
    title:
      'over the lightest wallpaper, in light, with live blur and the transparency at 100 › arranging, over a house that has arranged › the library, the menus, the note and the dialogs hold 4.5:1',
    kind: 'flaky',
    issue: 1007,
    project: 'tablet-webkit',
  },
  {
    engine: 'webkit',
    file: 'wallpaper-contrast.spec.ts',
    title:
      'over the darkest wallpaper, in dark, with off blur › a house that has arranged › every page that can be arranged holds 4.5:1 in edit mode',
    kind: 'flaky',
    issue: 1007,
    project: 'tablet-webkit',
  },
  {
    engine: 'webkit',
    file: 'wallpaper-contrast.spec.ts',
    title:
      'over the darkest wallpaper, in dark, with live blur and the transparency at 100 › arranging, over a house that has arranged › the library, the menus, the note and the dialogs hold 4.5:1',
    kind: 'flaky',
    issue: 1007,
    project: 'tablet-webkit',
  },
  {
    engine: 'webkit',
    file: 'device-tile.spec.ts',
    title:
      'it feels like glass: Home’s tiles and cards › a summary tile, a room’s card and a scene pill dip the same amount',
    kind: 'fails',
    issue: 1011,
    project: 'tablet-webkit',
  },
  {
    engine: 'webkit',
    file: 'wallpaper-contrast.spec.ts',
    title:
      'over the lightest wallpaper, in light, with live blur › with the dock on the side (side-labels) › its pages and its edit mode hold 4.5:1',
    kind: 'flaky',
    issue: 1007,
    project: 'tablet-webkit',
  },
  {
    engine: 'webkit',
    file: 'wallpaper-contrast.spec.ts',
    title:
      'over the lightest wallpaper, in dark, with live blur › with the dock on the side (side-labels) › its pages and its edit mode hold 4.5:1',
    kind: 'flaky',
    issue: 1007,
    project: 'tablet-webkit',
  },
  {
    engine: 'webkit',
    file: 'wallpaper-contrast.spec.ts',
    title:
      'over the darkest wallpaper, in dark, with live blur and the transparency at 0 › arranging, over a house that has arranged › the library, the menus, the note and the dialogs hold 4.5:1',
    kind: 'flaky',
    issue: 1007,
    project: 'tablet-webkit',
  },
];

/** the entry that covers this test in this engine on this screen, if there is one */
export const quarantinedFor = (
  list: readonly Quarantined[],
  {browserName, project, file, title}: QuarantineQuery,
): Quarantined | undefined =>
  list.find(
    e =>
      e.engine === browserName &&
      e.file === file &&
      e.title === title &&
      (e.project === undefined || e.project === project),
  );
