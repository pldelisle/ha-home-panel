# 0079: House settings saves as you go and says what is in force

Status: accepted (2026-12-09)

## Context

House settings (spec 42, ADR 0054, ADR 0055) held a draft per section with Save and Cancel, asked before leaving a section with a change, and showed a house whose options are in `configuration.yaml` read-only until an admin pressed Import and edit here. An audit of the sheet as a person meets it found that this read as broken:

- Under a YAML block every control was greyed, so nothing on the sheet answered a tap until the banner's button was found.
- A control drew what the config _wrote_, not what the panel _does_: a switch whose option is on by default was drawn off, a choice had no option selected, a number or a time was an empty box, and the hundred sensor fields were blank even where the panel finds the sensor by itself.
- Save sat under the last field of a long section, and another section with a change asked a question.
- The first person unchecked in People left the wrong box checked (the rows were keyed by their place).
- Escape in a sensor's box emptied it (the combobox pattern), which with a save would have lost the sensor to the key that closes the sheet.

The owner asked for the two columns of a settings app, a simpler screen, and for every setting to work.

## Decision

- **A change is saved as it is made.** There is no Save, no Cancel and no question: the draft is the whole config, and it is written after half a second without a change (`SAVE_AFTER_MS`), on the way to another section, and when the sheet closes. One save runs at a time, and a change made during one is saved after it. Pattern: auto-save with a quiet time (Cooper, _About Face_, "Eliminating Save").
- **A new mistake holds the save.** A draft with a problem the saved options did not have is not written; its field is marked and the sheet says "Not saved: fix what is marked". Problems the saved options already had do not hold another field's change.
- **The optimistic lock stays** (Fowler, "Optimistic Offline Lock"): the key is read before each write. When it changed, the sheet takes what is there, says so, and the admin makes the change again; nothing is written over.
- **A YAML block is edited like any other source.** The sheet starts from the block as the panel reads it (pruned of what `checkConfig` reports and of Home Assistant's own key), and the first change saves all of it. One source at a time still holds (ADR 0054): from that save on the saved options are in force. Import and its dialog are gone.
- **Every control says what is in force.** `inForce` (`src/core/config-in-force.ts`) reads the resolved config, the one place a default is decided, and the form model carries it beside the value the draft holds: a switch is drawn on, the menu is on its option, a box shows it as its placeholder (a time, which has no placeholder, shows it dimmed), and a sensor found by itself is named in its box. What is in force is never written: only a change is.
- **The layout is a settings app's** (HIG, Settings): a list of sections with icons, a page of cards whose rows have the label and its line at the start and the control at the end. Sensors and devices is a page per subject, each row of the list saying how many of its sensors are in use. A phone shows the list, then the page with Back, instead of a select. A choice is a native pop-up menu; a choice of one option is a switch.
- **Advanced** is the list's last entry: where the options are kept, Copy as YAML and Return to YAML (the banner and its menu are gone).
- **Escape with a picker's list shut is the sheet's.** The entity picker no longer clears its box on Escape; its own button does.

## Consequences

- A change reaches every screen within a second, and a mistaken tap does too: there is no undo beyond making the change back. Return to YAML still restores a house that kept its block.
- An admin who opens the sheet on a YAML house and changes one switch has moved the house to saved options. Advanced says so, and that the block may be deleted.
- `takeSection` and `sectionChanged` are gone with the per-section draft.
- The kit's `<hp-field>` draws a row, not a stacked field, everywhere it is used.

Rejected:

- **One Save for the whole sheet**: still a button to find, and still a question on Close.
- **Writing the defaults into the config so the controls show them**: the saved options would freeze today's defaults, and a sensor found by itself would stop following a renamed entity.
- **Merging the YAML block with the saved options**: ADR 0054's reasons stand.
