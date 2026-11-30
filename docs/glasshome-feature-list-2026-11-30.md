# GlassHome 1.5: feature list

Date: 2026-11-30. An inventory of what GlassHome does, read from its public site, as the input to
[glasshome-parity-plan-2026-11-30.md](glasshome-parity-plan-2026-11-30.md). Each feature has an id (G-…) so that the plan, the
sketches and the website plan can point at it.

## What was read, and what was not

Read: the home page, the pricing page, the roadmap, the Dash changelog (verbatim from 1.5.1 back to 1.4.0, summarised before
that), the docs introduction, the install guide, the kitchen-tablet guide, People & access, Remote access, Widget security,
the Widget SDK page, Tiles & Sheets, the Themes, Materials and Dashboards galleries, the first third of `llms-full.txt`
verbatim (glossary, FAQ, setup guides) and a summary of the rest, and the release announcement on Reddit as the owner pasted it.

Not read, so nothing below relies on it:

- **The live demo** (`demo.glasshome.app`). It is a JavaScript app and returned an empty shell to a text fetch; no browser was
  available. What the demo holds is taken from the docs' description of it (G-93).
- **The widget catalog** (`/widgets`). The list is loaded by script. Widget names below come from the home page and from the
  Dashboards gallery, which names the widgets each shared dashboard uses. The split of the 299 widgets by kind is unknown.
- **The Reddit comments**, the GitHub repositories and the Discord.

Confidence: "verbatim" facts are quoted from a page; facts marked _(summary)_ came through a model summary of a long page and
should be checked before anything is built on them.

## GlassHome in one paragraph

GlassHome ("Dash") is a separate web app that runs beside Home Assistant on its own port (3123), installed as a Home Assistant
app (add-on), a Docker image or an Umbrel app. It connects to Home Assistant over WebSocket and keeps its own users, dashboards
and settings in a local SQLite database. Everything on screen is a widget placed on a grid by hand, with no YAML. The dashboard
app is closed source and free; the widget SDK, CLI, UI kit and official widgets are open. A one-time PRO licence (US$39.99) adds
community widgets, saving and sharing themes, and reaching the dashboard on a public address. Version 1.5.0 (2026-11-28) added
an Android app, a dock of dashboards and a sealed sandbox for every widget. The site counts 299 widgets, 245 of them published
by the community, from 24 creators.

## Features

Tier: F = free, P = needs PRO, blank = not stated.

### Dashboards, layout and editing

| Id   | Feature                    | Detail                                                                                                                                             | Tier |
| ---- | -------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- | ---- |
| G-01 | Everything is a widget     | A dashboard is a grid of widgets added from a library and set up on screen. No YAML anywhere; all settings live in the app                         | F    |
| G-02 | Edit mode by long press    | Hold the dock (about half a second), or the background, to edit. Leaves edit mode on Done, another hold, Escape or three idle minutes              | F    |
| G-03 | Move and resize            | Drag a widget to move it, pinch (or handles) to resize it, drag it onto another dashboard in the dock                                              | F    |
| G-04 | Four layouts per dashboard | Phone (4 columns), Tablet (8), Desktop (12) and Wide screen (16, from 1480 px, for monitors and TVs). Each keeps its own positions _(summary)_     | F    |
| G-05 | Several dashboards         | Any number of dashboards. Seven starter layouts: Home, Living room, Kitchen, Bedroom, Hallway, Outside, Energy; or start empty                     | F    |
| G-06 | Dock                       | A bar holding every dashboard a person may see. Bottom on a phone, left or right edge on wider screens. Each person can reorder it, hide items and | F    |
|      |                            | add their own links. A "+" slot adds a dashboard                                                                                                   |      |
| G-07 | Swipe between dashboards   | One or two fingers, and a trackpad                                                                                                                 | F    |
| G-08 | Per-widget settings        | Entities, size and look, edited in a settings dialog built from the widget's own schema (text, number, toggle, choice, entity, area pickers)       | F    |
| G-09 | Header is a widget         | The header can be moved, resized or removed like anything else                                                                                     | F    |
| G-10 | Tile gestures              | Tap acts, a sideways slide sets the main value, hold opens the widget's sheet. A tile without a sheet answers a hold with a small shake            | F    |
| G-11 | Sheets                     | A detail view that grows out of the tile on a wide screen and slides up on a phone, wearing the tile's icon, colour and picture                    | F    |
| G-12 | Scroll wheel               | On a computer the wheel changes a widget's main value (dims a light); not on blinds or garage doors. Optional "hold Shift" setting _(summary)_     | F    |
| G-13 | Notification area          | A notification area above the dock (1.5.0-rc.3). What it shows was not read                                                                        |      |

### Widgets

| Id   | Feature                   | Detail                                                                                                                                               | Tier |
| ---- | ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- | ---- |
| G-20 | Official widgets          | About 21 _(summary)_. Named on the site: Clock, Weather, Weather Hero, Light, Lights by Room, Switch, Media player, Climate, Lock, Cover / garage    | F    |
|      |                           | door, Area, Room Board, Energy (flow, electricity grid, balance), Sensor, Binary sensor, Fan / purifier, Security, Scenes, Appliance, Chips, Header, |      |
|      |                           | Calendar, Calendar Week, Person, Camera, Picture frame                                                                                               |      |
| G-21 | Community widgets         | 245 published. Named in shared dashboards: Room, Pulse (now playing), Level Bar, Alarm Panel, EV Status, EV Charge, Battery Watch, Batteries, Todo,  | P    |
|      |                           | Pool, Leak Guard, Scene Area, TV Remote, Janus (calendar week). No floor plan, vacuum or 3D widget was seen on any page read                         |      |
| G-22 | Light control             | On/off, brightness, a colour row, a warm-to-cool bar and a colour disc. A group shows how many are on and switches them together                     | F    |
| G-23 | Climate control           | Thermostat dial, HVAC and fan modes, presets, a heat/cool range slider, humidity; also water heaters, humidifiers and valves                         | F    |
| G-24 | Media                     | Now playing with transport controls and album art (Music Assistant, Spotify, Plex, Jellyfin), and browsing a music library to play from it           | F    |
| G-25 | Cameras                   | Live video with a fallback chain (WebRTC, HLS, MJPEG, snapshot) _(summary)_, a talk button for cameras with a microphone, hold for full screen       | F    |
| G-26 | Locks, covers, garage     | Dedicated widgets. Locks in a group unlock one at a time _(summary)_                                                                                 | F    |
| G-27 | Sensors and history       | A value with its trend, minimum, average and maximum, and a line or bar chart of its history                                                         | F    |
| G-28 | Energy                    | Energy flow, grid, and a solar and battery balance; energy totals                                                                                    | F    |
| G-29 | Weather                   | Current conditions and forecast, an animated weather widget                                                                                          | F    |
| G-30 | Calendar and to-do        | Calendar, a week view, and an interactive to-do list on a Home Assistant `todo` entity (the shopping list on the kitchen wall)                       | F/P  |
| G-31 | Rooms                     | Area widget with the room's photo; Room Board: the room on the left and everything it measures on the right                                          | F/P  |
| G-32 | People and scenes         | Person widget; Scenes widget                                                                                                                         | F    |
| G-33 | Picture frame and gallery | A household picture library (250 MB, 500 pictures) that widgets and wallpapers draw from, with a Media section in Settings to manage it _(summary)_  | F/P  |
| G-34 | Widget previews           | Every widget is pictured in light and dark before it is installed                                                                                    | F    |
| G-35 | Widget updates            | An Update button, automatic updates and a rollback to an earlier version                                                                             | P    |
| G-36 | A broken widget is alone  | One failing widget cannot take the dashboard down; widgets run off the main thread                                                                   | F    |

### Widget platform (store, SDK, sandbox)

| Id   | Feature           | Detail                                                                                                                                              | Tier |
| ---- | ----------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- | ---- |
| G-40 | Widget store      | A registry ("Hub") of 299 widgets with scopes (`@publisher/name`), Official and Community badges, download counts                                   | P    |
| G-41 | Permission prompt | At install, the widget's wants are listed in plain words ("Climate wants to: Control your thermostat"). An update that wants more asks again        | F    |
| G-42 | Per-widget access | A widget allowed one device can only act on that device                                                                                             | F    |
| G-43 | Sealed sandbox    | Since 1.5 every widget runs in QuickJS compiled to WebAssembly: no DOM, no network, no storage, capped CPU and memory, one context per widget.      | F    |
|      |                   | The Home Assistant token never reaches the browser. Stated limits: live video can leave home, and nobody reviews every widget's code yet            |      |
| G-44 | Widget SDK        | `@glasshome/widget-sdk` on npm, SolidJS: `defineWidget` with a manifest, a config schema, a migration and a component; hooks for entities, history, | F    |
|      |                   | statistics, forecast, camera, services, gestures and reduced motion; tile and sheet building blocks                                                 |      |
| G-45 | Widget CLI        | `@glasshome/widget-cli`: scaffold, build, validate, publish                                                                                         | F    |
| G-46 | Open ecosystem    | Open repositories for the widgets, SDK, UI kit, sync layer, CLI, Home Assistant types and widget contract. The dashboard app itself is closed       |      |
| G-47 | Built with an LLM | Docs offer "Open in ChatGPT" and "Open in Claude", `llms.txt` and `llms-full.txt`; a user reports building two widgets with ChatGPT in a day        |      |
| G-48 | Developer Mode    | Admin only. Adds Edit, Controls and Debug tabs to sheets _(summary)_                                                                                | F    |

### Look: themes, materials, backgrounds

| Id   | Feature            | Detail                                                                                                                                         | Tier |
| ---- | ------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------- | ---- |
| G-50 | Nine themes        | Midnight Glass, Monochrome Pro, Tide, Forest Zen, Liquid Glass, Sunrise Studio, Lavender Dreams, Chalkboard, Retrowave; each in light and dark | F    |
| G-51 | Five materials     | Glass, Frosted, Paper, Neon, Chalk: how a surface is drawn, independent of the theme's colours                                                 | F    |
| G-52 | Creator studio     | Pick the background, accent, glass tint, corners and material and watch the dashboard recolour. Free to try, PRO to save                       | P    |
| G-53 | Own photo          | Your own picture as the background (uploading needs PRO _(summary)_)                                                                           | P    |
| G-54 | Dark on a schedule | Dark mode follows the sunset or set times                                                                                                      | F    |
| G-55 | Per-person look    | Each person has their own theme, main dashboard, dock, blur and dark mode, with "Use home's" to fall back                                      | F    |
| G-56 | Blur switch        | Blur on, off, or a "Performant" blur for slow tablets                                                                                          | F    |
| G-57 | Sharing            | Themes, materials and whole dashboards can be saved as files, published to a gallery with filters and download counts, and installed from it   | P    |
| G-58 | Icon sets          | Iconify icons (Material Design Icons and others), loaded offline                                                                               | F    |

### People, access and wall tablets

| Id   | Feature              | Detail                                                                                                                                                | Tier |
| ---- | -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- | ---- |
| G-60 | Roles                | Owner, Admin, Member, with guardrails (nobody edits their own access)                                                                                 | F    |
| G-61 | Access per person    | Rooms (whole home or chosen rooms), Control or look only, each dashboard Off / View / Edit, and an end date. Locks, alarm, cameras and garage are off | F    |
|      |                      | by default. Three starting points: Everything, Chosen rooms, "Look, don't touch". Enforced on the server, applied within a second                     |      |
| G-62 | Invite by link       | A local account by a link that works once and expires in seven days, or a QR code                                                                     | F    |
| G-63 | Pair a shared tablet | The tablet shows a six-digit code that an admin types on a phone; the tablet becomes a member of its own with its own access and start dashboard      | F    |
| G-64 | Sign in without HA   | A name and password for wall tablets, with a ten-minute lockout after eight wrong tries                                                               | F    |
| G-65 | Wall tablet preset   | Screen stays on, sleeps after two minutes untouched, rests from 23:00 to 06:30                                                                        | F    |
| G-66 | Sleep and wake       | Sleep after 1 to 30 minutes or never; while asleep show black, a clock (which shifts each minute against burn-in) or a dimmed dashboard; a night      | F    |
|      |                      | window where only a touch wakes; wake when a Home Assistant presence sensor sees someone; full screen                                                 |      |
| G-67 | Audit line           | GlassHome keeps its own record of who did what, since Home Assistant's logbook only sees one login                                                    | F    |

### Apps, install and access from outside

| Id   | Feature            | Detail                                                                                                                                             | Tier |
| ---- | ------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------- | ---- |
| G-70 | Two-minute install | A Home Assistant app (add-on repository), a Docker image, or Umbrel. Home Assistant is found on the network by itself; one sign-in                 | F    |
| G-71 | Android app        | On the Play Store since 1.5. Type the address once; away from home it switches to the remote address. Can be the tablet's Home app, opens at boot, | F    |
|      |                    | recovers from a frozen page. No iOS app: iPhone and iPad use the browser                                                                           |      |
| G-72 | Remote access      | Not through Nabu Casa. Free through a VPN or a reverse proxy on a home address; PRO for a public address (Cloudflare Tunnel, Tailscale name).      | F/P  |
|      |                    | Admins add each trusted address                                                                                                                    |      |
| G-73 | Works offline      | The dashboard loads with the internet unplugged; no telemetry, no cloud relay, dashboards stored locally                                           | F    |
| G-74 | Beta channel       | An "Edge" app on its own port beside the stable one, with a ribbon showing the version                                                             | F    |
| G-75 | Tested devices     | iPhone, iPad (iPadOS 16 and 17 too), Android, Shelly Wall Display, Linux kiosks (Cog, GNOME Web), TVs through the wide layout                      | F    |
| G-76 | Not inside HA      | It never appears in the Home Assistant sidebar: "ingress will never be supported"                                                                  |      |

### First run, help and quality

| Id   | Feature          | Detail                                                                                                                  | Tier |
| ---- | ---------------- | ----------------------------------------------------------------------------------------------------------------------- | ---- |
| G-80 | Welcome screen   | "Continue with Home Assistant" or "Look around first"; clear error messages when the address is wrong                   | F    |
| G-81 | Guided tour      | On first open, in chapters that can be replayed from Settings                                                           | F    |
| G-82 | What's new       | A slideshow after each update                                                                                           | F    |
| G-83 | Empty state      | "Add your first widget" and "Browse library"                                                                            | F    |
| G-84 | Accessibility    | Screen-reader labels, keyboard focus and tabbing in dialogs, reduced motion                                             | F    |
| G-85 | Performance work | Widgets off the main thread, a "Performant" blur, engine download cut to a sixth, iPhone load about halved              | F    |
| G-86 | Diagnostics      | "Copy diagnostics" names the widget that kept the page busy; a "Report a problem" guide                                 | F    |
| G-87 | Languages        | English only today. French and Spanish, per person, are planned for 1.6                                                 |      |
| G-88 | "The assistant"  | Named once as admin only in People & access; not described anywhere that was read. No voice or AI feature is advertised |      |

### Project and community

| Id   | Feature        | Detail                                                                                                                                             |
| ---- | -------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| G-90 | Marketing site | One long page: hero with an animated tile grid, widgets, wall tablet, household, themes, widget strip, community, open source, roadmap, install,   |
|      |                | pricing, guides, FAQ. Built with Astro                                                                                                             |
| G-91 | Manual         | Task guides with step counts, search, "copy as Markdown", an RSS changelog, `llms.txt`                                                             |
| G-92 | Community      | Discord, 40k widget downloads, 300 releases, a public roadmap, three comparison blog posts, a written ethos                                        |
| G-93 | Demo home      | A hosted demo with its own sun and weather, seven dashboards, a family, a kitchen tablet and a live front-door camera; reset on demand _(summary)_ |
| G-94 | Pricing        | Free forever for the app, official widgets and nine themes; PRO US$39.99 once, 30-day refund, one licence per home                                 |

## Sources

- `https://glasshome.app/` and `/pricing`, `/roadmap`, `/themes`, `/materials`, `/dashboards`
- `https://glasshome.app/docs/dash`, `/docs/dash/changelog`, `/docs/dash/guides/install-on-home-assistant`,
  `/docs/dash/guides/kitchen-tablet`, `/docs/dash/people-and-access`, `/docs/dash/remote-access`, `/docs/dash/widget-security`
- `https://glasshome.app/docs/widgets/widget-sdk/`, `/docs/widgets/widget-sheets`
- `https://glasshome.app/llms-full.txt` (generated 2026-11-30)
- The 1.5 announcement on r/homeassistant, as pasted by the owner
