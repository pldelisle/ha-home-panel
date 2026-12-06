# Home panel against Apple's guidelines, re-run on v3

Dec 6, 2026 · main at `0d3dcd7` (3.3.0, with Network 1 to 5)

**Bottom line: 77/100, up from 70 on Nov 17.** Most of what the earlier audits asked for is now built: real
confirmation dialogs, Done on live sheets, 44 pt timeline dots, no buttons inside buttons, the greeting only on Home, a
theme that follows the device, and no uppercase labels. Glass on cards is now a deliberate v3 choice, so the first item of
both earlier audits is obsolete rather than open. What holds the score back now:

- some secondary text on tinted glass tiles sits just under 4.5:1, and the people avatars' initials are at 1.8:1;
- status capsules ("Locked", "Doors closed", "4 on") still look like the buttons next to them;
- the dock is 13 icons with no names on the tablet, and 4 icons plus More on the phone;
- nine kinds of controls are still under 44 pt.

## How it was checked

- **Measurements.** Every tab of the test house (12 on the tablet; 4 plus the 8 behind More on the phone), plus Settings,
  the Status popup, a light sheet and a Climate room sheet on both, and More, a Car sheet, the Media sheet and an
  automation flow on the phone. 1180×820 tablet and 393×852 phone, light and dark: 72 views. A Playwright script walked
  every shadow root and listed each control (size, accessible name, a `::before` hit area), buttons inside buttons,
  elements that only show a pointer, glass surfaces outside navigation, uppercase text, text under 11 px, and text colour
  against its background.
- **Contrast on glass.** On glass the background is the wallpaper seen through blur, which the DOM can't tell. For the
  1,800 text runs on glass, the background was sampled from the screenshot pixels around the text (the darker or lighter
  quarter, whichever is closer to the text colour) and scored with the WCAG formula. These are tagged 🟡: a sample near an
  icon or an image can read low.
- **Code.** Where a screenshot raised a question (confirmations, theme rule, Reduce Transparency), the source was read.
- **Data.** The test house uses made-up data: the sine-wave charts, the empty "This charge" and the 37% rings are the
  house, not the panel.
- **Tags.** 🟢 measured, 🟡 measured from pixels or seen on screenshots and worth a check on the wall tablet, 🔴 judgement.

## Scorecard

| Area                  | Nov 17     | Now        | Why                                                                                                                                                                          |
| --------------------- | ---------- | ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Visual design         | 12/20      | 13/20      | Glass on content by choice, with Reduce Transparency and Increase Contrast honoured. A few secondary lines on tinted tiles under 4.5:1. Car and Climate repeat a value.      |
| Navigation and layout | 14/20      | 14/20      | Greeting and Who's home no longer repeat. The dock lost its names (13 icons on the tablet), and More is still a sheet.                                                       |
| Accessibility         | 21/30      | 25/30      | Every control named (one scroll region aside), no nested controls, nothing under 28 pt. Nine kinds of controls under 44 pt, avatar initials at 1.8:1, month labels at 10 px. |
| Interaction           | 12/20      | 16/20      | Native confirmation dialogs, Done on live sheets, charge limit shown as a marker. Status capsules still look tappable; one bare switch in a tile.                            |
| Platform features     | 6/10       | 9/10       | Automatic follows the device; Reduce Transparency (31 stylesheets), Reduce Motion and Increase Contrast respected; text size follows the device.                             |
| **Total**             | **70/100** | **77/100** |                                                                                                                                                                              |

## The Nov 7 list, item by item

| \#  | Nov 7 finding                            | Now               | What the re-run shows                                                                                                                                                                                                      |
| --- | ---------------------------------------- | ----------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Glass only on navigation and controls    | **Obsolete (v3)** | v3 chose glass on cards and tiles (Nov 30). 80 glass surfaces in content across the phone views, 102 on the tablet 🟢. The cost that remains is contrast on tinted tiles (new finding 1).                                  |
| 2   | Done instead of × on live-change sheets  | **Fixed**         | The light sheet and Settings close with Done. More keeps ×, which is right: it changes nothing 🟢.                                                                                                                         |
| 3   | More as a tab pane                       | Open              | The phone's fifth dock button still opens a sheet with a grabber and × 🟢.                                                                                                                                                 |
| 4   | Phone greeting only on Home              | **Fixed**         | Lights, Climate and Car open on their own title row with the menu and Settings 🟢.                                                                                                                                         |
| 5   | Settings as a grouped list               | Mostly fixed      | Rows with an icon, a name and the value under it (Appearance · Light, Text size · Auto). Left: Sleep now and Design as two half-width tiles on the phone, Design as a bare icon button beside Appearance on the tablet 🟢. |
| 6   | Theme Automatic follows the system       | **Fixed**         | `auto` is the device's scheme; following the sun is its own choice (`src/shell/appearance-rules.ts`) 🟢.                                                                                                                   |
| 7   | Tap-again confirmations become alerts    | **Fixed**         | `<hp-dialog>`, a native modal dialog with Cancel and a named action, used by the car actions and Climate's controls 🟢.                                                                                                    |
| 8   | Read-only Charge limit segmented control | **Fixed**         | The limit is a marker on the battery bar ("Limit 90%") and "→ 90% limit" in Status. On the phone the marker has no "Limit 90%" label 🟡.                                                                                   |
| 9   | Timeline dot hit area 28 → 44            | **Fixed**         | Every dot is a 44×44 button 🟢.                                                                                                                                                                                            |
| 10  | Colour-only toggles                      | Not re-measured   | The light chips are gone; departure days were not on screen in this run.                                                                                                                                                   |
| 11  | One D/W/M/Y period vocabulary            | Partly            | Climate says Day · Week · Month · Year; Energy says Now · Today · Week · Month 🟢.                                                                                                                                         |
| 12  | iPad Home date and Who's home duplicated | **Fixed**         | The date shows once under the greeting, and Who's home is the avatars only (#977) 🟢.                                                                                                                                      |
| 13  | Validation toasts and TV error           | Not re-measured   | No failing command was simulated in this run.                                                                                                                                                                              |
| 14  | Colour-only energy legends               | Partly            | The Today rings have a legend with names and shares. The stacked bars under Energy used have no legend on the card 🟡.                                                                                                     |
| 15  | Uppercase labels                         | **Fixed**         | No uppercase text in any of the 72 views 🟢.                                                                                                                                                                               |

## The Nov 17 list, item by item

| \#  | Nov 17 finding                                        | Now               | What the re-run shows                                                                                                                                                                                |
| --- | ----------------------------------------------------- | ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Glass in the content layer                            | **Obsolete (v3)** | Same as Nov 7 item 1.                                                                                                                                                                                |
| 2   | Now playing card and phone weather card not reachable | **Fixed**         | The stack card has a named button (`.scgo`); the weather card's button reads "Weather: 4.2°, mainly sunny. Opens the forecast" 🟢.                                                                   |
| 3   | Buttons inside buttons                                | **Fixed**         | None in 72 views 🟢.                                                                                                                                                                                 |
| 4   | Static capsules look like buttons                     | Open              | Car: "Locked" in the header and again on the hero with "Charging"; Status: "Car locked", "Doors closed"; Lights header: "4 on" and "Adaptive everywhere" beside the "All off" button, same shape 🟢. |
| 5   | Boxed chevron                                         | **Fixed**         | A plain chevron on Home tiles. It is `fg3` at 2.7:1 on the light tiles, fine for a glyph but worth one step darker 🟡.                                                                               |
| 6   | Tap hints in words                                    | Mostly fixed      | The Today line now explains what the dots mean, not that they're tappable. "Tap for the day and the night" is left on the Morning brief card 🟢.                                                     |
| 7   | Switches outside list rows                            | Open              | The Charger tile has a bare switch (named "Lock charger" only for VoiceOver) beside the amps control 🟢.                                                                                             |
| 8   | Tap-again confirmations                               | **Fixed**         | See Nov 7 item 7.                                                                                                                                                                                    |
| 9   | Dots and chips under 44                               | **Fixed**         | Dots 44×44, automation rows 44 tall 🟢.                                                                                                                                                              |
| 10  | Colour-only departure days                            | Not re-measured   | See Nov 7 item 10.                                                                                                                                                                                   |
| 11  | Repeated content                                      | Partly            | Greeting and Who's home fixed. Car still says "Car" twice (title and hero) and "Locked" two or three times 🟢.                                                                                       |
| 12  | Dark error toast at 2.8:1                             | Not re-measured   | No failing command was simulated.                                                                                                                                                                    |

## New findings on v3

| \#  | Where                                                                                                                                                                                                            | What departs from Apple's guidelines                                                                                                                             | Suggested change                                                                                                                                                     | Effort |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ |
| 1   | Secondary line on Climate and Lights tiles ("20.8° now · Heating · 1.2 kW", "Lights · Kitchen"): 3.9 to 4.4:1, light and dark. Dark Climate "21°" in orange 2.95:1; Security "Closed" on its blue tile 2.66:1 🟡 | Accessibility: 4.5:1 for text under 18 pt, 3:1 for large text. Glass makes the background vary with the wallpaper, so the margin has to be larger, not smaller.  | One step darker (light) or lighter (dark) for secondary text on tinted tiles, or a slightly denser tile fill behind text. Check with the pixel sampler, not the DOM. | S      |
| 2   | People avatars in the tablet header: white initials on peach `#EABA89`, 1.77:1 🟢                                                                                                                                | Accessibility: 4.5:1.                                                                                                                                            | Dark initials on the light avatar colours, or darker avatar fills.                                                                                                   | S      |
| 3   | Dock: 13 icon-only tabs on the tablet; 4 icons plus More on the phone 🔴                                                                                                                                         | Tab bars: each tab has a title; icons alone are harder to learn. On iPad, a sidebar holds a longer list of sections. The panel already has a `side-labels` dock. | Names under the phone's five icons. On the tablet, consider `side-labels` as the default, or names on the bottom dock when it fits.                                  | S to M |
| 4   | Under 44 pt: phone light toggles 40×40, phone Security quick actions 36×36 (tablet 44×40), Lights "All off" 63×36, charger amps 38 wide, volume knob 28×28 🟢                                                    | Buttons: a hit region of at least 44×44 pt.                                                                                                                      | 44 pt hit areas (padding or a `::before`), without changing the drawn size.                                                                                          | S      |
| 5   | Climate room tiles: the current temperature is the smallest line, while the setpoint shows twice (in the stepper and again as the big number) 🔴                                                                 | Layout and hierarchy: the most important value is the most prominent, once.                                                                                      | The big number is the room's temperature; the setpoint stays only in the stepper.                                                                                    | S to M |
| 6   | Review: month strip labels 10 px (13 per view); clock "am" 9.9 px 🟢                                                                                                                                             | Typography: 11 pt is the smallest size on iOS.                                                                                                                   | 11 px for the month letters; the clock suffix can stay decorative if it is `aria-hidden`.                                                                            | S      |
| 7   | Phone header chips scroll and clip ("checked 1…" on Car) 🟡                                                                                                                                                      | Layout: content that's cut off without an affordance reads as a bug.                                                                                             | Fewer chips on the phone, or a fade at the edge.                                                                                                                     | S      |
| 8   | Network tiles: large tiles with a small count in one corner (tab still being built) 🔴                                                                                                                           | Layout: size follows importance.                                                                                                                                 | Smaller tiles for Wi-Fi networks and access points, as the Network tickets settle.                                                                                   | S      |
| 9   | Review header: the chip strip is focusable with no name 🟢                                                                                                                                                       | Accessibility: every focusable element has a name.                                                                                                               | An `aria-label` on the scroll region, or drop its `tabindex`.                                                                                                        | S      |

## What to do next, in order

1. Contrast on tinted tiles and the avatar initials (new 1 and 2). Small, and the only measured contrast failures left.
2. One rule for capsules: a filled capsule is a button, status is text with a dot (Nov 17 item 4, still open).
3. Names on the dock (new 3).
4. 44 pt hit areas on the five controls in new 4.
5. The Charger tile's switch becomes a labelled row in its sheet or a toggle button (Nov 17 item 7).
6. More as a page instead of a sheet (Nov 7 item 3).
7. One period vocabulary across Energy and Climate (Nov 7 item 11).
8. Climate tile hierarchy (new 5).

## Sources

Apple Human Interface Guidelines: [Materials](https://developer.apple.com/design/human-interface-guidelines/materials),
[Buttons](https://developer.apple.com/design/human-interface-guidelines/buttons),
[Toggles](https://developer.apple.com/design/human-interface-guidelines/toggles),
[Tab bars](https://developer.apple.com/design/human-interface-guidelines/tab-bars),
[Layout](https://developer.apple.com/design/human-interface-guidelines/layout),
[Typography](https://developer.apple.com/design/human-interface-guidelines/typography),
[Accessibility](https://developer.apple.com/design/human-interface-guidelines/accessibility),
[Sheets](https://developer.apple.com/design/human-interface-guidelines/sheets). Earlier audits:
[apple-hig-audit-2026-11-07.md](apple-hig-audit-2026-11-07.md),
[apple-hig-audit-2026-11-17.md](apple-hig-audit-2026-11-17.md),
[apple-hig-audit-tabs-2026-11-17.md](apple-hig-audit-tabs-2026-11-17.md).
