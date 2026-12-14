// The one reader of a test house: resolves its time markers, adds its automations' entities, and answers what the registry
// and recorder would. The harness and `fakeHass.fromHouse` both call it, so a model test and a screenshot see the same house.
// Pattern: interpreter over plain data (Gamma et al., Interpreter, kept to one reading function); a house is data, this is its only reader.
// Must not: read the real clock (it takes `now`), touch the DOM or the page, or keep state between two readings.
import {stateOf} from './build.mjs';
import {dayStart, nextAtMs, resolveTimes} from './clock.mjs';

/** The names a French-speaking household gives the five areas, as Home Assistant would hold them (the harness's `french_areas=1`). */
export const FRENCH_AREA_NAMES = {
  living_room: 'Salon',
  office: 'Bureau',
  bedroom: 'Chambre',
  garage: 'Garage',
  kitchen: 'Cuisine',
};

/** The house with its areas, and the thermostats named after them, carrying the French names. */
function inFrench(house) {
  const areas = structuredClone(house.areas),
    states = {...house.states};
  for (const [id, name] of Object.entries(FRENCH_AREA_NAMES)) {
    if (areas[id]) areas[id].name = name;
    const thermostat = states[`climate.${id}`];
    if (thermostat)
      states[thermostat.entity_id] = {...thermostat, attributes: {...thermostat.attributes, friendly_name: name}};
  }
  return {...house, areas, states};
}

/** `HH:MM` today in the house's day, as an instant. */
const todayAt = (t0, hhmm) => {
  const [h, m] = hhmm.split(':').map(Number);
  return t0 + h * 3600e3 + m * 60e3;
};

/**
 * The automations as the harness has always served them: each one's entity (last triggered at its run's start, hours
 * apart through the day), and one finished run today with a trace of its steps. Returns the entities and the replies.
 * An entry may say how its run ended (spec 35), `run: {execution, results, error, lastStep, at}`: `execution` is the row's
 * and the trace's `script_execution` (`finished` by default); `results` maps a trace path to the `result` recorded there
 * (a path the config has not, such as `condition/0/entity_id/0`, is added); a stopped run (`failed_conditions`) writes no
 * action and leaves `last_triggered` unset, as Home Assistant does; an `error` ends at `lastStep` with `error` on it; `at`
 * (`HH:MM`) moves the start. An entry with `noRun` may say `off: true` and `changedAt: 'HH:MM'` (today): its state and
 * its `last_changed`, what a missed run's cause reads. With none of these keys an entry is served as it always was.
 */
function automationRuns(automations, now, timeZone) {
  const t0 = dayStart(now, timeZone),
    iso = ms => new Date(ms).toISOString(),
    entities = [],
    list = [],
    traces = {};
  automations.forEach((c, i) => {
    const how = c.run ?? {},
      execution = how.execution ?? 'finished',
      start = how.at ? todayAt(t0, how.at) : t0 + (7 + i * 5) * 3600e3,
      run_id = 'r' + i;
    if (c.noRun) {
      // an automation with no run stored since Home Assistant started (its flow has no subtitles)
      const entity = stateOf(c.entity_id, c.off ? 'off' : 'on', {
        id: c.config.id,
        friendly_name: c.config.alias,
        last_triggered: null,
        current: 0,
        mode: c.config.mode,
      });
      if (c.changedAt) entity.last_changed = entity.last_updated = iso(todayAt(t0, c.changedAt));
      entities.push(entity);
      return;
    }
    const stopped = execution === 'failed_conditions',
      results = how.results ?? {};
    const trace = {
      'trigger/0': [{path: 'trigger/0', timestamp: iso(start), changed_variables: {trigger: {idx: '0'}}}],
    };
    const conditions = c.config.conditions || [];
    conditions.forEach((x, j) => {
      trace[`condition/${j}`] = [{path: `condition/${j}`, timestamp: iso(start + 300), result: {result: true}}];
    });
    const errorAt = execution === 'error' ? (how.lastStep ?? 'action/0') : null;
    if (!stopped)
      for (const [j] of c.config.actions.entries()) {
        const path = `action/${j}`;
        trace[path] = [{path, timestamp: iso(start + 600 + j * 300)}];
        if (path === errorAt) {
          trace[path][0].error = how.error ?? 'Error';
          break;
        }
      }
    for (const [path, result] of Object.entries(results)) {
      const step = trace[path]?.[0] ?? {path, timestamp: iso(start + 400)};
      trace[path] = [{...step, result}];
    }
    const lastCondition = conditions.length ? `condition/${conditions.length - 1}` : 'trigger/0';
    const summary = {
      item_id: c.config.id,
      run_id,
      domain: 'automation',
      state: 'stopped',
      script_execution: execution,
      timestamp: {start: iso(start), finish: iso(start + 2000)},
      trigger: 'test',
      last_step: how.lastStep ?? (stopped ? lastCondition : (errorAt ?? `action/${c.config.actions.length - 1}`)),
    };
    if (how.error) summary.error = how.error;
    list.push(summary);
    traces[c.config.id + '/' + run_id] = {...summary, trace, config: c.config};
    entities.push(
      stateOf(c.entity_id, 'on', {
        id: c.config.id,
        friendly_name: c.config.alias,
        // Home Assistant sets it only when the conditions pass
        last_triggered: stopped ? null : iso(start),
        current: 0,
        mode: c.config.mode,
      }),
    );
  });
  return {entities, list, traces};
}

/** How far apart the recorder's points are, and how many the panel gets, for each period (an unknown period reads as a day). */
const PERIODS = {
  '5minute': {step: 3e5, n: 300, aligned: true},
  hour: {step: 36e5, n: 170, aligned: true},
  day: {step: 864e5, n: 60, aligned: false},
};

/** The Air sensors' own ranges, `[base, swing]` by id: the purifier's and the station's only, so no other entity's curve moves. */
const AIR_CURVES = [
  [/^sensor\.office_purifier_pm2_5$/, 14, 12],
  [/^sensor\.office_purifier_co2$/, 560, 260],
  [/^sensor\.office_purifier_voc$/, 140, 120],
  [/^sensor\.office_purifier_humidity$/, 34, 10],
  [/^sensor\.outdoor_station_pm2_5$/, 14, 12],
  [/^sensor\.outdoor_aqi$/, 36, 18],
];

/** The Network bridge's own ranges, `[base, swing]` by id (spec 27, Network 15): the response time in ms and the line's speed in bit/s, so the Internet detail's charts have something to draw; no other entity's curve moves. */
const NETWORK_CURVES = [
  [/^sensor\.network_rtt_cloudflare$/, 11, 6],
  [/^sensor\.network_rtt_google$/, 13, 8],
  [/^sensor\.network_download$/, 30e6, 25e6],
  [/^sensor\.network_upload$/, 3e6, 2e6],
  // the Thread signal's two readings, in dBm (spec 56): the device hears a little better than its peer
  [/^sensor\..*_thread_heard_by(_[a-z_]+)?$/, -82, 6],
  [/^sensor\..*_thread_heard(_[a-z_]+)?$/, -80, 9],
];

/** The Québec grid's own ranges (spec 55), `[base, swing]` by id: the demand, the sources and the neighbours in kW, as Home Assistant answers a power statistic asked with `units: {power: 'kW'}` (the panel reads MW), so the long ranges have something to draw; no other entity's curve moves. */
const QUEBEC_CURVES = [
  [/^sensor\.quebec_grid_demand$/, 21000000, 4000000],
  [/^sensor\.quebec_grid_production$/, 22000000, 4000000],
  [/^sensor\.quebec_grid_production_hydro$/, 19500000, 3500000],
  [/^sensor\.quebec_grid_production_wind$/, 900000, 1200000],
  [/^sensor\.quebec_grid_production_solar$/, 0, 40000],
  [/^sensor\.quebec_grid_production_thermal$/, 20000, 40000],
  [/^sensor\.quebec_grid_production_other$/, 350000, 40000],
  [/^sensor\.quebec_grid_exchange_net$/, -2400000, 1800000],
  [/^sensor\.quebec_grid_exchange_new_england$/, -300000, 900000],
  [/^sensor\.quebec_grid_exchange_new_york$/, -1000000, 400000],
  [/^sensor\.quebec_grid_exchange_ontario$/, -1300000, 200000],
];

/**
 * Smooth made-up curves for the recorder's statistics, one series per known entity id. The rows of an hour or of five minutes start on
 * their boundary, as Home Assistant writes them, whatever minute it is asked at: the last row is the bucket `now` falls in.
 */
function statisticsOf(states, now, ids, period) {
  const out = {},
    {step, n, aligned} = PERIODS[period] ?? PERIODS.day,
    last = aligned ? Math.floor(now / step) * step : now;
  for (const id of ids) {
    if (!states[id]) continue;
    out[id] = [];
    for (let i = n; i >= 0; i--) {
      const t = last - i * step,
        w = Math.sin(i / 6) * 0.5 + 0.5;
      const [, base, swing] = [...AIR_CURVES, ...NETWORK_CURVES, ...QUEBEC_CURVES].find(([re]) => re.test(id)) ?? [],
        v =
          base !== undefined
            ? base + swing * w
            : /temperature/.test(id)
              ? 19 + 3 * w
              : /power/.test(id)
                ? 0.4 + 2 * w
                : 10 + 5 * w;
      out[id].push({
        start: t,
        end: t + step,
        mean: v,
        min: v - 0.5,
        max: v + 0.5,
        change: period === 'day' ? 20 + 10 * w : 1 + w,
        sum: 0,
      });
    }
  }
  return out;
}

/**
 * The history of the door and motion sensors, as `history/history_during_period` sends it with `minimal_response`: three on-periods
 * in the last eight hours, whatever the window asked (3 min, 40 s and 1 h 5 min, the last ended 48 min ago), each beginning at seven
 * minutes past an hour so that a time shows its minutes. A thermostat or heat pump (`climate.`) has two readings with their
 * attributes, five days ago and two hours ago (the recorder keeps about ten days of state history, so a month's line starts late);
 * the Car's own (spec 44, Dashboards 7): a door lock (`lock.`) was locked, unlocked and locked again, a switch (`switch.`) off then on,
 * a number (`number.`) 16 then 32, and the tire pressure sensor (`sensor.` and `_tirepressure`) four readings in kPa;
 * a light (`light.`) was off, then on for the five hours from seven to two hours ago, then off (so a day's chart of its on-time has a block in it);
 * a media player has two hours of play (the television: on) in the last eight, the second still going;
 * the four scope sensors of the home health bridge (spec 27, Network 14) were healthy (0) all day but for a twelve-minute Problem (4) of the Internet scope at 3:10 in the morning (the house is healthy now);
 * the bridge's speed test sensors four results, the last two hours ago (612 down, 41 up);
 * every other id has none.
 * A read that asks for attributes (`no_attributes: false`, `m`) answers a light with one point at its `start_time`, on, with the attributes a scene tile's dots read (spec 51):
 * the living room's lamp warm white at 180 of 255, any other light a violet colour at 120; a read without attributes is unchanged (the Lights history and the key depend on it).
 */
function historyOf(now, ids, timeZone, m = {}) {
  const withLook = m.no_attributes === false && m.start_time;
  const MIN = 6e4,
    HOUR = 36e5,
    run = (from, length) => [
      {s: 'on', lu: (now - from) / 1000},
      {s: 'off', lu: (now - from + length) / 1000},
    ];
  const rows = [
    {s: 'off', lu: (now - 30 * HOUR) / 1000},
    ...run(7 * HOUR + 53 * MIN, 3 * MIN),
    ...run(4 * HOUR + 53 * MIN, 40e3),
    ...run(HOUR + 53 * MIN, 65 * MIN),
  ];
  const unit = [
    {s: 'heat', a: {current_temperature: 19, temperature: 22}, lu: (now - 120 * HOUR) / 1000},
    {s: 'heat', a: {current_temperature: 20.5, temperature: 22}, lu: (now - 2 * HOUR) / 1000},
  ];
  const at = (hours, s, a) => ({s, ...(a ? {a} : {}), lu: (now - hours * HOUR) / 1000});
  const lock = [at(30, 'locked'), at(9, 'unlocked'), at(8.5, 'locked')];
  const toggle = [at(30, 'off'), at(6, 'on')];
  const amps = [at(30, '16'), at(5, '32')];
  const tires = [
    at(30, 'NORMAL_OPERATION', {frontLeft: 238, frontRight: 240, rearLeft: 236, rearRight: 237}),
    at(4, 'NORMAL_OPERATION', {frontLeft: 240, frontRight: 241, rearLeft: 238, rearRight: 239}),
  ];
  const lamp = [at(30, 'off'), at(7, 'on'), at(2, 'off')];
  // the speed tests: the bridge's sensors keep the last test and change to each new result, so a day holds one, a week three and a month the four
  const speedTest = results => [300, 52, 26, 2].map((hours, i) => at(hours, String(results[i])));
  const player = (on, off) => [at(30, off), at(7, on), at(5, off), at(2, on)];
  const look = id => [
    {
      s: 'on',
      lu: Date.parse(m.start_time) / 1000,
      a:
        id === 'light.living_room_1'
          ? {brightness: 180, color_mode: 'color_temp', color_temp_kelvin: 2700, rgb_color: [255, 167, 87]}
          : {brightness: 120, color_mode: 'hs', rgb_color: [120, 90, 255]},
    },
  ];
  // the weather entity's temperature over the last two days, one point every three hours with its attributes (the Québec grid's demand chart draws it on its own axis, spec 55); a read without attributes has none
  const outside = Array.from({length: 17}, (_, i) =>
    at(48 - i * 3, 'partlycloudy', {
      temperature: Math.round((-6 + 4 * Math.sin((((16 - i) * 3 - 9) / 24) * 2 * Math.PI)) * 10) / 10,
    }),
  );
  const own = id =>
    withLook && id.startsWith('light.')
      ? look(id)
      : id.startsWith('binary_sensor.')
        ? rows
        : id.startsWith('climate.')
          ? unit
          : m.no_attributes === false && id.startsWith('weather.')
            ? outside
            : id.startsWith('light.')
              ? lamp
              : id.startsWith('media_player.')
                ? /_tv$/.test(id)
                  ? player('on', 'off')
                  : player('playing', 'idle')
                : id.startsWith('lock.')
                  ? lock
                  : id.startsWith('switch.')
                    ? toggle
                    : id.startsWith('number.')
                      ? amps
                      : id.startsWith('sensor.') && id.endsWith('_tirepressure')
                        ? tires
                        : id === 'sensor.network_speedtest_download'
                          ? speedTest([590, 605, 598, 612])
                          : id === 'sensor.network_speedtest_upload'
                            ? speedTest([38, 40, 39, 41])
                            : null;
  const night = nextAtMs(now, [3, 10], timeZone) - 864e5;
  const scope = id => [
    at(30, '0'),
    ...(id === 'sensor.home_health_internet'
      ? [
          {s: '4', lu: night / 1000},
          {s: '0', lu: (night + 12 * MIN) / 1000},
        ]
      : []),
  ];
  const rowsOf = id => (/^sensor\.home_health_(internet|dns|pihole|unifi)$/.test(id) ? scope(id) : own(id));
  return Object.fromEntries(ids.flatMap(id => (rowsOf(id) ? [[id, rowsOf(id)]] : [])));
}

/** The start of the local day `day` days after `now`'s (a day of a change of offset is 23 or 25 hours, so each day is found anew). */
const dayFrom = (now, day, timeZone) => dayStart(dayStart(now, timeZone) + day * 864e5 + 12 * 36e5, timeZone);

/** The local date (`2026-11-08`) of instant `t` in `timeZone`, as Home Assistant writes an all-day event or a due date. */
const localDate = (t, timeZone) => new Intl.DateTimeFormat('en-CA', {timeZone}).format(t);

/**
 * A calendar's events as `calendar/event/subscribe` pushes them (`{events}`): those that end after `start` and begin before
 * `end`, by start, a timed one with ISO instants and an all-day one with local dates.
 */
function calendarEvents(events, msg, now, timeZone) {
  const from = Date.parse(msg.start),
    to = Date.parse(msg.end);
  return events
    .map(({summary, day, at, hours, allDay}, i) => {
      const t0 = dayFrom(now, day, timeZone),
        start = allDay ? t0 : t0 + at[0] * 36e5 + at[1] * 6e4,
        end = allDay ? dayFrom(now, day + 1, timeZone) : start + hours * 36e5;
      return {start, end, summary, allDay, uid: `${msg.entity_id}-${i}`};
    })
    .filter(e => e.end > from && e.start < to)
    .sort((a, b) => a.start - b.start)
    .map(({start, end, summary, allDay, uid}) => ({
      start: allDay ? localDate(start, timeZone) : new Date(start).toISOString(),
      end: allDay ? localDate(end, timeZone) : new Date(end).toISOString(),
      summary,
      description: null,
      location: null,
      uid,
      recurrence_id: null,
      rrule: null,
    }));
}

/** A to-do list's items as `todo/item/list` answers and `todo/item/subscribe` pushes them, with `dueDay` read into a local date. */
const todoItems = (items, now, timeZone) =>
  items.map(({dueDay, ...item}) =>
    dueDay === undefined ? item : {...item, due: localDate(dayFrom(now, dueDay, timeZone) + 12 * 36e5, timeZone)},
  );

/**
 * Reads `house` at the instant `now` (milliseconds), with local wall-clock markers resolved in `timeZone` (the host's
 * zone when undefined). Options: `frenchAreas` renames the areas as a French-speaking household does; `automations`
 * replaces the house's own list. Returns `{states, entities, devices, areas}` and the replies of the websocket calls the
 * panel makes against the registry and the recorder: `ws(msg)` answers a message the way the harness always has, and
 * `subscription(msg)` is the first message a subscription hears (the calendars' events, the to-do lists' items), or null.
 */
/**
 * @param {{states: object, entities: object, devices: object, areas: object, automations: any[], calendars?: object, todos?: object, repairs?: object[]}} house
 * @param {{now: number, timeZone?: string, frenchAreas?: boolean, automations?: any[]}} options
 */
export function readHouse(house, {now, timeZone, frenchAreas = false, automations = house.automations} = {}) {
  const raw = frenchAreas ? inFrench(house) : house;
  const {states, entities, devices, areas} = resolveTimes(
    {states: raw.states, entities: raw.entities, devices: raw.devices, areas: raw.areas},
    now,
    timeZone,
  );
  const runs = automationRuns(automations, now, timeZone);
  for (const s of resolveTimes(runs.entities, now, timeZone)) states[s.entity_id] = s;
  const replies = {
    'trace/list': () => runs.list,
    'trace/get': m => runs.traces[m.item_id + '/' + m.run_id],
    'automation/config': m => ({config: (automations.find(c => c.entity_id === m.entity_id) || {}).config}),
    'recorder/statistics_during_period': m => statisticsOf(states, now, m.statistic_ids, m.period),
    'history/history_during_period': m => historyOf(now, m.entity_ids ?? [], timeZone, m),
    camera_thumbnail: () => ({}),
    'lovelace/resources': () => [],
    'config/auth/list': () => house.users ?? [],
    'repairs/list_issues': () => ({issues: house.repairs ?? []}),
    'todo/item/list': m => ({items: todoItems(house.todos?.[m.entity_id] ?? [], now, timeZone)}),
  };
  const pushes = {
    'calendar/event/subscribe': m => ({events: calendarEvents(house.calendars?.[m.entity_id] ?? [], m, now, timeZone)}),
    'todo/item/subscribe': m => ({items: todoItems(house.todos?.[m.entity_id] ?? [], now, timeZone)}),
  };
  return {
    states,
    entities,
    devices,
    areas,
    /** the message types the house answers */
    types: Object.keys(replies),
    /** the reply to a registry or recorder message; `{}` for a type the house does not answer */
    ws: msg => (Object.hasOwn(replies, msg.type) ? replies[msg.type](msg) : {}),
    /** the first message a subscription hears, for the types the house pushes; null for any other */
    subscription: msg => (Object.hasOwn(pushes, msg.type) ? pushes[msg.type](msg) : null),
  };
}
