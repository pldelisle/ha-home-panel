# Parity with Origami (2026-12-09)

Is the panel at feature parity with [Origami](https://github.com/hazymorning/origami), the Home Assistant dashboard its palette and several ideas come from?

**Short answer: yes for everything the house uses today, with a few small gaps.** Origami is still at its 3.1 release ("Tuck & Lock", 2026-12-05), the same version [origami-ideas-2026-12-07.md](origami-ideas-2026-12-07.md) read. All seven ideas taken from it then (specs 48 to 52) are on `main`, and spec 53 added the speaker player and the TV remote. What is left is a handful of extras inside Origami's pop-ups, listed below.

**Method.** Origami's README, changelog and the README of every part under `dashboard/` were read on 2026-12-09 and compared with the panel's `main` at 3.9.0. Origami is under the GNU AGPL 3.0 and the panel is MIT: this note describes ideas in the panel's own words and copies nothing.

## Part by part

| Origami part                                                                  | In the panel                                                                  | Status                                                 |
| ----------------------------------------------------------------------------- | ----------------------------------------------------------------------------- | ------------------------------------------------------ |
| Greeting with the next event and notifications                                | Greeting, idle clock, morning brief, Live Activity pill, header Status checks | Have                                                   |
| Animated weather, next days on a tap                                          | Weather hero, animated wallpapers, forecast, radar, sun and moon sheets       | Have (more)                                            |
| Favourites that appear while needed                                           | Smart stack and Live Activity pill                                            | Have                                                   |
| Room cards with a playing note or TV glyph                                    | Room cards, spec 52                                                           | Have                                                   |
| Climate table of every room                                                   | Climate room list with live marks, spec 48                                    | Have                                                   |
| Navigation bar with now playing                                               | Dock with hold menus (spec 50), now playing                                   | Have                                                   |
| Menu that hides Home Assistant's header                                       | The panel is its own page with its own header                                 | Have                                                   |
| Room pop-up: speaker, TV, lamps, scenes, temperature graph, thermostat, plugs | Room views with headings (ADR 0075), sheets with history                      | Have                                                   |
| Climate pop-up: how the home feels, open windows while heating, last day      | Climate at a glance, spec 48                                                  | Have                                                   |
| Lights pop-up with one key for the time of day                                | One lights key, spec 51                                                       | Have                                                   |
| Music pop-up: one player for every speaker, groups, group volume, sources     | Speaker player, spec 53                                                       | Have                                                   |
| TV remote                                                                     | TV remote sheet, spec 53                                                      | Have                                                   |
| Fan pop-up: speed, presets, oscillation, direction                            | Fan sheet                                                                     | Have, **without the off timer**                        |
| Favourites list: timers, calendar, shopping list, people home                 | Timer, calendar, to-do and people tiles                                       | Have                                                   |
| Server pop-up: repairs, updates, backups                                      | Home Assistant health in Status checks, spec 49                               | Have                                                   |
| Server pop-up: processor, memory and disk graph                               | None                                                                          | Left out on purpose (about the machine, not the house) |
| Vacuum pop-up: start, pause, dock, suction, battery                           | Vacuum sheet                                                                  | Have                                                   |
| Vacuum pop-up: clean one room, the room it is in, map, parts to replace, bin  | None (spec 31 put maps and rooms out of scope)                                | **Gap**                                                |
| Install from the Home Assistant Marketplace (HACS)                            | Epic #725, last step #744 open                                                | **Gap (in progress)**                                  |

## What the panel does not have yet, best first

1. **A room's "Everything off".** One key at the top of a room view that turns off its lights, speakers, TV and plugs, and rests while everything is already off. Today the panel has All off for the whole house's lights only.
2. **A fan off timer.** "Off in 1 h, 3 h, 5 h" in the fan sheet. Origami needs a timer helper and an automation for it; the panel could use a timer helper the household picks, or skip the fan sheet entirely where no fan exists.
3. **Clean one room with the vacuum.** Home Assistant 2026.3 maps a vacuum's segments to areas, so the vacuum sheet could offer a key per room, mark the room it is cleaning and list the parts due (brushes, filter) with their reset buttons. Only worth it in a house with a robot vacuum.
4. **Announcements on a speaker.** A few chips in a room view that say a short message through `tts.speak` ("Dinner's ready"). Needs a text-to-speech engine.
5. **A switch for a motion automation.** In a room view, turn off the automation that lights the room on motion when it is in the way.
6. **A plug's energy per day.** A bar per day for the last week under a plug that measures energy. Today a plug tile shows its power now.
7. **"Up next" with a picture.** A card that shows an entity's picture, such as tonight's dinner from a meal planner.

Items 1 and 2 are small and fit any house. Items 3 to 7 depend on devices or integrations a house may not have, so each would be an option that hides itself when the entities are missing.

## Where the panel goes further

Energy and the Hydro-Québec bill, the car, the Review tab, Air purifiers, Security and cameras, doors and locks, Automations, the Ask sheet, arranging pages, the wall-tablet mode with its idle clock, French, and every tile's history sheet. Origami has none of these as parts.
