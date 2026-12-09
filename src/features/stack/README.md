# The smart stack

The cards that take turns in the Home card on a tablet and beside the idle clock ([spec 24](../../../docs/specs/24-home.md)): a door left open, lights that stopped answering, a weather warning, the car low at night, presence that froze, the hour before sunrise, the config's reminders, a critical peak or a Hilo challenge, a speaker playing, someone who came or left, today's events in the morning, Away mode, a room's poor air, tomorrow's weather in the evening, the car charging overnight, the internet when it is down, on the backup line or back (spec 28, Home health 4), the last speed test when it was under half the plan (Home health 5), and three fillers (energy today, the network updates waiting in the evening, who's home). The stack is no tab, so the folder has no descriptor: the shell composes `<hp-smart-stack>` on the Home pane and the idle screen (#266, spec 26). The pure half came with #265, the elements with #266, which deleted the legacy stack (`src/stack.js`).

## The folder

```
src/features/stack/
  README.md
  index.ts                 the feature's export: SmartStack (importing it defines the elements)
  ids.ts                   stackIds(store): every id the rules read, once each
  inputs.ts                readStack(states, registries, config, names, {now, fmt, location, forecast, history}): StackInputs
  cards.ts                 RULES: StackRule[] (twenty-three links: the cards, then the Energy, network updates and who's-home fillers); stackCards(inputs, deps): StackCard[]
  rotation.ts              pickStack(cards, now), inHours, reminderLeft, STACK_TURN_MS: the legacy rotation, typed
  model.ts                 stackModel(cards, now, mode, only?): the card for this tick, its place and how many take turns
  loader.ts                StackHistory: the Energy-today filler's three windows through the panel's statistics cache
  outage-history.ts        OutageHistory: the Internet scope's spans at Problem, asked of the cache when that sensor changes (the "Internet back" card)
  card-cache.ts            CardCache: computes the cards again only when an id, the minute, the history, the outages or the forecast changes
  smart-stack.ts           <hp-smart-stack mode="home"|"idle">: the card for this tick, the peek and the dots
  smart-stack.element.css  its own rules (ADR 0019)
  stack-card.ts            <hp-stack-card>: one card's view model drawn, and its tap
  stack-card.element.css   its own rules
```

## The elements

`<hp-smart-stack>` subscribes to `stackIds` (ADR 0012), reads the forecast from the shell's context (ADR 0030) and the history through the statistics cache, and turns every twenty seconds while the page is visible. It says `hp-empty` when it has no card, so the idle screen hides its slot and the clock stands alone (ADR 0031; the guest heard it until #276). `<hp-stack-card>` draws one card with the legacy classes; a tap asks for a tab, a sheet or a sensor's history and lets the event bubble.

## The inputs

`readStack` is the one place that knows which providers the stack reads: the door sensors (`doorMotionSensors`, doors only), the light tiles (`lightAreas`, each with its unavailable lights and whether one is on), the four alert feeds (`readAlerts`), the car (`readCar`), who's home (`presence`, whose `changed` is the person entity's last change) and the frozen iCloud trackers (`frozenPresence`), today's and tomorrow's sun (`sunTimes` at the house's place), Hydro-Québec and Hilo's challenge, the live flow (`powerNow`), the first speaker playing (`speakers`, with the television left out by the legacy `tv()` rule), today's events (`todaysEvents`, titled by their message or their calendar), the Away switch, the rooms' air (`milaRooms` and `rateRoom`), the internet (`homeHealth` and the UniFi line latency, `wanLatency`, read by `internetState`; the `outages` are what `OutageHistory` derived), the forecast folded by day (`foldForecastDays`, the legacy `wxDays` fold) with tonight's condition, and the stack's history. Nothing in it reads the clock: `now` and the formatters are given.

## The rules

Each rule is a named `StackRule {key, run(inputs, deps): StackCard[]}`, in the legacy `stackCards()`'s order; a rule makes no card, one, or one per door, reminder or room. A card is a view model, never HTML: `tone` (red pins itself, amber goes first), `filler`, `icon`, `label`, `color`, `right`, `go` (a tab, a sheet, or a sensor's history), `body` (a list of parts: `big`, `mid`, `chips`, `ring`, `people`, `events`, `nowPlaying`, `bar`, `weather`) and `foot`. The thresholds are named constants copied from the legacy stack: a door open five minutes, lights gone five minutes, the car under forty percent from 21:00 to 6:00, an iCloud tracker silent three hours (the provider's), sixty minutes before sunrise, a person who came or left in thirty minutes, the Morning brief's card from 5:00 to noon (`BRIEF_HOURS`, the core's, shared with the shell's due check; its tap asks for the sheet `brief.sheet` by id, as a feature never imports another), the agenda from 6:00 to 11:00, tomorrow from 17:00, the overnight charge from 21:00 to 7:00, the Energy filler from 8:00 to 21:00 and the who's-home filler from 7:00 to 22:00. Every word is a `stack.*` key, except the sources' brand names (Env. Canada, Hydro-Québec, Hilo) and the units (km, W, kW, kWh), which read the same in both languages (a few are other features' keys the catalog already has: `people.whosHome`, `air.metric.*`, `car.dayShort`, `weather.alerts.kindCount`), and the condition's name is `conditionName`, which moved to `src/core/i18n/` so Weather and the stack share it.

## The internet cards

Three rules over `internetState` (the provider's, `src/providers/home-health.ts`; the stack never recomputes it), each with `go: {tab: 'network'}`, placed after the lights and before the weather warning, so they rank above the Morning brief:

- `internetDown` (key `netdown`): red, for `down` only. The duration is the big figure, in minutes and then in hours with "since {time}"; it ends the moment the state is no longer `down`, which is when the Internet scope leaves Problem. A Recovering issue does not end it (Recovering is no state of the scope sensor), and a scope that cannot be checked is `unknown`, never "down".
- `onBackupLine` (key `netbackup`): amber, for `backup` ("On the backup line", "since 11:18 pm", the moment the lines last changed). The house is online, so it is not "down".
- `internetBack` (key `netback`): no tone, for 30 minutes (`BACK_SHOWN_MS`) after the last span at Problem that lasted more than a minute, once the scope is Healthy (Checking, Warning and Recovering are not back) and the internet is `online`: "Internet back" with "after 12 min". A blip of a minute or less makes no card.

The rule is pure over `outages`, the spans `OutageHistory` read from the scope sensor's state history through the panel's statistics cache. It asks when the sensor's state changes (once per change, the window starting a day before it) and only while that change is under half an hour old, so a quiet house reads no history. For these three cards `stackIds` follows only what `internetState` reads: the Internet scope, the issues, the two web checks, the two line vectors, the two response times and the gateway's line latency (the speed card below adds the last speed test and the plan, never the line's speed now or the drops).

## The speed and the network updates

Two more rules of spec 28 (Home health 5), each with `go: {tab: 'network'}`:

- `speedBelowPlan` (key `netspeed`): amber, placed after the internet cards, when the bridge's last speed test (`health.internet.speedtest`) is under a day old (`SPEED_FRESH_MS`) and its download is under half the plan's (`SPEED_PLAN_SHARE`, strictly: exactly half is no card). The big figure is the test's download in Mb/s, "of 1,000 Mb/s" the plan's, and the card's right-hand corner says when the test ran. A house with no bridge, no test or no plan has no card, and neither has one whose test is above half (the test house's is 612 of 1000). The speed test and the plan reach the stack as the six sensors `speedPlanIds` lists (the provider's), never the line's speed now or the drops.
- `firmwareWaiting` (key `netfirmware`): a filler, from 18:00 up to 22:00 (`FIRMWARE_HOURS`, the one constant that names the window; the hour is `inHours`' half-open one, so 22:00 is out), when the UniFi integration has a firmware update waiting: "2 network updates waiting". It counts the updates that are available, an update that is installing included, as the Network page does. It sits after the Energy filler and before who's home, so the fillers take turns in that order. The updates are `StackInputs.updates` (`unifiUpdates`, the provider's), and `stackIds` follows `unifiUpdateIds`. The test house has one update waiting, so an evening clock would show this filler; its harness clock is 14:00, outside the window, and the speaker that plays keeps every filler out of the rotation anyway.

## The rotation and the model

`rotation.ts` is the legacy rotation typed: every twenty seconds the next card of the pool, where the pool is the red cards when there are any, else the cards that are not fillers, else the fillers, amber first and then in the chain's order. `stackModel(cards, now, mode)` drops the who's-home filler in the Home card (the Who's home chips sit right above it) and picks.

## The history

`StackHistory` asks the three windows Energy's card asks (`powerWindows`' `hour7`, `today` and `meter33`), so the panel-wide cache answers it from theirs, and derives today's hourly flow and the meter's totals.

Under StandBy (spec 46) the frame recolours this element through tokens and a blend layer; nothing here knows.

Beside the Now Playing scene (spec 47) the idle screen sets `only="attention"`: only the cards with a tone (red or amber) take turns, so the music card and the fillers wait by the same rule; the cards are not computed again, only picked again, and the stack says `hp-empty` when none is left.

On a tablet's Home under glass the shell's `<hp-home-stack>` hands the stack the Home sentence's tiles as `lead` (ADR 0076): Status, Car, Doors and Lights, made by the live feature and turned into cards by the shell, so neither feature imports the other. They go before the rules' cards and take their turns by the same rotation (the Status tile is amber while something needs attention); `idle_stack.enabled: false` turns them off with the rest.
