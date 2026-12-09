# Ideas from Origami (2026-12-07)

What the panel can still learn from [Origami](https://github.com/hazymorning/origami), the Home Assistant dashboard whose colour palette the panel has used from the start, and which of those ideas the panel takes.

**Method.** A read of the Origami repository at its 3.1 release ("Tuck & Lock", 2026-12-05): the README, every part's README under `dashboard/`, the module reference and the changelog. Each idea was then checked against the panel's `main` (3.3.x): its features, `docs/design.md` and the specs. Ideas the panel already has are listed at the end, not proposed.

**Licence.** Origami is under the **GNU AGPL 3.0**. The panel is MIT. Nothing is copied: no YAML, CSS, template, picture or wording. Each idea below is described in the panel's own words and built from the panel's own parts. Only the palette credit in the README stays, as today.

**What Origami is.** A phone-first dashboard of Bubble Card pop-ups and YAML modules, set up part by part next to helpers and scripts in Home Assistant. It has a greeting with notifications, an animated weather card, favourites that appear only while needed, room cards, a climate table, a bottom navigation bar, and pop-ups for each room, the climate, the lights, music, the TV, a fan, a vacuum and the server.

## The ideas, best first

| #   | Idea                                  | What it does in the panel                                                                                                                                                                                                                                                                                    | Where                 | Spec |
| --- | ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------- | ---- |
| 1   | **Climate in one line**               | A line at the top of Climate that names the room needing attention most ("Bedroom is humid, 64 %"), judged against comfort ranges (19 to 25 °C, 35 to 60 %) the household can change. When nothing stands out it says the house is comfortable. Today's notes compare a room only with its own last 30 days. | Climate bar           | 48   |
| 2   | **A door open while heating**         | "Front door open 12 min while the heat runs", or "Last door closed 3 min ago". Built from the door and window sensors the panel already reads, and the thermostats' `hvac_action`.                                                                                                                           | Climate bar           | 48   |
| 3   | **Live marks on the rooms**           | The warmest, coldest, most humid and driest room marked in Climate's room list, with each room's dew point and a thermostat battery at 20 % or less. Today this ranking exists only in the Review.                                                                                                           | Climate rooms         | 48   |
| 4   | **Home Assistant's own health**       | Repairs waiting, updates to install, and a backup that is overdue, as items of the header's Status checks. About Home Assistant itself only.                                                                                                                                                                 | Status checks         | 49   |
| 5   | **Press and hold a dock icon**        | Holding a dock icon offers that page's quickest action: Lights offers All off and the scenes, Media plays or pauses what is playing. A tap still opens the page.                                                                                                                                             | Dock                  | 50   |
| 6   | **One lights key**                    | When every light is off, the Lights bar's key turns the lights back on in their adaptive look (or the scene the household names for the time of day); once one is on, it turns them all off. Scene tiles show their colours and mark the one used last. It never fights Adaptive Lighting.                   | Lights bar and scenes | 51   |
| 7   | **What is playing, on the room card** | A room card shows a small music note while a speaker in that room plays, and a TV glyph while its TV is on.                                                                                                                                                                                                  | Room cards            | 52   |

Idea 4 is spec 49 ([docs/specs/49-home-assistant-health.md](specs/49-home-assistant-health.md), #1040).

### Notes on each

1. **Comfort ranges are not anomalies.** The anomaly notes (spec 37) say "warmer than usual for this room". The headline says "too humid for comfort". Both can show; the headline wins the bar's first line. The ranges are options with defaults, in °C and in °F.
2. **Doors, not windows only.** A townhouse may have no window contacts but has door sensors. Any `binary_sensor` of class `door`, `window` or `opening` in a room counts. "While heating" means a thermostat or heat pump in the same room, or in the house when the opening has no room, reports `hvac_action: heating`. "Too long" has a default per season and is an option.
3. **Marks, not a new table.** Origami adds a sideways-scrolling table of every room. The panel already lists every room on Climate; it gains four small marks and two figures instead of a second list.
4. **Status checks, not a new page.** Home Assistant exposes repairs (`repairs/list_issues`), `update.*` entities and the backup integration's sensors. They join the checks that already open from the header. Nothing about other servers on the network.
5. **The tap stays the tap.** A hold opens a small menu at the icon, like the long press on an iPhone's Home Screen. Its items are the page's own commands, so nothing new can be switched from the dock that cannot already be switched from the page.
6. **Adaptive Lighting decides the look.** With Adaptive Lighting, "on" means `light.turn_on` with no brightness or colour, so Adaptive Lighting sets both and keeps adapting. A scene for the time of day is used only when the household names one and the room has no Adaptive Lighting, because a scene sets brightness and colour and would take a light out of adaptation.
7. **A glyph, not a player.** The room card keeps its layout; the glyph sits where the card's corner icon is today. The Media page still owns the player.

## What the panel already has (not proposed)

- **Favourites that appear only while needed** (timers, a washer, a vacuum): the Live Activity pill and the smart stack.
- **"Everything off" that rests while everything is off**: the Lights bar's All off pill is drawn only while a light is on.
- **Heating behind the temperature graph**: Climate's history draws heating steps and kWh.
- **Room pop-ups**: every tile and room card opens a sheet with its history.
- **A greeting with the next event**: the idle clock, the morning brief and the home sentence.
- **Hiding Home Assistant's header**: the panel is its own sidebar page and draws its own header.

## Left out on purpose

- **The animated weather landscape** comes from a separate Origami Weather project; the panel's animated wallpapers and weather hero fill that role.
- **A fan sleep timer and a TV remote pad** need helpers and devices most houses with this panel do not have; they can come back as their own ideas.
- **A server pop-up with processor, memory and disk** would be about the machine, not the house, and is left to Home Assistant's own pages.
