# Controls, before and after

The controls of the panel were redrawn as one family in spec 43, "Controls that feel like the glass" (tickets Controls 1 to 14, #768 to #782 and #828). These are the same screens of the made-up test house, drawn before the first of them
and now, on the Liquid Glass look, so that each change can be seen in a pair. The values and the rules are in [design.md](design.md), "Controls".

**How they were made.** The "before" renders are the build of the commit just before Controls 1 merged (`fa8dd835`, "The tracer: edit mode on Home", #781); the "after" renders are the build of `main` at Controls 14 (`0cf5482d`).
Both are the panel in Chromium against the end-to-end house (`test/e2e/harness.html`, the full house, the afternoon of its fixed clock), at a device scale of 2, with Reduce Motion on so that nothing is caught mid-move, cropped to the control or the sheet and
reduced to 256 colours with dithering to keep the files small (a smooth gradient, the colour pill of the light sheet for one, shows some banding that the real screen does not). Chromium's headless
renderer bends and blurs what is behind a sheet less than a browser with a GPU does, so the sheets show more of the screen behind them than a device would. A thermostat tile and its sheet did not exist as they are now before Controls 13 and 14: the "before" is the tile and the sheet that took their place.
The pictures are not test baselines; the `visual` project's own baselines are separate, and are re-recorded at 3.0.0.

## The light sheet

The Office light: two tall pills and the switch rows. After: the pills are wells with a glass fill and the shared knob, the switches are the well and fill, the Done button is glass.

|               | Before                                                                                                | After                                                                                               |
| ------------- | ----------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| Tablet, light | ![the light sheet before, tablet, light](images/controls-2026-12/light-sheet-tablet-light-before.png) | ![the light sheet after, tablet, light](images/controls-2026-12/light-sheet-tablet-light-after.png) |
| Tablet, dark  | ![the light sheet before, tablet, dark](images/controls-2026-12/light-sheet-tablet-dark-before.png)   | ![the light sheet after, tablet, dark](images/controls-2026-12/light-sheet-tablet-dark-after.png)   |
| Phone, dark   | ![the light sheet before, phone, dark](images/controls-2026-12/light-sheet-phone-dark-before.png)     | ![the light sheet after, phone, dark](images/controls-2026-12/light-sheet-phone-dark-after.png)     |

## Climate

Tablet: the Home climate pane with the gauge and the controls of the selected item. Phone: the grid of tiles. After: the dial and the steppers wear the heat and cool tones, the modes are a segmented control, the tiles say the setpoint.

|               | Before                                                                                            | After                                                                                           |
| ------------- | ------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| Tablet, light | ![the Climate tab before, tablet, light](images/controls-2026-12/climate-tablet-light-before.png) | ![the Climate tab after, tablet, light](images/controls-2026-12/climate-tablet-light-after.png) |
| Tablet, dark  | ![the Climate tab before, tablet, dark](images/controls-2026-12/climate-tablet-dark-before.png)   | ![the Climate tab after, tablet, dark](images/controls-2026-12/climate-tablet-dark-after.png)   |
| Phone, dark   | ![the Climate tab before, phone, dark](images/controls-2026-12/climate-phone-dark-before.png)     | ![the Climate tab after, phone, dark](images/controls-2026-12/climate-phone-dark-after.png)     |

## The thermostat tile

Controls 13: the large figure is the target, the small line the reading and the status, the fill is the setpoint, and a slide sets it (a tablet tile big enough also has a stepper). Before: the tile that said the room's temperature.

|               | Before                                                                                                      | After                                                                                                     |
| ------------- | ----------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| Tablet, light | ![a thermostat tile before, tablet, light](images/controls-2026-12/thermostat-tile-tablet-light-before.png) | ![a thermostat tile after, tablet, light](images/controls-2026-12/thermostat-tile-tablet-light-after.png) |
| Tablet, dark  | ![a thermostat tile before, tablet, dark](images/controls-2026-12/thermostat-tile-tablet-dark-before.png)   | ![a thermostat tile after, tablet, dark](images/controls-2026-12/thermostat-tile-tablet-dark-after.png)   |
| Phone, dark   | ![a thermostat tile before, phone, dark](images/controls-2026-12/thermostat-tile-phone-dark-before.png)     | ![a thermostat tile after, phone, dark](images/controls-2026-12/thermostat-tile-phone-dark-after.png)     |

## The thermostat sheet

Controls 14: the sheet fills the screen, the dial comes first and the history below, a grabber on top closes it. Before: the centred sheet.

|               | Before                                                                                                        | After                                                                                                       |
| ------------- | ------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| Tablet, light | ![a thermostat sheet before, tablet, light](images/controls-2026-12/thermostat-sheet-tablet-light-before.png) | ![a thermostat sheet after, tablet, light](images/controls-2026-12/thermostat-sheet-tablet-light-after.png) |
| Tablet, dark  | ![a thermostat sheet before, tablet, dark](images/controls-2026-12/thermostat-sheet-tablet-dark-before.png)   | ![a thermostat sheet after, tablet, dark](images/controls-2026-12/thermostat-sheet-tablet-dark-after.png)   |
| Phone, dark   | ![a thermostat sheet before, phone, dark](images/controls-2026-12/thermostat-sheet-phone-dark-before.png)     | ![a thermostat sheet after, phone, dark](images/controls-2026-12/thermostat-sheet-phone-dark-after.png)     |

## Car

The summary, the actions row, the charger (amps as a segmented control, the lock as a switch row) and the rows that open sheets.

|               | Before                                                                                    | After                                                                                   |
| ------------- | ----------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| Tablet, light | ![the Car tab before, tablet, light](images/controls-2026-12/car-tablet-light-before.png) | ![the Car tab after, tablet, light](images/controls-2026-12/car-tablet-light-after.png) |
| Tablet, dark  | ![the Car tab before, tablet, dark](images/controls-2026-12/car-tablet-dark-before.png)   | ![the Car tab after, tablet, dark](images/controls-2026-12/car-tablet-dark-after.png)   |
| Phone, dark   | ![the Car tab before, phone, dark](images/controls-2026-12/car-phone-dark-before.png)     | ![the Car tab after, phone, dark](images/controls-2026-12/car-phone-dark-after.png)     |

## Media

The television's keys and power button, the speaker pod with `<hp-slider>` between the round minus and plus buttons.

|               | Before                                                                                        | After                                                                                       |
| ------------- | --------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| Tablet, light | ![the Media tab before, tablet, light](images/controls-2026-12/media-tablet-light-before.png) | ![the Media tab after, tablet, light](images/controls-2026-12/media-tablet-light-after.png) |
| Tablet, dark  | ![the Media tab before, tablet, dark](images/controls-2026-12/media-tablet-dark-before.png)   | ![the Media tab after, tablet, dark](images/controls-2026-12/media-tablet-dark-after.png)   |
| Phone, dark   | ![the Media tab before, phone, dark](images/controls-2026-12/media-phone-dark-before.png)     | ![the Media tab after, phone, dark](images/controls-2026-12/media-phone-dark-after.png)     |

## A cover sheet

A blind with a position and a tilt: glass action buttons and two `<hp-slider>`s with ticks.

|               | Before                                                                                              | After                                                                                             |
| ------------- | --------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| Tablet, light | ![a cover sheet before, tablet, light](images/controls-2026-12/cover-sheet-tablet-light-before.png) | ![a cover sheet after, tablet, light](images/controls-2026-12/cover-sheet-tablet-light-after.png) |
| Tablet, dark  | ![a cover sheet before, tablet, dark](images/controls-2026-12/cover-sheet-tablet-dark-before.png)   | ![a cover sheet after, tablet, dark](images/controls-2026-12/cover-sheet-tablet-dark-after.png)   |
| Phone, dark   | ![a cover sheet before, phone, dark](images/controls-2026-12/cover-sheet-phone-dark-before.png)     | ![a cover sheet after, phone, dark](images/controls-2026-12/cover-sheet-phone-dark-after.png)     |

## A segmented control

The Air tab's mode group (Automagic, Manual) under the room's readings: a well with one raised glass thumb that slides to the choice.

|               | Before                                                                                                          | After                                                                                                         |
| ------------- | --------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| Tablet, light | ![a segmented control before, tablet, light](images/controls-2026-12/segmented-control-tablet-light-before.png) | ![a segmented control after, tablet, light](images/controls-2026-12/segmented-control-tablet-light-after.png) |
| Tablet, dark  | ![a segmented control before, tablet, dark](images/controls-2026-12/segmented-control-tablet-dark-before.png)   | ![a segmented control after, tablet, dark](images/controls-2026-12/segmented-control-tablet-dark-after.png)   |
| Phone, dark   | ![a segmented control before, phone, dark](images/controls-2026-12/segmented-control-phone-dark-before.png)     | ![a segmented control after, phone, dark](images/controls-2026-12/segmented-control-phone-dark-after.png)     |

## A switch row

The bedroom fan's sheet: a switch row (Oscillation) and a speed slider. After: the switch is a well that fills with the tone, with the shared knob.

|               | Before                                                                                            | After                                                                                           |
| ------------- | ------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| Tablet, light | ![a switch row before, tablet, light](images/controls-2026-12/switch-row-tablet-light-before.png) | ![a switch row after, tablet, light](images/controls-2026-12/switch-row-tablet-light-after.png) |
| Tablet, dark  | ![a switch row before, tablet, dark](images/controls-2026-12/switch-row-tablet-dark-before.png)   | ![a switch row after, tablet, dark](images/controls-2026-12/switch-row-tablet-dark-after.png)   |
| Phone, dark   | ![a switch row before, phone, dark](images/controls-2026-12/switch-row-phone-dark-before.png)     | ![a switch row after, phone, dark](images/controls-2026-12/switch-row-phone-dark-after.png)     |
