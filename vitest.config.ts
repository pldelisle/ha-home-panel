// Unit tests only: Playwright's specs live in test/e2e and are run by playwright.config.ts,
// which only matches *.spec.ts.
import {defineConfig} from 'vitest/config';
import {define} from './vite.config';

export default defineConfig({
  define, // the build's own constants (src/shell/home-panel.ts reads __VERSION__), so the two configs cannot drift
  test: {
    include: ['test/unit/**/*.test.{mjs,ts}'],
    environment: 'node',
    benchmark: {include: ['test/bench/**/*.bench.ts']},
    coverage: {
      provider: 'v8',
      // the elements and src/ui/controllers/** are humble objects, proven by the harness (ADR 0005), so they are not listed
      include: [
        'src/core/**/*.ts',
        'src/providers/**/*.ts',
        'src/features/*/{ids,inputs,model,rules,tiles,history,scenes,commands,colour,flow-layout,water-chart,charts,sankey-layout,schedule,checks,order,layout,state,traces,sentences,timeline-layout,graph,mermaid-def,outcome,reason,outcome-text,activities,done,cards,moon,sheet-chart,sheet-days,sheet-data,sun-sheet,moon-sheet,rotation,card-cache,glance,catalog,period,plan,instructions,evaluate,meter,compare,degree-days,sources,weather,energy,costs,uses,rhythm,outside,indoor,inside,year,appliances,appliance-words,storage,storage-words,utilities,gas,utility-words,figures,figure-words,observations,summary,about,seen,notes,rings,rings-layout}.ts', // the pure files; the elements are proven by the harness
        'src/features/stack/loader.ts', // the same, for the smart stack's Energy-today filler
        'src/features/stack/outage-history.ts', // the smart stack's "Internet back" history, a controller over the statistics cache tested with a fake cache, store and host
        'src/features/ask/scope.ts', // the Ask scope's pure functions (spec 36): the resolver, the scoped catalog, the opening plan and the scoped suggestions
        'src/features/ask/loader.ts', // the Ask sheet's controller over the AI Task and the statistics cache, tested with a fake API client, cache and host; the sheet that mounts it is proven by the harness
        'src/features/live/loader.ts', // a controller over the statistics cache through the kit's WindowedHistory, tested with a fake cache, store and host
        'src/features/brief/{today,window,slept,loader}.ts', // the Morning brief's two chains of rules, its sleep window and its loader over the kit's WindowedHistory (spec 34); its sheet is proven by the harness
        'src/features/car/controls.ts', // the controls' view: strings and flags from the inputs, the held values and the draft; the two cards that call it are proven by the harness
        'src/features/car/keys.ts', // the overlay keys, one typed function each; proven through the commands' and the controls' unit tests
        'src/features/car/loader.ts', // a controller over the statistics cache, tested with a fake cache, store and host; the pane that mounts it is proven by the harness
        'src/features/car/map.ts', // the map's loader and mount over the frontend's helpers, tested with a fake page; the element that holds it is proven by the harness
        'src/features/quebec-grid/{dashboard,kinds,sheets,loader}.ts', // the Québec grid's bar, layout, kinds, sheet id and loaders (spec 55): pure functions, and controllers tested with a fake cache and host; the three elements that draw them are proven by the harness
        'src/features/network/map.ts', // the network map's layout and its sentence, pure functions over the equipment (spec 27); <hp-network-map> that draws them is proven by the harness
        'src/features/network/{wifi-history,ap-sheet-model}.ts', // a Wi-Fi network's history (the series, the figures, the words and the chart's options) and an access point's sheet worded, pure functions (spec 27, Network 16); <hp-network-tile-history> and <hp-ap-sheet> that draw them are proven by the harness
        'src/features/network/internet-history.ts', // the Internet detail's sensors, series, options and sparkline, pure functions (spec 27, Network 15); the sheet and the card that draw them are proven by the harness
        'src/features/network/internet-loader.ts', // the Internet detail's loader over the statistics cache, tested with a fake cache; the sheet and the card that mount it are proven by the harness
        'src/features/network/connections/{link,model,layout,words}.ts', // the connection map's classifier, model, layout and words (spec 54): how each device reaches Home Assistant, the tree under it with its filters, count nodes, paths and search, where each node is drawn and what each says, pure functions over the registries; the sheet that draws them comes with its own ticket
        'src/features/security/{door-view,door-view-controller}.ts', // the door view's rule (pure) and its controller, tested with a fake store, host and timers (spec 32)
        'src/features/climate/sender.ts', // a controller over the overlay and the runner, tested with fakes and a fake clock; its two elements are proven by the harness
        'src/features/climate/{trends,room-list}.ts', // the Climate list's trends and rows, pure functions over the inputs and the recorder's means; <hp-climate-rooms> is proven by the harness
        'src/features/climate/notes-loader.ts', // the rooms' anomaly notes over the kit's WindowedHistory, tested with a fake cache, store and host; the elements that mount it are proven by the harness
        'src/devices/calendar-agenda.ts', // a controller over the API client, tested with a fake client, store and host; the sheet that mounts it is proven by the harness
        'src/devices/{locks,covers,switches,fans,vacuums,todos,calendars,leaks,batteries,pins,pin-history,alarms,timers,humidifiers,water-heaters,valves,overview,reads}.ts', // the device layer's pure models (spec 31); its elements are proven by the harness
        'src/ui/{ranges,seg-keys,entity-picker-keys,picker-options,steps,thin-axis,toast-schedule,tile-slide,device-tile-view,object-keys,detent,haptics,ask-about-view}.ts', // the kit's pure files; its elements are proven by the harness
        'src/ui/commands.ts', // the command layer: the runner, the store and its controller are tested with fakes (ADR 0023)
        'src/ui/overlay-store.ts',
        'src/ui/controllers/{optimistic,armed,windowed-history,system-data,ask-about-press,frame-resize}.ts',
        'src/ui/styles/host.ts',
        'src/ui/styles/glass-properties.ts',
        'src/shell/features.ts',
        'src/shell/brief-due.ts', // whether the Morning brief is due at a wake, a pure decision
        'src/shell/first-run.ts', // the quiet screen and which first-run sheet is due (spec 42), pure decisions
        'src/shell/saved-config.ts', // the saved config's read and the first draw's wait, a state holder tested with a fake read and fake timers
        'src/shell/ask-watch.ts', // the Ask button's watch of the AI Task entity, a controller tested with a fake store and host
        'src/shell/room-parts.ts', // a room view's items, its subjects' blocks and its library's first group, pure functions over the descriptors
        'src/shell/library.ts', // what the library lists and how its search narrows it, a pure function over the registry's keys
        'src/shell/edit-mode.ts', // edit mode's transition table and its controller; the host is a stub, no element is mounted
        'src/shell/{entity-marks,house-image}.ts', // House settings' entity marks and house picture (spec 42, Install 10), pure functions over the form's model; their element is proven by the harness
        'src/features/media/scene-item.ts', // the scene kind of the item registry: its rules and its template, tested with a store over a house; the tile it draws is proven by the harness
        'src/features/{devices/device-kind,devices/sensor-kind,devices/room-heading-kind,automations/kinds,lights/light-kind,security/camera-kind}.ts', // the device, sensor, light and camera kinds of the item registry (spec 40, C10), a room's heading on the Devices page and the Automations cards (spec 44, Dashboards 12): the same, each over a house
        'src/shell/sheets.ts', // the ids of the shell's own sheet and popup, constants only
        'src/shell/home-line.ts', // the line under the greeting and the Home heading, a pure model
        'src/shell/home-tiles.ts', // the table of the six glance tiles: ids and readers, no element
        'src/shell/idle-timer.ts', // the table and its controller; the host is a stub, no element is mounted
        'src/shell/kiosk.ts', // Kiosk's controller: the sidebar event and the wake lock, with a stub host, a fake lock and a fake document
        'src/shell/drift.ts',
        'src/shell/sky.ts',
        'src/shell/upcoming.ts',
        'src/shell/appearance-rules.ts',
        'src/shell/material-scheme.ts',
        'src/shell/document-background.ts',
        'src/ui/icons.ts',
        'src/ui/events.ts',
        'src/ui/lens.ts',
        'scripts/lib/anonymise.mjs',
        'scripts/lib/ask-suite.mjs', // the recorded-model suite's pure half: judging a reply, the score, the problems of a recording
      ],
      // the one module that names the library is a vendored lib, loaded by the lazy chunk and proved by chunks.spec.ts: not our code, not a legacy file
      exclude: ['src/core/apex-lib.ts'],
      reporter: [['text', {skipFull: false}], 'html'], // skipFull false lists the files at 100 percent too
      // the phase-2 gate: every statement in the core is tested (CI runs `npm test -- --coverage`); phase 3 holds the providers,
      // each feature's model, ids, inputs, tiles and history, and the kit's ranges to the same line
      thresholds: {
        // the floor is the total across every included file (Vitest's global threshold covers all of them, even those a glob below also
        // names), so it bites when the sum slips, whatever each file's own line says: never lower
        statements: 100,
        functions: 100,
        lines: 100,
        branches: 98,
        'src/core/**/*.ts': {statements: 100},
        'src/providers/**/*.ts': {statements: 100},
        'src/features/*/{ids,inputs,model,rules,tiles,history,scenes,commands,colour,flow-layout,water-chart,charts,sankey-layout,schedule,checks,order,state,traces,sentences,timeline-layout,graph,mermaid-def,activities,done,cards,moon,sheet-chart,sheet-days,sheet-data,sun-sheet,moon-sheet,rotation,card-cache,glance,catalog,period,plan,instructions,evaluate,meter,compare,degree-days,sources,weather,energy,costs,uses,rhythm,outside,indoor,inside,year,appliances,appliance-words,storage,storage-words,utilities,gas,utility-words,figures,figure-words,observations,summary,about,seen,notes,rings,rings-layout}.ts':
          {
            statements: 100,
          },
        'src/features/quebec-grid/{dashboard,kinds,sheets,loader}.ts': {statements: 100},
        'src/features/car/controls.ts': {statements: 100},
        'src/features/car/keys.ts': {statements: 100},
        'src/features/ask/loader.ts': {statements: 100},
        'src/features/ask/scope.ts': {statements: 100},
        'src/features/live/loader.ts': {statements: 100},
        'src/features/stack/loader.ts': {statements: 100},
        'src/features/stack/outage-history.ts': {statements: 100},
        'src/features/car/loader.ts': {statements: 100},
        'src/features/car/map.ts': {statements: 100},
        'src/features/network/internet-history.ts': {statements: 100},
        'src/features/network/internet-loader.ts': {statements: 100},
        'src/features/network/connections/{link,model,layout,words}.ts': {statements: 100},
        'src/features/security/door-view.ts': {statements: 100, branches: 100},
        'src/features/security/door-view-controller.ts': {statements: 100},
        'src/features/climate/sender.ts': {statements: 100},
        'src/features/climate/notes-loader.ts': {statements: 100},
        'src/features/climate/{trends,room-list}.ts': {statements: 100},
        'src/devices/calendar-agenda.ts': {statements: 100},
        'src/devices/{locks,covers,switches,fans,vacuums,humidifiers,water-heaters,valves,alarms,timers,todos,calendars,leaks,batteries,pins,pin-history,overview,reads}.ts':
          {
            statements: 100,
          },
        'src/ui/ranges.ts': {statements: 100},
        'src/ui/seg-keys.ts': {statements: 100},
        'src/ui/steps.ts': {statements: 100},
        'src/ui/tile-slide.ts': {statements: 100},
        'src/ui/device-tile-view.ts': {statements: 100},
        'src/ui/ask-about-view.ts': {statements: 100},
        'src/ui/object-keys.ts': {statements: 100},
        'src/ui/thin-axis.ts': {statements: 100},
        'src/ui/toast-schedule.ts': {statements: 100},
        'src/ui/commands.ts': {statements: 100},
        'src/ui/overlay-store.ts': {statements: 100},
        'src/ui/controllers/optimistic.ts': {statements: 100},
        'src/ui/controllers/armed.ts': {statements: 100},
        'src/ui/controllers/windowed-history.ts': {statements: 100},
        'src/ui/controllers/system-data.ts': {statements: 100},
        'src/ui/controllers/ask-about-press.ts': {statements: 100, branches: 100},
        'src/ui/controllers/frame-resize.ts': {statements: 100},
        'src/ui/styles/host.ts': {statements: 100},
        'src/ui/styles/glass-properties.ts': {statements: 100},
        'src/shell/drift.ts': {statements: 100},
        'src/shell/first-run.ts': {statements: 100, branches: 100},
        'src/shell/features.ts': {statements: 100},
        'src/shell/ask-watch.ts': {statements: 100},
        'src/shell/saved-config.ts': {statements: 100, branches: 100},
        'src/shell/library.ts': {statements: 100, branches: 100},
        'src/shell/room-parts.ts': {statements: 100, branches: 100},
        'src/shell/edit-mode.ts': {statements: 100},
        'src/shell/{entity-marks,house-image}.ts': {statements: 100, branches: 100},
        'src/features/media/scene-item.ts': {statements: 100},
        'src/features/{devices/device-kind,devices/sensor-kind,devices/room-heading-kind,automations/kinds,lights/light-kind,security/camera-kind}.ts':
          {
            statements: 100,
          },
        'src/shell/sheets.ts': {statements: 100, branches: 100},
        'src/shell/home-line.ts': {statements: 100},
        'src/shell/home-tiles.ts': {statements: 100},
        'src/shell/idle-timer.ts': {statements: 100, branches: 100},
        'src/shell/sky.ts': {statements: 100},
        'src/shell/upcoming.ts': {statements: 100},
        'src/shell/appearance-rules.ts': {statements: 100},
        'src/shell/material-scheme.ts': {statements: 100},
        'src/shell/document-background.ts': {statements: 100},
        'src/ui/icons.ts': {statements: 100},
        'src/ui/events.ts': {statements: 100},
        'src/ui/lens.ts': {statements: 100},
        'scripts/lib/anonymise.mjs': {statements: 100},
        'scripts/lib/ask-suite.mjs': {statements: 100},
      },
    },
  },
});
