# Home panel for Home Assistant

A dashboard for a tablet on the wall and for your phone, installed as its own page in the Home Assistant sidebar.
It covers energy, climate, lights, weather, the car, air quality, media, security and a timeline of your automations.
It follows your device between a light and a dark theme, has a frosted-glass look over your own house picture (or the animated wallpapers when there is none), a tile for every device, a card for every room, a floating dock to move around, and speaks French
to users whose Home Assistant profile is in French.

![Home tab on a tablet](docs/tablet-home.png)

| Phone                                       | Climate, dark theme                          |
| ------------------------------------------- | -------------------------------------------- |
| ![Home tab on a phone](docs/phone-home.png) | ![Climate tab](docs/tablet-climate-dark.png) |

Every page is a dashboard: a bar with what matters at a glance, then cards and tiles you can arrange. Here they are on a tablet in the light theme, on a tablet in the dark theme, and on a phone in the dark theme (two columns).

![Energy on a tablet, light theme](docs/images/dashboards-2026-12/readme-tablet-light.png)

![Lights on a tablet, dark theme](docs/images/dashboards-2026-12/readme-tablet-dark.png)

![Climate, Lights and Media on a phone, dark theme](docs/images/dashboards-2026-12/readme-phone-dark.png)

Each page before and after the change, tablet and phone, is in [`docs/images/dashboards-2026-12/`](docs/images/dashboards-2026-12/).

It's mostly for monitoring. You can control lights, scenes, thermostats, media players, the EV charger and a FordPass car.

## What it uses

Every section is optional. A section shows only when its entities exist, so a house without a car never sees a Car tab.

| Section     | Works with                                                                                                                                                                                                |
| ----------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Weather     | any `weather` entity. Environment Canada's extra sensors are found automatically. The radar needs [Weather Radar Card](https://github.com/Makin-Things/weather-radar-card) from HACS                      |
| Climate     | every `climate` entity, with temperature, setpoint and power history from sensors named like Hilo's (`sensor.<thermostat>_temperature`, `_target_temperature`, `_power`), or set per room                 |
| Lights      | one dimmer tile per area: slide the tile to dim, tap the bulb to switch, tap the tile for colour; with [Adaptive Lighting](https://github.com/basnijholt/adaptive-lighting) Auto and Night when installed |
| Energy      | a whole-house power sensor, a water heater, an EV charger, [Hilo](https://github.com/dvd-dev/hilo) rates and Hydro-Québec peaks                                                                           |
| Car         | the [FordPass](https://github.com/itchannel/fordpass-ha) integration                                                                                                                                      |
| Air         | Mila purifiers and air sensors                                                                                                                                                                            |
| Security    | door, window and motion sensors, UniFi Protect cameras                                                                                                                                                    |
| Network     | the [UniFi Network](https://www.home-assistant.io/integrations/unifi/) integration; for the Thread signal, the [Thread RSSI](https://github.com/thomaswitt/ha-thread-rssi) integration (below)            |
| Québec grid | the [Québec grid package](examples/packages/quebec-grid.yaml), from Hydro-Québec's open data                                                                                                              |
| Media       | TVs (Wake-on-LAN), speakers                                                                                                                                                                               |
| Automations | your automations' own traces, drawn as flow charts                                                                                                                                                        |

### The Thread signal

The Network page's Thread tile, card and sheets, and the Thread lines of the connection map, read the [Thread RSSI](https://github.com/thomaswitt/ha-thread-rssi) integration, which needs Home Assistant's Matter integration. If HACS does not list it, add it once as a custom repository, as Home panel is ([With HACS](#with-hacs), step 1, with `https://github.com/thomaswitt/ha-thread-rssi` and the type **Integration**), install **Thread RSSI**, restart Home Assistant, then add it in Settings > Devices & services > **Add integration**. The Thread signal shows after its first poll (10 minutes by default).

## Install

**What it needs.** Home Assistant 2025.8 or later. A browser at Safari 26 or iOS 26, or a current Chrome, Edge or Firefox: the JavaScript is built for ES2025 (Safari 26, Chrome 136, Firefox 138), and older browsers are not supported. CI runs the tests in Chromium and in WebKit (Playwright's build, the engine of Safari and iOS).
That leaves out many older wall tablets today, an iPad that cannot update to iPadOS 26 among them: the panel does not open there. Try the device's browser on the [latest release](../../releases/latest) before you mount it on the wall.

There are two ways to install it. **With HACS** is the one to pick unless you have a reason: no file to copy, no YAML, and each release is offered as an update. **By hand** is the zip and a `panel_custom:` block. Use one or the other, not both.

### With HACS

Home Assistant 2026.11 and later have HACS built in, as the **Marketplace** under Settings. Before 2026.11 it is the [HACS](https://hacs.xyz) integration, which you install first. Home panel is not in the default list yet: you add it once as a custom repository, then install it like anything else.

1. **Add the repository.**
   - Home Assistant 2026.11 or later: in Settings > Marketplace, choose **Add from link** at the top right, enter `pldelisle/ha-home-panel` under **GitHub link** and choose **Add**. If it asks for the type, pick **Integrations** and choose **Add** again.
   - Earlier: in HACS, open the menu (the three dots at the top right), choose **Custom repositories**, enter `https://github.com/pldelisle/ha-home-panel`, pick the type **Integration** and choose **Add**.

   Either one asks you to connect a GitHub account the first time, if you have not.

2. **Install Home panel.** Open its page and choose **Install** (Download in HACS), keep the version it offers and confirm.
3. **Restart Home Assistant.** Settings > System > Repairs offers the restart when one is needed.
4. **Add the integration.** In Settings > Devices & services, choose **Add integration** and pick **Home panel**, then **Submit**.

That's it: **Home panel** is in the sidebar. Its title and icon are the integration's options (the cog on its card in Devices & services). It starts with no options and finds what it can by itself; see [Configure](#configure).

An update is offered in Settings > Updates when a release comes out. Install it, restart, and every browser loads the new version: the integration puts its version on the panel's address, so there is no `?v=` to change.

### Beta

Some versions come out first as a pre-release, such as `3.1.0-beta.1`, for those who want to try them before everyone gets them.
A pre-release may break: it has passed the tests but has not run in a house yet. Turn it on only on a Home Assistant you can fix, and turn it off to go back to the releases.

Pre-releases of Home panel are offered only where you turn them on:

1. In Settings > Devices & services > Marketplace (HACS before 2026.11), open the **Home panel** device, then its **Pre-release** switch, which is disabled at first. Enable the entity (the cog, then **Enabled**), then turn the switch on.
2. The newest pre-release is now offered as the update when it is newer than the latest release. Install it as any update and restart Home Assistant.

To go back, turn the switch off and choose **Redownload** on Home panel (in HACS's menu for it, or on its page in the Marketplace), picking the latest release. A release is newer than its own pre-releases, so `3.1.0` is offered over `3.1.0-beta.2` once it is out, switch on or off.
The by-hand install and the [updater](#update-from-home-assistant) take the latest release and never a pre-release, unless you name its tag.

### By hand

1. Download `home-panel.zip` from the [latest release](../../releases/latest), or build it yourself (see [Develop](#develop)).
2. Unzip it into `<config>/www/home-panel/`, so that `home-panel.js` sits at `<config>/www/home-panel/home-panel.js` with the `chunks/` and `fonts/` folders beside it.
   To update, replace the whole `home-panel/` folder, do not copy one file over it: each script ships with a compressed copy beside it (`.gz` and `.br`) that Home Assistant sends to browsers, and a new `home-panel.js` copied over an old folder would leave an old compressed copy in charge.
3. Add the panel to `configuration.yaml`:

   ```yaml
   panel_custom:
     - name: home-panel
       sidebar_title: Home panel
       sidebar_icon: mdi:home-analytics
       url_path: home-panel
       module_url: /local/home-panel/home-panel.js?v=3.12.1
   ```

4. Restart Home Assistant. The panel shows up in the sidebar.

Home Assistant caches files under `/local/` for 31 days. After each update, change the `?v=` number and restart.

### Update from Home Assistant

For the by-hand install, Home Assistant can install a release itself, so you don't copy files into `<config>` from another machine.
[examples/update-from-github.yaml](examples/update-from-github.yaml) adds a script, "Update Home panel", that runs [scripts/ha/update_home_panel.py](scripts/ha/update_home_panel.py) inside Home Assistant.
The updater downloads `home-panel.zip` from the latest release (or from the tag you give it) and checks it against the release's sha256 digest; it refuses a release that has none.
It then swaps the build files in `www/home-panel/`, leaving your own files there alone, keeps the previous build in `<config>/home-panel-backup/` and sets `?v=` on the `module_url:` line (not on a commented-out one).
It only writes under `www/home-panel/`, a staging folder `www/.home-panel-staging-*` that it removes, `home-panel-backup/` and that one line of `configuration.yaml`. Restart Home Assistant afterwards.
An install with HACS does not need it: HACS offers the update.

### Move from the zip to HACS

Your options, your layouts, the dock, your own pages and the linked lights are kept: they are saved in Home Assistant, not in the panel's files, and both installs open the panel at the same address, `/home-panel`. Only the options still in your `config:` block need a step, the first one.

1. **Import the options.** If your `panel_custom:` block has a `config:`, open the gear, then **House settings**, and change anything. Your first change saves every option of the block in Home Assistant, and the panel stops reading the block (**Advanced** says where the options are kept). (No `config:` block, nothing to import.)
2. **Delete the `panel_custom:` block** for `home-panel` from `configuration.yaml`, and the "Update Home panel" script if you added it.
3. **Restart Home Assistant.** The panel leaves the sidebar for a moment.
4. **Install with HACS**, steps 1 to 4 [above](#with-hacs).

The `<config>/www/home-panel/` folder is no longer read; delete it when the panel works (keep your own pictures there if your options point at them, such as `/local/home-panel/my-house.webp`).

If the integration finds the `panel_custom:` block still there, it leaves the YAML panel alone and Settings > Repairs says **Home panel is installed twice**: the integration waits, retrying, until the block is gone. Delete the block and restart, and the repair goes away by itself.

### Report a problem

Open an [issue](../../issues/new) and say what you did, what you saw and what you expected. Add the panel's version (the gear's popup ends with it, such as "Home panel v3.0.0"), Home Assistant's version (Settings > About), the device and its browser, and whether you installed with HACS or by hand.
If the Home tab shows a card about the options, copy its lines too. Leave out names, addresses and entity ids you would rather keep to yourself: this repository is public.

## Configure

The panel starts with no options and finds what it can by itself: the weather entity, thermostats, people, lights, sensors and a FordPass car.
Everything else is set in **House settings**, under the gear (admins only): name the rest of your devices, pick the room order, add a picture of your house and so on, in sections (People, The house, Rooms, Sensors and devices, Scenes and modes, Lights, Devices, The smart stack, Names and one per optional block). An entity is picked from a list, a mistake is shown at its field as you type, and **Save** applies on every screen with no restart.
The options can also be written in YAML, as a `config:` block under the `panel_custom:` panel of a by-hand install; [examples/configuration.yaml](examples/configuration.yaml) lists every option with a comment, and the sections below use its names.
The panel reads one source at a time: the options saved in House settings when there are some, else the YAML block. Under a YAML block, House settings starts from the block and saves all of it with your first change; a change is saved as you make it, with no Save button. Its **Advanced** section offers **Copy as YAML**, and **Return to YAML** once the options are saved.
On Energy and Climate a tile says in one line when yesterday stood out from its own month ("Used 3.1 kWh more than usual yesterday."): the water heater, the heating for a day that cold, the rest of the home, a room's temperature. The panel computes it from the recorder's statistics, no reading leaves the house, and a Hilo challenge day is never judged ([spec 37](docs/specs/37-anomaly-notes.md)); `anomaly_notes: false` turns the lines off.

Climate also says what needs a look. The `comfort:` block sets what comfortable means in your house: the ends of the temperature (in your house's unit) and of the humidity, how many minutes a door or window may stay open while the heat runs, and the contacts never counted as an opening. Every key is optional ([spec 48](docs/specs/48-climate-at-a-glance.md)):

```yaml
comfort:
  temperature_low: 19 # default 19 (66 in a house in °F)
  temperature_high: 25 # default 25 (77 in °F)
  humidity_low: 35 # percent; default 35
  humidity_high: 60 # percent; default 60
  open_minutes: 5 # 1 to 60; default 3, 5 or 10 by the outside temperature
  ignore: [binary_sensor.bedroom_door] # never counted as an opening; default none
```

The house picture is also the wallpaper behind every pane under Liquid Glass, blurred and veiled; `wallpaper: none` keeps it on the weather card and takes it away from behind the panes. Settings has a Blur choice, Live, Light or Off, for a tablet that struggles with live blur.
Under the greeting, Home says how the house is in a sentence, such as "All good. Car at 64%, doors closed, 2 lights on.", naming first what needs attention; `home_sentence: false` (or Home sentence, off, in House settings) turns it off, and the line under the greeting counts the items that need attention instead.
On a tablet, the first touch of the morning (5:00 to noon) opens the Morning brief: today's weather, the temperatures, the car's charge, a Hilo challenge, the first events and the sunset, then what happened while you slept (each door's openings, who came or left, the car's finished charge, the water heater's heating, the lowest outside temperature). It shows once a morning per screen, closes by itself after 30 seconds, and a Morning brief card in the smart stack opens it again until noon; `morning_brief: {enabled: false}` turns it off and `sleep_from` moves the start of the night it tells ([spec 34](docs/specs/34-morning-brief.md)).
A room's card shows a picture behind its name: the `image` you give the room under `rooms:` (a URL, such as a file under `www/`; keep it to about the size of the card, around 600 px wide, because a `/local` file is loaded as it is), else the picture you gave the room's area in Home Assistant, else a glass card with the room's icon.
A setting the panel cannot use (a misspelled key, a value of the wrong type, an icon outside the list) is ignored and the rest still applies, and a card at the top of the Home tab, shown to admins only, names each one and the spelling meant when it is close. When the options are saved in House settings, each line opens House settings at its field.

```yaml
    config:
      people: [Alex, Sam]
      house_image: /local/home-panel/my-house.webp
      entities:
        grid_power: sensor.house_power
        water_heater_temperature: sensor.water_heater_temperature
        ev_charger_power: sensor.charger_power
      rooms:
        - {climate: climate.living_room, name: Living room, icon: sofa, image: /local/home-panel/living-room.webp}
        - climate.bedroom
      scenes: [scene.dinner, scene.movie_night]
```

On the Energy tab's Now view, the grid ring is set against each device's own sensor. Some meters (Hilo's among them) send one instantaneous reading a minute, while baseboard thermostats report their average power over their on/off cycle, so a reading taken while the heaters are between pulses can be far below what the rooms report. Name a smoothed copy of the meter as `grid_power_live` and the Now view uses it; the history keeps reading `grid_power`. A five-minute time-weighted mean is enough:

```yaml
sensor:
  - platform: statistics
    name: House power 5 min average
    entity_id: sensor.house_power
    state_characteristic: average_step
    max_age: {minutes: 5}
    sampling_size: 100
```

The Lights tab shows one tile per room, the way Apple's Home app does: the bulb switches the room and the rest of the tile opens it. The room's sheet has a brightness slider and a colour temperature slider side by side, and, when the room has an Adaptive Lighting instance, an Auto switch (the schedule) and a Night switch (its sleep mode). Moving a slider by hand takes the room off Auto until Auto is turned on again.

The order and the sizes of the Lights tab are set on the page itself: see [Arrange](#arrange).

An area holding several light groups shows as one card, with a button per group in its sheet. To give each group its own card, list the area under `split_light_areas`, for example `split_light_areas: [living_room]`.

Two rooms can be linked so that one switch, brightness slider or colour slider moves both. An admin picks the partner from the room's sheet ("Linked with", a list of the other rooms), and the pairs are saved in Home Assistant for every screen. Until someone picks there, the panel starts from the pairs listed under `light_links`, by area id or by light entity; a pair with an `input_boolean` counts while that switch is on.

```yaml
      light_links:
        - lights: [light.living_room_lamps, light.tv_lamps]
          switch: input_boolean.living_room_lights_linked
        - [office, hallway]
```

The **Lights key** in the Lights bar is **All off** while a light is on and **Back on** while every light is off. Back on turns on the lights that were on when the house last went dark (read from Home Assistant's recorder, so every screen gives the same answer and nothing is stored), and it turns them on bare: a `light.turn_on` with the lights and nothing else, one call per Adaptive Lighting switch, so Adaptive Lighting picks the brightness and colour for the hour and no light is marked as set by hand. It never calls an `adaptive_lighting` or `switch` service. Every option is optional:

```yaml
      lights_key:
        bring_back: last        # last (default): the lights on when the house went dark; set: always the lights below
        lights: [light.living_room_lamps, light.kitchen_island]   # a group counts as its lights
        remember_hours: 24      # 1 to 168: how far back the memory looks
        scenes:                 # optional, for rooms without Adaptive Lighting only; none by default
          - {at: '06:00', scene: scene.morning}
          - {at: '18:00', scene: scene.evening}
```

### Which devices the panel shows

The panel shows the devices of your house with no setting: locks, covers (garage doors, gates, blinds, shades, curtains), plugs and switches, fans, robot vacuums, alarm panels, humidifiers, water heaters, valves, timers, leak sensors, batteries, calendars and to-do lists. Each one shows in its room, under a heading of its kind, and the **Devices** tab (a gear in the dock and in More) lists all of them, room by room and then kind by kind, with a last group, "No room" (« Sans pièce » in French), for the devices that have no area. The tab appears only when at least one device has no other place to show, that is a plug, switch, cover, fan, vacuum, humidifier, water heater, valve or timer with no area; a house whose devices all have an area never sees it.

An entity is left out when it is hidden or disabled in Home Assistant, when it is a configuration or diagnostic entity, when it is a switch on a device that also has a light or a thermostat (the relay behind it), when it is an `input_boolean` with no area, or when another part of the panel already shows it (the charger's switch, the car's lock, a purifier's fan, the Adaptive Lighting switches). Two options under `devices` change this, and both take entity ids (`hide` also takes globs, where `*` stands for any run of characters):

| Option | What it does                                                                                                                                                        |
| ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `hide` | Leaves these entities out of every room, of Home, of Security and of the Devices tab. `fan.*` hides every fan; `switch.*_led` every switch whose id ends in `_led`. |
| `show` | Brings in entities the rules above leave out, and wins over `hide`. It never brings in an entity another part of the panel already shows.                           |

```yaml
      devices:
        hide: [switch.*_led, fan.attic, binary_sensor.garage_leak]
        show: [input_boolean.guest_mode]
        battery_low: 20
```

Here the LED switches, the attic fan and the garage's leak sensor are gone from every view, and the `guest_mode` helper, which has no area and would not count, gets a tile and a place in the Devices tab. `battery_low` (1 to 99) is the percent at or under which a battery is low.

En français : sous `devices`, `hide` retire des appareils de toutes les vues (un identifiant d'entité, ou un motif où `*` remplace n'importe quelle suite de caractères), et `show` en ajoute que les règles de la tuile laissent de côté, sans jamais reprendre une entité qu'une autre partie du panneau affiche déjà. Les mêmes noms servent dans les deux langues : seuls les titres changent (« Appareils », « Sans pièce »).

```yaml
      devices:
        hide: [switch.*_del, fan.grenier]      # les interrupteurs de DEL et le ventilateur du grenier
        show: [input_boolean.mode_invites]     # un assistant sans pièce, qu'on veut voir
```

While something runs, a live-activity pill shows in the header (with nothing running and nothing to check, that spot stays empty): the car charging (battery and time to full), the water heater heating (temperature and about how long is left, from its other cycles in the last 24 hours) and a Hilo challenge (phase and countdown, from pre-heat until recovery ends). Tap it for a card per activity above the usual status checks. When FordPass gives no time to full, the panel works it out from the charger's power and `car: {battery_kwh: …}`, the battery's usable size.

The status checks can also carry the house's own monitoring, with no phone notification. When `sensor.infra_alerts` exists (a `rest` sensor whose state is the number of alerts Prometheus fires and whose `alerts` attribute is Prometheus's `/api/v1/alerts` list), each firing alert is one item, red when its `severity` label is `critical` and amber otherwise, titled by its `summary` annotation; the sensor reading no number is one amber "Monitoring not answering". When `sensor.security_digest` exists (state `ok`, `watch` or `act`, with a `summary` attribute), `watch` is an amber item and `act` a red one, with the summary as its line. Other ids go under `entities:` as `infra_alerts` and `security_digest`. The panel never calls Prometheus itself.

### Pinned sensors

Any sensor can be pinned as a figure tile under `pins:`: its name, its value and its unit. A pin with a `room` (an area id, as `split_light_areas` takes) shows in that room's view, and a pin with none shows on the Home tab. A sensor that reads a number and that Home Assistant keeps statistics for also draws a sparkline of the last 24 hours; any other sensor, a text one or a number with no statistics, draws none. `name` and `icon` are optional, and `entity` is the only required key. A pin takes nothing from the tab that shows the sensor already: it is shown twice, by choice. A room Home Assistant does not have sends its pins to Home.

```yaml
      pins:
        - {entity: sensor.office_co2, room: office, name: Office air}
        - {entity: sensor.garage_freezer_temperature, icon: therm}
```

### Names in the panel's language

Every room, light, scene, sensor, camera and player name the panel shows follows the language of the signed-in user's Home Assistant profile. Common room words are translated without any setting: a room Home Assistant calls `Salon` reads `Living room` in English, and one called `Living room` reads `Salon` in French (the whole name only, so `Lampe du salon` is left as it is). To name something yourself in each language, list it under `names`, by its Home Assistant name, an entity id, an area id or a device id, with one name per language; this beats the built-in words.

```yaml
      names:
        Lampe du salon: {en: Living room lamp}
        light.kitchen_island: {en: Island, fr: Îlot}
```

### Idle clock and smart stack

On a wall tablet, the panel shows a big clock after 5 minutes without a touch. "Sleep now" in the settings shows it on a phone too. One card sits beside the clock, or under it on a portrait screen, and it changes with the moment. When several cards apply, they take turns every 20 seconds, and small dots show how many there are. Tapping a card wakes the panel and opens what the card is about.

On a tablet the same stack also fills the Home card, under Who's home (without the who's-home card, which the chips above already show).

**StandBy.** When your house's Night mode is on, the idle clock turns deep red on black, like an iPhone on a bedside stand: the time, the date, the weather, the next sunrise and the card beside the clock are all one red, and the wallpaper is covered, so the wall tablet stops lighting the room. A tap wakes the panel in its usual colours. It is display only: the panel reads one entity and switches nothing. Name it as `night_mode` under `entities:`, beside `away_mode` (or in House settings): any on/off entity, an `input_boolean`, a `switch` or a `binary_sensor`; a Scene alone cannot serve because Home Assistant keeps no on or off state for it. A house that has none makes a Toggle helper named Night mode and lets its own "Good night" and morning automations turn it on and off; the end of [examples/configuration.yaml](examples/configuration.yaml) shows the helper and the two automations. StandBy is a look of the clock: a screen set to Dimmed or Black while asleep stays as it is.

**Now Playing on the idle clock.** While a speaker plays, the idle clock can show what is playing: the album's cover large, the title, the artist and the room, over the same cover blurred across the screen, with the time and the date smaller beside them. A door left open or a weather warning still shows beside it; the stack's other cards wait until the music stops, and the clock's own screen comes back by itself about fifteen seconds after it does. It is display only: no play, pause or volume, and the cover comes from your Home Assistant and nowhere else. It is off until you turn it on with the **Now Playing on the idle clock** switch, in This screen on a tablet and in the Settings popup's main view on a phone; each tablet and phone keeps its own choice, and there is no config key for it. The television never takes the screen, and under StandBy the red clock always wins.

| Card                                           | When it shows                                                     |
| ---------------------------------------------- | ----------------------------------------------------------------- |
| A door open (red, stays until the door closes) | A door sensor open for 5 minutes or more                          |
| Lights unreachable (red, stays until fixed)    | Any light unavailable for 5 minutes                               |
| Weather warning (amber)                        | Environment Canada issues a warning                               |
| Car not plugged in (amber)                     | After 9 pm, the car home, unplugged and under 40%                 |
| Presence not updating (amber)                  | A person's iCloud tracker hasn't updated in 3 hours               |
| Sunrise                                        | The hour before sunrise, with the rooms whose lights are still on |
| Reminders                                      | Before each time listed under `idle_stack.reminders`              |
| Critical peak                                  | A Hydro-Québec critical peak or a Hilo challenge                  |
| Now playing                                    | A speaker is playing                                              |
| Who's home                                     | 30 minutes after someone arrives or leaves                        |
| Today                                          | 6 to 11 am, today's events from your calendar entities            |
| Away                                           | The `away_mode` input_boolean is on                               |
| Room air                                       | A purifier's room reads poor (CO₂, particles, VOC)                |
| Tomorrow                                       | From 5 pm, tomorrow's forecast                                    |
| Car charge                                     | 9 pm to 7 am, while the car is plugged in at home                 |
| Energy today, who's home                       | In the daytime, when nothing else applies                         |

Red cards stay on screen alone, and amber cards come first in the rotation. No card reads camera motion.

```yaml
      idle_stack:
        sunrise_lights_off: true
        reminders:
          - {at: "20:00", title: Bedtime, text: The kids' lamp goes to night mode, lead: 30}
```

Room icons can be `sofa`, `door`, `desk`, `bed`, `bath`, `drop`, `car`, `house` and `therm`.

### A door that shows its camera

Pair a door sensor with a camera under `door_cameras`, and when that door opens the Security card on the Home tab plays the camera live, the width of the card and muted, under a line that says why ("Front door opened · Porch live"). After 60 seconds (or the pairing's `seconds`, from 10 to 120) the card goes back to its thumbnails; the door closing does not end it sooner, and opening again starts the time again. Tap the live view to open the camera's sheet, or Hide to dismiss it. A wall tablet showing its idle clock wakes on Home by itself, except in This screen's Night window; a screen someone is using on another tab is left alone, and the view is there if they come back to Home in time.

```yaml
      door_cameras:
        - {door: binary_sensor.front_door, camera: camera.porch}
        - {door: binary_sensor.garage_door, camera: camera.driveway, seconds: 90}
```

Only the door's own sensor starts it: never a camera's motion, never a door that was already open when the panel loaded. One stream plays at a time, none in a browser tab that is hidden, and nothing is sent to Home Assistant. Without the block nothing changes.

### Ask the history

A button in the header, on every tab, opens a sheet where you type a question about the house, in English or French, such as "how warm was the office yesterday?". The panel draws a chart of that room's temperature, with its low, high and mean, and says in one line what it understood. It appears when the config names a Home Assistant AI Task entity under `ask`, and only if that entity exists; without the block there is no button and none of the feature's code is loaded.

```yaml
      ask:
        entity: ai_task.local_model
        exclude: [sensor.guest_room_temperature]
        cheat_sheet: https://example.com/ask-cheat-sheet
```

It needs an AI Task entity: an integration that exposes a model (a local one, if you like) to Home Assistant as `ai_task.<name>`. Which model answers is a Home Assistant setting; the panel only talks to that entity. `exclude` keeps entities out of what the model is told. `cheat_sheet` is optional: an `https://` address of your own page about what to ask. With it, a Cheat sheet icon in the sheet's header, left of Close, opens that page in a new tab; without it there is no icon.

What leaves the panel for the AI Task entity is the question you typed, today's date and weekday, and the names and kinds of the sensors the panel already shows (the catalog, at most 60). No reading, no state and no entity id of your house is sent. The model answers with a plan (which sensor, which period) and writes no sentence: the panel reads the history from Home Assistant's recorder, computes every figure itself and writes the answer in its own language. This first version answers how a temperature or a power reading varied over a day, a week or a month; other questions get a message that the panel cannot look that up yet.

### The Review

The Review tab looks back on a month or a year of the house: the electricity used and what it cost, where it went, the rhythm of a day, the weather outside and the rooms inside, the heat pump, the car, solar, the battery, water and gas when the house has them, and figures of your own. Every figure is computed on the screen from Home Assistant's statistics. It reads the energy dashboard when you have one, else the panel's `grid_power` and the power of each use. The cover opens **About this review**, which says where the figures come from, what was left out and why (a setting that is missing, a meter that starts after the month began, a room with no readings, an hour a meter jumped), and what leaves the house. From the 1st to the 3rd of a month the tab's button says "New review" until the tab is opened on that screen.

| The Review on a tablet                    | About this review on a phone                      |
| ----------------------------------------- | ------------------------------------------------- |
| ![The Review tab](docs/review-tablet.png) | ![About this review](docs/review-about-phone.png) |

```yaml
      review:
        open_meteo: true # false: no weather from Open-Meteo where Environment Canada has nothing
        max_hour_kwh: 25 # an hour a meter jumps by more than this is skipped
        year_start: 1 # the month a year starts in (9 for a school year)
        tariff: # prices when the energy dashboard has none
          price: 0.1 # a kWh, after the first ones
          first_kwh_per_day: 40
          first_price: 0.07
          fixed_per_day: 0.5
        heat_pump: {energy: sensor.heat_pump_energy, heat: sensor.heat_pump_heat}
        car: {charger: sensor.charger_energy}
        gas_use: hot_water_only
        figures: # figures of your own, from any statistic
          - {name: Shower runs, statistic: sensor.shower_flow, how: runs, threshold: 2, gap_minutes: 10, icon: drop}
        summary: # a few sentences written by an AI Task from the figures; the Ask sheet's entity when none is named
          entity: ai_task.local_model
          instructions: Mention the car first.
```

`how` is one of `total`, `mean`, `max`, `min`, `hours_above`, `days_above` and `runs`. What leaves the house: the house's location rounded to about 10 km, to Open-Meteo, only when Environment Canada has no station near and `open_meteo` is not false; and the figures in sentences, to your AI Task, only when one is set. A summary an admin writes is kept in Home Assistant's system data (under `home_panel_review`) so the other screens show it.

### The Québec grid

The Québec grid section shows how much electricity Québec is using right now and how that compares with this time yesterday, the demand over two days, a week, a month or a year, where the electricity comes from (hydro, wind, solar, thermal and the other renewables), what flows to and from the neighbouring grids and what comes in, the shape of the day against yesterday and the energy used each day. It appears in the dock, after Energy (under More on a phone), only when Home Assistant has `sensor.quebec_grid_demand`. The sensors come from the Home Assistant package in [`examples/packages/quebec-grid.yaml`](examples/packages/quebec-grid.yaml), which reads Hydro-Québec's three public feeds; copy it into your `packages/` folder. Nothing in the panel's own config is needed: the outside temperature on the demand chart is your weather entity's (`entities.weather`), drawn when it has history. The week, month and year need Home Assistant's long-term statistics of the package's sensors, so they fill in as the days go by. Production is published about an hour and a half late and the exchanges one to two hours late; each card says the time its figure is for. The data is Hydro-Québec's open data under the CC BY-NC 4.0 licence, and the page always names the source.

### The Network

The Network section shows each Wi-Fi network with how many devices are on it, and each access point with whether it is online and how many devices are on it. The bar says how many devices are home. It appears in the dock, after Cameras (under More on a phone), only when Home Assistant has the **UniFi Network** integration; a house without it never sees it. The panel finds everything from the integration's own entities, so there is nothing to configure. Two sensors are off by default in the integration and are read once you enable them in Home Assistant: the devices on each access point and the line latency. Like every page of the panel, it can be rearranged in edit mode.

The **Devices** card says how many devices are connected and lists the devices the house depends on, each online or offline, with its wired link speed when the integration reports one (the wired clients' link speed is a sensor that is off by default; enable it in Home Assistant). You name the devices under `network.watch`: a UniFi client's device tracker (online while it is `home`) or a binary sensor of your own (online while it is `on`), one id or a list, or in House settings, under Devices. A name you gave in `names:` is the name the card shows. An id the house does not have is listed as a problem on the config card, and has no row until it exists.

```yaml
      network:
        watch:
          - device_tracker.office_desktop
          - binary_sensor.energy_gateway_ping
```

The **Whole house** button on the equipment map opens the Connection map: every device of the house and how it reaches Home Assistant (over Ethernet, Wi-Fi, Thread, Zigbee, Z-Wave, Bluetooth or the cloud), a path for each device you tap and a search. A device it should not draw can be left off with `network.map.hide`, a device id or the name the panel shows, one or a list, or in House settings, under Devices. The network equipment itself is always drawn.

```yaml
      network:
        map:
          hide:
            - Guest phone
```

### Home Assistant's own health

For an admin, the Status checks (behind the attention pill) also say when Home Assistant itself needs a look, and nothing else: **repairs waiting** (red when one is critical; one you ignored in Settings, Repairs does not count), **updates to install** (naming up to three) and **Backup overdue** or **Last backup failed**. When all is well, they say "Home Assistant up to date" and "Backups up to date". Only Home Assistant's own software counts: Home Assistant Core, Operating System, Supervisor, the apps and the Marketplace's projects; a device's firmware never does. A house with no automatic backup set up is told nothing about backups. Nobody who is not an admin sees any of it, and the panel never asks Home Assistant for the repairs for them. The panel switches nothing: it never installs, fixes or backs up.

The panel finds the updates by the integration that made them and the backup by the backup integration's own sensors, so there is nothing to configure; the block below only changes the defaults, and House settings has the same three fields under Home Assistant.

```yaml
      upkeep:
        enabled: true # false: no repairs, updates or backup in the Status checks
        backup_overdue_days: 7 # a backup older than this is overdue (1 to 60)
        update_platforms: [hassio, marketplace, hacs] # the integrations whose updates are Home Assistant's own
```

## Optional: the home health bridge

If you run a [Prometheus](https://prometheus.io) monitoring stack with health rules (`home:scope_state` for each area and `home:attention_age_seconds` for each issue), a Home Assistant package can bring them to the panel as sensors: one for each of Internet, DNS, Pi-hole and UniFi, and one for the issues being watched. It also brings what the panel needs to tell whether the internet works: whether real websites answer over IPv4 and IPv6, the response time to two public targets, the speed now, which internet lines are up and their failover priority (from UnPoller), the last speed test, your plan's speed and the drops of the month. The Network page draws them as the Internet card, and the DNS card shows how many lookups the ad blocker stopped in the last 24 hours and how fast DNS answers (the package reads them from your ad blocker's exporter, whose job it calls `pihole`; change that in the package if yours differs). The package also brings the Wi-Fi's health from UnPoller: how busy each access point's airtime is (the panel draws it as a ring on the access point's tile), how many packets each access point resends, how many devices have a weak signal, how many people are on the VPN and how full each network's DHCP pool is. The Devices card says the weak signals and the VPN users, and names a network whose pool is 80 percent full or more. The panel joins an access point to the package's rows by its MAC address, else by the name your UniFi controller gives the device (not a name you gave it in Home Assistant).

The panel never contacts Prometheus. Home Assistant asks it every 30 seconds, and the panel reads the sensors like any others, so Home Assistant's own sign-in stays the only door.

1. Copy [`examples/packages/home-health.yaml`](examples/packages/home-health.yaml) to a `packages/` folder in your Home Assistant configuration folder.
2. In the file, replace `prometheus.local` with the address of your Prometheus (it appears in each resource), and the `instance` of the two response-time probes (`cloudflare.example`, `google.example`) with the `instance` label of your own ICMP probes.
3. In `configuration.yaml`, load the folder:

   ```yaml
   homeassistant:
     packages: !include_dir_named packages
   ```

4. Reload the REST entities (Developer tools, YAML), or restart Home Assistant.

When the rules have not reported for 30 seconds the sensors read `unknown`, and the panel shows that it cannot check, never that all is well. To use other sensor ids, name them under `entities:` (`home_health_internet`, `home_health_dns`, `home_health_pihole`, `home_health_unifi`, `home_health_issues`, and for the internet `network_web_v4`, `network_web_v6`, `network_rtt_cloudflare`, `network_rtt_google`, `network_download`, `network_upload`, `network_lines`, `network_lines_priority`, `network_speedtest_download`, `network_speedtest_upload`, `network_speedtest_ping`, `network_speedtest_at`, `network_plan_download`, `network_plan_upload`, `network_drops_month`, for DNS `network_dns_response`, `network_dns_blocked`, and for the Wi-Fi `network_ap_airtime`, `network_ap_retries`, `network_weak_signal`, `network_vpn_users`, `network_dhcp`) or in House settings, under Sensors and devices.

## Make it yours

Everything in this section is in the Settings popup (the gear), and none of it needs YAML.

- **The look follows you.** Appearance, Text size, Design, Glass and Surface are yours: choose them on the phone and the tablet you sign in on shows them too, because they are saved with your Home Assistant user. **Only on this screen**, under Appearance, keeps a look for the screen in your hand alone, so a wall tablet can stay as it is whoever is signed in.
- **The house's look.** An admin can make the look they see the house's with **Use this as the house's look**. Everyone who has not chosen a look of their own sees it, and **Use the house's look** takes yours away.
- **Your photo.** Under Glass, **Choose a photo** puts a picture of your own behind the panel. The panel makes it smaller on your screen first (2560 px on its long side, as a JPEG) and keeps it in Home Assistant's media, under Image Upload, so the other screens you sign in on show it too. **Remove** gives the wallpaper back; the photo itself stays in Home Assistant's media until you delete it there.
- **Surface.** Glass blurs what is behind each card; Frosted paints a frosted copy of the wallpaper instead, which an older tablet draws more smoothly; Paper is opaque and warm, with a soft shadow and no blur.
- **Dark by the sun or the clock.** Under Appearance, Auto follows the device, **Sunset to sunrise** is dark while the sun is down where the house is, and **Between two times** is dark between the hours you choose.
- **Your own layout.** Anyone can arrange Home and the other pages that can be arranged (see [Arrange](#arrange)). Someone who is not an admin arranges them for themselves alone, **Just me**, and the edit bar has **Use the house's** to go back to the house's layout. An admin chooses in the edit bar between **For everyone**, which is the house's layout, and **Just me**. The dock stays the house's: only an admin under For everyone moves it.

En français : l'apparence vous suit sur chaque appareil, ou reste sur cet écran seulement ; Choisir une photo met votre photo derrière le panneau ; Juste moi garde une disposition pour vous seul, et Pour tous est celle de la maison.

## On a wall

**This screen**, in the Settings popup on a tablet, holds the settings of the screen in your hand, not of the person signed in.

- **Sleep after** chooses how long the screen waits without a touch before its idle clock (5 minutes unless you change it, or Never). **While asleep** chooses what the screen shows then: the Clock, the clock Dimmed, or Black.
- **Night** is a window of hours when the screen goes Black and only a touch wakes it.
- **Wake when someone is near** wakes the screen when a motion or presence sensor of a room you choose sees someone. Cameras are never used.
- **Open on** chooses the page the screen shows each time it loads or wakes: the last one used, or any section, room or page of the dock.
- **Kiosk** hides Home Assistant's sidebar on this browser and keeps the screen awake where the browser allows it; the gear stays, and is the way back. Under the switch the popup says what it could do: browsers keep a screen awake only on an `https://` address, so over a plain `http://` address it says it cannot. On an iPad or an iPhone, the Home Assistant app's own "keep screen on" setting is the dependable way to keep the screen awake; on an Android tablet, the Home Assistant app's own setting or a kiosk browser does the same.

### Look-only and Hide sensitive

An admin can make a person's screens only look: Settings (the gear), **People** lists the people Home Assistant knows, each with a **Look-only** switch. On a look-only screen every switch, stepper, slider and choice that would act is drawn flat, as a well, and sends nothing; a tap that did nothing says "This screen only looks". A tile still opens its sheet, with its history. An admin is never look-only.

Under the people, **Hide locks, garage doors, the alarm and cameras from people who are not admins** takes those off the panel for everyone who is not an admin: the Security card and tab, the rooms, the Devices tab and the library show none of them, and the car's lock is shown without its button. An admin still sees everything.

**These are a courtesy, not a lock.** Look-only and Hide sensitive change what the panel shows. They are not access control: anyone signed in can still reach these devices through Home Assistant, which gives every user every entity. A house that needs real permissions needs Home Assistant's own users and groups.

## Arrange

Anyone can arrange the panel: what each page shows, in which order, and how big. An admin arranges it for the house, and anyone else for themselves. Nothing has a Save button and nothing is written in YAML.

| Edit mode on a tablet                              | The library on a phone                         |
| -------------------------------------------------- | ---------------------------------------------- |
| ![Home in edit mode](docs/arrange-edit-tablet.png) | ![The library](docs/arrange-library-phone.png) |

- **Hold a dock icon for quick actions.** Hold a dock icon for half a second (or right-click it, or press the menu key or Shift+F10 on it) and a small menu opens at the icon: on Lights, **All off** and your scenes (up to four, in the order of your `scenes:` option); on Media, **Pause** for what is playing and **Play** for what is paused. A tap still opens the page, and the other icons have no menu. It is off in edit mode, on a look-only screen and on the idle clock.
- **Hold to edit.** Hold a finger on a tile, a card or the ground of a page for about a second. The tiles wobble (they take a dashed outline instead when your device asks for Reduce Motion) and a bar appears above the dock with **Add**, **Undo**, **Reset this page** and **Done**. There is a way in with no hold too: **Edit this page** in the Settings popup (the gear), a right click, or the menu key. Edit mode ends with Done, with Escape, when you go to another section, when the panel goes to its idle clock, or after three minutes without a touch. Nothing is lost by leaving: every change was saved as you made it.
- **What can be arranged.** Home, each room's page, the Lights, Climate, Automations and Devices tabs and the pages you make yourself (below). The other tabs (Energy, Car and so on) stay as the panel composes them; you can only take their button out of the dock.
- **Order.** Drag a tile where you want it and the others make room. Without a drag, a tile has a menu (the round button at its top right) with **Move earlier** and **Move later**, and a tile you have focused with the keyboard moves with the arrow keys.
- **Sizes.** The round handle at a tile's bottom right goes to its next size: **Small**, **Wide**, **Large** or **Full row**, among the ones that kind of tile can take (a light is small or wide; the weather card is large or a full row; a card with one size has no handle). The menu lists every size by name. The page flows its tiles into two columns on a phone, four on a tablet and six on a wide screen, so you choose the order and the sizes and the panel does the placing; a device you add to Home Assistant later joins the end of its room without leaving a hole.
- **Remove and add back.** The minus badge at a tile's top left takes it off the page, and nothing is deleted in Home Assistant. **Add** opens the library: everything the house has, in groups (Cards, Rooms, Devices by room, Scenes, Cameras and Sensors, where any sensor can be pinned as a figure tile), with a search field; a tap adds the item at the end of the page and leaves the library open for the next one. What the page already has is checked. **Undo** takes back the last twenty changes until you tap Done, and **Reset this page** (it asks first) goes back to what the panel composes, which is how every page looks until someone arranges it.
- **The dock.** In edit mode the dock's buttons wobble too: drag them into order, or take one out with its minus badge. A hidden section comes back from the **Hidden sections** row above the edit bar. Home always stays first. On a phone the first four sections are the bar and the rest are under More, so the order also chooses the bar. On a phone every button of the bar shows its name under its icon. On a tablet under Liquid Glass, Settings, Appearance, Navigation puts the dock on the side, with or without the names.
- **Pages of your own.** In edit mode the dock ends with a **+** button: a name (up to 24 characters), one of the panel's icons, and then the library opens on the empty page. The page is a section of the dock like the others, for every screen of the house, and a house can have up to eight. Its button's menu renames it, changes its icon or deletes it (it asks before it deletes, and the page and its arrangement are gone for every screen).
- **The wide layout.** From 1500 px of the panel's own width, a monitor or a television, Home uses six columns. It keeps the tablet's arrangement until you arrange it on a wide screen, and a phone never borrows another screen's arrangement.
- **A swipe between sections.** On a phone, a sideways swipe on the ground of a page shows the next or the previous section of the dock. It does not start on a tile you slide, on a chart or in edit mode.
- **For everyone or Just me.** An admin's edit bar chooses between **For everyone**, the house's arrangement, and **Just me**, their own. Someone who is not an admin arranges for themselves alone (the bar says Just me), and **Use the house's** (it asks first) takes their arrangement away. The dock, its order and the pages are the house's: only an admin under For everyone moves them, adds a page or adds to one. The house's layouts, the dock and the pages are saved once, in Home Assistant's own system data under the key `home_panel`, so every screen of the house shows the same result, the phone, the tablet and the wide screen each keeping a layout of their own; a person's own layouts are saved with their Home Assistant user, under the same key. A zip install has it with no integration. The Lights tab's old order and linked rooms are read as they were, and a linked pair of lights stays one block.
- **With a keyboard or a screen reader.** Every move has a control with no drag. Tab goes from one tile to the next, and the arrow keys move the tile that has the focus. Each tile tells you what its keys do ("Enter for the menu, arrow keys to move"), and shows it above the bar. Enter or Space, or a screen reader's activation, opens its menu (Move earlier, Move later, each size, Remove); Escape closes the menu, and Escape again leaves edit mode. A screen reader is told "Edit mode", each move ("Who's home, position 3 of 9"), each new size, each removal ("Removed, undo available"), each add and "Done", in English and in French.

En français : maintenez le doigt environ une seconde sur une tuile, ou touchez Modifier cette page dans les réglages, pour déplacer, agrandir, retirer et ajouter des tuiles avec Ajouter, Défaire, Réinitialiser cette page et Terminé. Un administrateur choisit Pour tous, la disposition de la maison, ou Juste moi ; les autres arrangent pour eux seuls, et Prendre celle de la maison reprend celle de la maison.

## Develop

You need Node 24.5 or later, with npm 11 (what Node 24 ships): `size-limit` 14 requires 24.5 on the 24 line, and Vitest 5 and Vite 8 need less. Every CI job that uses Node runs 24: `setup-node` for the lint, changeset, version and release jobs, and the Playwright image for the test, visual and webkit jobs.

```sh
npm ci
# once per clone: git blame skips the Prettier format commit
git config blame.ignoreRevsFile .git-blame-ignore-revs
npm run build          # Vite: dist/home-panel.js (one import of dist/main-[hash].js, the minified panel, with its map), the lazy chunks in dist/chunks/, the font in dist/fonts/ and LICENSES.md
npm run dev            # the same build, redone on every save (vite build --watch)
npm run size           # the gzipped size of the main chunk and of the lazy chunks, for information (run it after a build)
npm run licenses       # rewrites LICENSES.md from package-lock.json and node_modules, production packages only (run it when apexcharts, mermaid, the font or the lock file changes)
npm run typecheck      # tsc --checkJs, strict, over every file under src/ (tsconfig.check.json)
npm test               # unit tests (Vitest): config, stack, French, the built dist/, a scan for personal data
npm run test:watch     # the same, re-run on every save
npm run test:coverage  # the same, with a coverage report in coverage/
npm run changeset      # describes your change for the changelog and the version (see below)
npm run format         # Prettier (run it before committing; CI checks it with npm run format:check)
npm run lint           # ESLint (an import that does not resolve is an error), then the layer rules
npm run arch:graph     # redraws docs/architecture/dependency-graph.md from the imports under src/ (a test fails when it is stale)
npm run test:e2e       # builds, then runs the Playwright suite
npm run test:visual:docker           # compares every tab with its screenshot baseline, inside Docker
npm run test:visual:update           # records new baselines, inside Docker
npm run test:visual:container        # the same two, through Apple's `container` CLI (container system start)
npm run test:visual:update:container
npm run test:visual:webkit:docker    # the tabs matrix in WebKit, compared with its own baselines, inside Docker
npm run test:visual:webkit:update    # records them, inside Docker
npm run test:visual:webkit:container # the same two, through `container`
npm run test:visual:webkit:update:container
```

If `npm run format:check` still fails after one `npm run format`, run `npm run format` again: Prettier settles some chains on the second pass.

`npm run test:e2e` builds, then runs the Playwright suite (the tablet and phone projects, not the screenshots) against the made-up house;
`npm run test:e2e -- test/e2e/lights-sheet.spec.ts` runs one file. The first run needs a browser: `npx playwright install chromium`.
`npm run test:e2e:webkit` runs the same suites on the tablet and the phone in WebKit; the first run needs `npx playwright install webkit`, and the Playwright image has it.
In CI the `webkit` job runs them in the Playwright image on GitHub's arm64 runner, in six shards beside `test` and `visual`, and uploads `webkit-results-<shard>` (the HTML and JSON reports and the test results) whether it passes or not; it is not a required check until the quarantine is empty (#585).
A test that cannot run outside Chromium (CDP) calls `chromiumOnly('reason')` from `test/e2e/fixtures.ts`. A WebKit failure found while enabling is filed as a bug and listed in `test/e2e/quarantine.ts` with its issue, never fixed in the same pull request; a quarantined test that passes again fails the run until its entry is deleted.
The test server listens on port 4173 unless `E2E_PORT` names another, so several runs can share a machine.

`npm run test:coverage` reports coverage for `src/core/`, `src/stack.js` and `src/fonts.js` (text in the terminal, HTML in `coverage/`, uploaded by CI). Everything under `src/core/` must stay at 100% of statements
(the run fails below that). The files are imported by their tests like any module.

`npm run test:visual` runs the screenshot project against the baselines in `test/e2e/__screenshots__/`, and only ever inside the Playwright image
(Linux arm64, as in CI): compare with `test:visual:docker` or `test:visual:container` (Apple's `container`, after `container system start`), rewrite with
`test:visual:update` or `test:visual:update:container`. Baselines are only ever regenerated through the Docker or container script, never on the bare host.
The WebKit baselines are the tabs matrix only, live under `test/e2e/__screenshots__/webkit/`, and are recorded only in the image too (a Mac's own WebKit draws text differently); CI's `webkit` job compares them.
The scripts build `dist/` on your machine and only run Playwright inside Linux, because Vite's native bundler is installed for your platform, not for Linux's.

The three pictures at the top of this file (`docs/tablet-home.png`, `docs/phone-home.png`, `docs/tablet-climate-dark.png`) are taken from the made-up house by `npm run readme:shots`, which runs `test/e2e/readme-shots.spec.ts` inside the same Playwright image, so the fonts and the edges match the baselines. Run it after a release that changes how Home or Climate look, and commit the three files it rewrites.

> Screenshots under `test/e2e/__screenshots__/` are the reference for how the panel looks. A pull request that changes one either fixes the code or regenerates the baseline with `npm run test:visual:update` and says in its changelog entry which screens changed and why. Pull requests that only restructure code must not change a baseline.

Run `npm run changeset` in every pull request that changes what the household sees.
Pick patch, minor or major.
Write the changelog line as one paragraph, a sentence about what the household sees (one paragraph keeps the list tight), and never edit `package.json`'s version or `CHANGELOG.md` by hand.
A bot runs `npm run version-packages` on a release branch and keeps one "Release" pull request open. Merging the Release pull request publishes the release.
The release workflow (`.github/workflows/release.yml`, on every push to `main`) then builds that version, tags it `v<version>` and creates the GitHub release with the changelog section as its notes and `home-panel.zip` attached; never tag by hand.
If the run that the Release pull request's merge starts fails, re-run that failed run; do not push another commit to `main` first, because the next push would publish that version from the later commit.
That needs the repository setting "Allow GitHub Actions to create and approve pull requests" on, and because the Release pull request is opened with `GITHUB_TOKEN` it gets no CI checks of its own; they run on `main` after the merge.
A pre-release is started by hand: Actions > Beta > Run workflow, with a ref (`main` by default) and a number `n`. The beta workflow (`.github/workflows/beta.yml`) runs `npm run version-packages` on its own checkout to find the version the Release pull request would make, builds and tests it as the release workflow does and publishes the pre-release `v<that version>-beta.<n>` with both zips; it commits nothing, so `main`, its version and `CHANGELOG.md` stay as they are. It refuses a number already published, and a ref whose version is already released; run it again with `n + 1` for the next beta. The version is SemVer's `3.1.0-beta.1`, which npm, Home Assistant's manifest check and HACS's version ordering all accept (`scripts/beta-version.mjs` says why not `3.1.0b1`), and HACS shows it only to those who turned on pre-releases because GitHub marks it a pre-release.
The `changeset` CI job (`.github/workflows/changeset.yml` lists the paths it watches) fails a pull request that changes what ships without a changeset; pull requests that only change documentation, tests or CI pass without one, and the `no-changeset` label skips the job when a watched path changed without a release note (a devDependency bump, say).

Renovate (`renovate.json`) opens pull requests weekly, on Monday mornings: the npm minor and patch updates in one, the GitHub Actions in another.
Playwright (the npm package and the Docker image tag together), the fonts (`@fontsource/manrope`, `@fontsource-variable/roboto-flex`, `@fontsource/jetbrains-mono`) and lock-file maintenance come monthly, each in its own pull request.
Pull requests that touch devDependencies, Actions or the image tag carry the `no-changeset` label. Lock-file maintenance changes `package-lock.json`, which pins the libraries inside `dist/chunks/`: it needs a changeset when it moved one of them, or the label when nothing that ships changed.
A bump of `apexcharts`, `mermaid` or a font package, and lock-file maintenance that moves a package inside them, changes `package.json` or `package-lock.json` and not `LICENSES.md`, so the licences test fails that pull request until a person runs `npm run licenses` on its branch and commits the result (Renovate cannot: its `postUpgradeTasks` need a self-hosted bot).
Renovate does not re-record screenshots: a person pushes the re-recorded baselines to the Renovate Playwright branch, and to a font bump's branch when the font files changed (`npm run test:visual:update`, or its `:container` variant), before it can merge.
Every `uses:` in `.github/workflows/` is pinned to a commit with its version in a comment (Renovate keeps both current), each workflow declares its `permissions:` at the top, and `.github/workflows/codeql.yml` runs CodeQL on pushes to `main`, on pull requests and weekly.
`test/unit/workflows.test.mjs` fails a workflow that breaks the first two rules.

`npm run build` builds the panel with Vite from the ES modules under `src/`, minified, with a source map beside it, into `dist/main-[hash].js`, which `dist/home-panel.js` imports (ADR 0041); `npm run dev` rebuilds on save.
`npm run size` prints the gzipped size of the main chunk and of the lazy chunks (as `size-limit` counts it). There is no limit: the panel is growing on purpose,
and a size that jumps without a reason is for the reviewer to notice in the CI log.

The source is ES modules under `src/`, built by Vite (`vite.config.ts`). `src/main.js` is the entry: it defines the custom element, `<home-panel>`, a Lit element in `src/shell/home-panel.ts`. The layers are folders under `src/` (`core`, `providers`, `ui`, `features`, `shell`; see `docs/architecture.md`), and the French rewrite layer, `src/i18n/fr.js`, is kept as phase 4's input and is not shipped. ApexCharts and Mermaid come from npm as lazy chunks under
`dist/chunks/`: ApexCharts (`src/core/apex.ts`) is fetched when the first tab with charts opens, Mermaid when the Automations tab draws its first flow.
The fonts come from npm too: `@fontsource/manrope`'s woff2 files for weights 400 to 700 (the Apple design), `@fontsource-variable/roboto-flex`'s variable weight-axis files (the Material design) and `@fontsource/jetbrains-mono`'s for 400, latin and latin-ext, are copied into `dist/fonts/` under their own names,
and `src/ui/fonts.ts` declares them with `@font-face` rules in the document (Chromium ignores them inside a shadow root), so the panel never calls Google Fonts.
No library is committed as a file. `LICENSES.md` at the root lists every production package with its version and licence text; `npm run licenses` generates it (it is not edited by hand, and Prettier skips it), `vite build` copies it into `dist/`, and `test/unit/licenses.test.mjs` fails when it is out of date.
`npm run typecheck` runs `tsc` once, strictly, over every file under `src/` (`tsconfig.check.json`).
The source map points a stack trace or the browser's DevTools back at the files in `src/`; it ships in the release zip next to the panel file, `main-[hash].js`.
The test houses in `test/houses/` are made up. Keep real names, addresses and entity IDs out of the repository:
`npm test` fails if it finds some of them in any committed file.

### The Home Assistant integration

`custom_components/home_panel/` is a Home Assistant integration (ADR 0053) that puts the panel in the sidebar when it is added from Settings > Devices & services, and takes it out when it is removed. It serves its own `frontend/` folder, a copy of `dist/` that is never committed, at `/home_panel_files/` and registers the panel with `?v=` set to its manifest's version.
It needs Home Assistant 2025.8 or later (the oldest with every call it makes: the options flow reloads it through `OptionsFlowWithReload`, new in 2025.8).
To run a checkout as the integration, build and copy the bundle, then copy or mount `custom_components/home_panel/` into Home Assistant's `custom_components/` folder and restart:

```sh
npm run build
npm run integration:link   # replaces custom_components/home_panel/frontend/ with dist/
```

Home Assistant serves that folder with a month's cache. A release changes the version, so browsers fetch the new entry file. A rebuild at the same version does not: hard-reload the browser after each `integration:link`, or it keeps the old entry file, which imports a `main-<hash>.js` that is no longer there.

Each release attaches it beside `home-panel.zip` as `home-panel-integration.zip`, the name `hacs.json` gives: the folder's files at the root of the zip with `dist/` in `frontend/`, built in the same run as the other zip. `scripts/sync-version.mjs` writes the release's version into `manifest.json`, and a unit test fails when the two disagree. Its icon is in `brand/` (`icon.png`, 256 px, and `icon@2x.png`, 512 px), which Home Assistant reads from the integration's own folder from 2026.3; older versions show a generic icon in Settings. Home Assistant uses the icon where it wants a logo, so there is no separate logo file.

Its Python tooling is kept apart from npm: `pyproject.toml` configures ruff and pytest, and `requirements-test.txt` pins Home Assistant's custom-component test plugin (which pins Home Assistant) and ruff. The CI job `integration` runs the same three commands, only when the integration, its tests or these two files changed:

```sh
python3.13 -m venv .venv && .venv/bin/pip install -r requirements-test.txt
.venv/bin/ruff check && .venv/bin/ruff format --check && .venv/bin/pytest
```

The CI job `hacs` runs Home Assistant's hassfest and HACS's validation when the integration, `hacs.json`, the release or beta workflow or their packaging action (`.github/actions/package-release/`) changed.

### The nightly run against a real Home Assistant

Every night `.github/workflows/nightly.yml` loads the panel in a real Home Assistant, once on its `stable` container tag and once on `beta` (ADR 0056); it can also be started by hand from the Actions tab. It never runs on a pull request.
`npm run real-ha -- start <tag>` (`scripts/real-ha.mjs`) starts `ghcr.io/home-assistant/home-assistant:<tag>` with a made-up house (`test/real-ha/house/configuration.yaml`: three template lights, a generic thermostat, a template weather entity) and the integration with its bundle copied in, then onboards it through Home Assistant's HTTP API, as its own frontend does, rather than by writing `.storage`: an owner user with their person, a long-lived token, the lights put in rooms and the panel's config entry.
`npm run test:real-ha` runs the Playwright project `real-ha` (`playwright.real-ha.config.ts`, the tests in `test/real-ha/`), which signs in with that token, opens `/home-panel` and checks that Home draws its weather card and a tile, that a light's bulb switches the light in Home Assistant, that the frontend's system data round-trips and that Settings says the built version. It records no baselines and is not part of `npm run test:e2e`.
A failure opens the issue "Nightly: the panel fails on Home Assistant <tag>", labelled `needs-triage`, or comments on it while it is open; the run's artifact holds the Playwright report and Home Assistant's log.
To run the same thing with Docker on your machine (port 8123 unless `REAL_HA_PORT` names another):

```sh
npm run build && npm run integration:link
npm run real-ha -- start stable   # or beta; waits for Home Assistant to start and seeds it (a few minutes the first time)
npm run test:real-ha              # the first run needs a browser: npx playwright install chromium
npm run real-ha -- stop           # saves Home Assistant's log to .real-ha/home-assistant.log and removes the container
```

`npm run real-ha -- seed` seeds a fresh Home Assistant that is already running at `REAL_HA_URL` (one installed with pip, say, with `test/real-ha/house/` as its config folder and the integration in its `custom_components/`).

## Credits

The colour palette comes from [Origami](https://github.com/hazymorning/origami) by hazymorning.
Charts are drawn by [ApexCharts](https://apexcharts.com) and automation flows by [Mermaid](https://mermaid.js.org).
The typeface is [Manrope](https://github.com/sharanda/manrope) by the Manrope Project Authors, and code is set in [JetBrains Mono](https://github.com/JetBrains/JetBrainsMono) by the JetBrains Mono Project Authors, both under the SIL Open Font Licence 1.1 and packaged by [Fontsource](https://fontsource.org).
They ship in the release's `fonts/` folder and loads from your own Home Assistant, so the panel never calls Google Fonts: a tablet tells no third party when it opens the dashboard, and the fonts work when the internet is down.
Every shipped library and its licence is listed in [LICENSES.md](LICENSES.md).

## Licence

MIT, see [LICENSE](LICENSE).
