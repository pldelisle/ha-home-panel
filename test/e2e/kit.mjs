// The harness's kit page: every size, tone, state and drawn object of <hp-device-tile> (spec 30 ticket A4), drawn inside the panel's own frame so that the
// tiles read the real tokens, the appearance context and the store. `harness.html?kit=1` mounts it over the panel; a spec calls `mountKit(window.panel)`.
// The words are the page's own English: a kit fixture, not the panel's strings. `window.kit.events` records what the tiles say (a tap, a level), in order.
const OBJECTS = [
  'door',
  'lamp',
  'ceilingLight',
  'thermostat',
  'radiator',
  'baseboard',
  'convector',
  'heatPump',
  'blind',
  'garage',
  'plug',
  'fan',
  'purifier',
  'speaker',
  'television',
  'camera',
  'car',
  'charger',
  'waterHeater',
  'vacuum',
  'alarm',
];
// a tone, a thing that wears it, and what it says when on
const TONES = [
  ['neutral', 'fan', 'Fan', 'Off'],
  ['light', 'lamp', 'Reading lamp', 'On'],
  ['heat', 'thermostat', 'Living room', '21.5°'],
  ['energy', 'plug', 'Kettle', '1.8 kW'],
  ['security', 'camera', 'Driveway', 'Live'],
  ['car', 'car', 'The car', 'Charging'],
  ['air', 'purifier', 'Office', 'Good'],
  ['media', 'speaker', 'Kitchen', 'Playing'],
  ['ok', 'door', 'Front door', 'Locked'],
  ['warn', 'garage', 'Garage', 'Open'],
  ['bad', 'alarm', 'Alarm', 'Triggered'],
];

const STYLE = `
#kit { position: fixed; inset: 0; z-index: 50; overflow: auto; padding: 24px 16px 48px; background: var(--bg); color: var(--fg); font-family: var(--f-body); }
#kit h2 { margin: 28px 0 12px; font-size: 15px; }
#kit h2:first-child { margin-top: 0; }
#kit .row { display: flex; flex-wrap: wrap; gap: 16px; align-items: flex-start; }
#kit .step { display: flex; flex-direction: column; gap: 6px; font-size: 11px; color: var(--fg2); }
#kit button.mini { width: 30px; height: 30px; border-radius: 15px; border: 0; background: var(--card); color: var(--fg); font: inherit; }
`;

function tile(props, size) {
  const el = document.createElement('hp-device-tile');
  Object.assign(el, props);
  if (size) {
    el.style.width = `${size[0]}px`;
    el.style.height = `${size[1]}px`;
  }
  return el;
}

function section(kit, id, title) {
  const h = document.createElement('h2');
  h.textContent = title;
  const row = document.createElement('div');
  row.className = 'row';
  row.dataset.kit = id;
  kit.append(h, row);
  return row;
}

function labelled(el, text) {
  const wrap = document.createElement('div');
  wrap.className = 'step';
  wrap.append(el, text);
  return wrap;
}

function stepper() {
  const wrap = document.createElement('span');
  wrap.slot = 'controls';
  wrap.style.display = 'inline-flex';
  wrap.style.gap = '6px';
  for (const label of ['−', '+']) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'mini';
    b.textContent = label;
    b.setAttribute('aria-label', label === '+' ? 'Warmer' : 'Cooler');
    b.addEventListener('click', () => window.kit.events.push({type: 'control', label}));
    wrap.append(b);
  }
  return wrap;
}

/** Draws the kit over `panel`'s frame and returns its element. */
export async function mountKit(panel) {
  await panel.updateComplete;
  await customElements.whenDefined('hp-device-tile');
  const app = panel.shadowRoot.querySelector('.app');
  const kit = document.createElement('div');
  kit.id = 'kit';
  const style = document.createElement('style');
  style.textContent = STYLE;
  kit.append(style);
  window.kit = {events: []};
  for (const type of ['tile-tap', 'level-input', 'level-change'])
    kit.addEventListener(type, e => window.kit.events.push({type, id: e.target.id, level: e.detail?.level}));

  // sizes: where the tile gives up its controls (under 230 px tall), its object (under 180 wide) and its kind line (under 130 tall)
  const sizes = section(kit, 'sizes', 'Sizes');
  for (const [w, h] of [
    [120, 120],
    [150, 150],
    [175, 175],
    [179, 229],
    [180, 230],
    [200, 200],
    [200, 240],
    [340, 170],
    [175, 340],
  ]) {
    const t = tile(
      {
        kind: 'Lights · 4 bulbs',
        name: 'Living room',
        state: '64 %',
        tone: 'light',
        active: true,
        level: 0.64,
        object: 'lamp',
        acts: true,
        slide: true,
      },
      [w, h],
    );
    t.dataset.size = `${w}x${h}`;
    t.append(stepper());
    sizes.append(labelled(t, `${w} × ${h}`));
  }

  // tones: each on, with the thing that wears it
  const tones = section(kit, 'tones', 'Tones');
  for (const [tone, object, name, state] of TONES) {
    const t = tile({name, state, tone, active: tone !== 'neutral', object}, [200, 200]);
    t.dataset.tone = tone;
    tones.append(labelled(t, tone));
  }

  // states: at rest, on, a level, a look, unavailable, and words that do not fit
  const states = section(kit, 'states', 'States');
  const STATES = [
    ['rest', {name: 'Front door', state: 'Unlocked', tone: 'ok', object: 'door', acts: true}],
    ['on', {name: 'Front door', state: 'Locked', tone: 'ok', active: true, object: 'door', acts: true}],
    [
      'level',
      {name: 'Reading lamp', state: '64 %', tone: 'light', active: true, level: 0.64, object: 'lamp', slide: true},
    ],
    ['level at rest', {name: 'Reading lamp', state: 'Off', tone: 'light', level: 0, object: 'lamp', slide: true}],
    ['attention', {name: 'Garage', state: 'Open', tone: 'warn', attention: true, object: 'garage', acts: true}],
    ['attention, no tone', {name: 'Basement', state: 'Leak', attention: true, object: 'plug'}],
    [
      'unavailable',
      {
        name: 'Hallway',
        state: 'Off',
        tone: 'light',
        active: true,
        object: 'ceilingLight',
        acts: true,
        unavailable: true,
      },
    ],
    [
      'long words',
      {
        kind: 'Heating · Living room and the whole of the hall',
        name: 'The thermostat in the long hallway',
        state: 'Heating to 21.5°',
        tone: 'heat',
        active: true,
        object: 'thermostat',
      },
    ],
  ];
  for (const [label, props] of STATES) {
    const t = tile(props, [200, 200]);
    t.dataset.state = label;
    states.append(labelled(t, label));
  }

  // the object set: the kind line is each drawing's own word
  const objects = section(kit, 'objects', 'Objects');
  for (const object of OBJECTS) {
    const t = tile({name: object, state: 'On', tone: 'light', active: true, object}, [200, 200]);
    t.dataset.object = object;
    objects.append(labelled(t, object));
  }

  // one to slide: its owner sets the level it is told, as a subject would
  const slide = section(kit, 'slide', 'Slide');
  const slider = tile(
    {
      kind: 'Light',
      name: 'Office',
      state: '40 %',
      tone: 'light',
      active: true,
      level: 0.4,
      object: 'lamp',
      acts: true,
      slide: true,
    },
    [220, 170],
  );
  slider.id = 'slide-tile';
  const say = e => {
    slider.level = e.detail.level;
    slider.state = `${Math.round(e.detail.level * 100)} %`;
  };
  slider.addEventListener('level-input', say);
  slider.addEventListener('level-change', say);
  slide.append(slider);

  // one that slides with a real <hp-stepper> in its controls: the stepper's buttons are in its own shadow root, and a press on them is the owner's
  const withStepper = tile(
    {
      kind: 'Climate',
      name: 'Study',
      state: '40 %',
      tone: 'heat',
      active: true,
      level: 0.4,
      object: 'thermostat',
      acts: true,
      slide: true,
    },
    [220, 250],
  );
  withStepper.id = 'stepper-tile';
  const owned = document.createElement('hp-stepper');
  owned.slot = 'controls';
  Object.assign(owned, {value: 40, step: 5, min: 0, max: 100, incrementLabel: 'More', decrementLabel: 'Less'});
  owned.setAttribute('aria-label', 'Study level');
  owned.addEventListener('step-change', e =>
    window.kit.events.push({type: 'control', label: 'step', level: e.detail.value}),
  );
  withStepper.append(owned);
  // a press in the aside is the owner's too: a capsule button at the top right
  const capsule = document.createElement('button');
  capsule.slot = 'aside';
  capsule.type = 'button';
  capsule.className = 'mini';
  capsule.textContent = '!';
  capsule.setAttribute('aria-label', 'Battery');
  capsule.addEventListener('click', () => window.kit.events.push({type: 'control', label: 'aside'}));
  withStepper.append(capsule);
  slide.append(withStepper);

  // a slider whose state word has no number in it, and a tile that acts and slides but cannot be reached
  const word = tile(
    {
      kind: 'Blind',
      name: 'Shade',
      state: 'Half open',
      tone: 'light',
      active: true,
      level: 0.5,
      object: 'blind',
      slide: true,
    },
    [200, 170],
  );
  word.id = 'word-tile';
  slide.append(word);
  const gone = tile(
    {name: 'Den', state: 'Off', tone: 'light', object: 'lamp', acts: true, slide: true, unavailable: true},
    [200, 170],
  );
  gone.id = 'gone-tile';
  slide.append(gone);

  app.append(kit);
  // the tiles draw as soon as the object set arrives
  await Promise.all([...kit.querySelectorAll('hp-device-tile')].map(t => t.updateComplete));
  return kit;
}

// The page grid's kit page (spec 40 ticket C4): <hp-page-grid> at 2, 4 and 6 columns with the same twelve boxes of mixed sizes, each a plain box that
// says its key and size, and one `plain` grid whose owner brings its own roles. `harness.html?kit=grid` mounts it; the grid has no words of its own.
const GRID_BOXES = [
  ['s1', 's'],
  ['s2', 's'],
  ['w1', 'w'],
  ['l1', 'l'],
  ['s3', 's'],
  ['s4', 's'],
  ['row1', 'row'],
  ['w2', 'w'],
  ['s5', 's'],
  ['s6', 's'],
  ['w3', 'w'],
  ['s7', 's'],
];

const GRID_STYLE = `
#kit .pg > div { display: flex; align-items: center; justify-content: center; border-radius: 12px; background: var(--card); color: var(--fg); font-size: 12px; overflow: hidden; }
#kit .pg > [data-size="row"] { padding: 14px 0; }
`;

function gridBox([key, size]) {
  const box = document.createElement('div');
  box.dataset.key = key;
  box.dataset.size = size;
  box.textContent = `${key} · ${size}`;
  return box;
}

/** Draws the page grid's kit page over `panel`'s frame and returns its element. */
export async function mountGridKit(panel) {
  await panel.updateComplete;
  await customElements.whenDefined('hp-page-grid');
  const app = panel.shadowRoot.querySelector('.app');
  const kit = document.createElement('div');
  kit.id = 'kit';
  const style = document.createElement('style');
  style.textContent = STYLE + GRID_STYLE;
  kit.append(style);
  for (const columns of [2, 4, 6]) {
    const h = document.createElement('h2');
    h.textContent = `${columns} columns`;
    const grid = document.createElement('hp-page-grid');
    grid.className = 'pg';
    grid.columns = columns;
    // one width for the three, so a baseline's size is the same whatever the viewport
    grid.style.width = '720px';
    grid.append(...GRID_BOXES.map(gridBox));
    kit.append(h, grid);
  }
  // children that are not plain boxes: one with an aspect ratio of its own (as the device tile has), at `w` and `row`, and cards of the height of their content
  const odd = document.createElement('hp-page-grid');
  odd.className = 'pg';
  odd.dataset.extra = 'odd';
  odd.columns = 4;
  odd.style.width = '720px';
  for (const [key, size, extra] of [
    ['ar-s', 's', 'aspect-ratio: 1'],
    ['ar-w', 'w', 'aspect-ratio: 1'],
    ['ar-row', 'row', 'aspect-ratio: 1; min-height: 40px'],
    ['fit-l', 'l', ''],
    ['fit-w', 'w', ''],
    ['after', 's', ''],
  ]) {
    const box = gridBox([key, size]);
    // the aspect ratio is the child's own, from its own shadow root's `:host`, as <hp-device-tile>'s is
    if (extra) {
      const root = box.attachShadow({mode: 'open'});
      const rule = document.createElement('style');
      rule.textContent = `:host { display: block; ${extra} }`;
      root.append(rule, document.createElement('slot'));
    }
    if (key.startsWith('fit')) {
      box.dataset.fit = '';
      box.style.cssText = `display: block; padding: ${key === 'fit-l' ? 60 : 20}px 8px; height: auto`;
    }
    odd.append(box);
  }
  // children with a role of their own: the grid is not a list
  const buttons = document.createElement('hp-page-grid');
  buttons.dataset.extra = 'buttons';
  buttons.columns = 2;
  buttons.style.width = '240px';
  for (const key of ['b1', 'b2']) {
    const box = gridBox([key, 's']);
    box.setAttribute('role', 'button');
    buttons.append(box);
  }
  const oddHeading = document.createElement('h2');
  oddHeading.textContent = 'Odd children';
  kit.append(oddHeading, odd, buttons);
  const h = document.createElement('h2');
  h.textContent = 'Plain';
  const plain = document.createElement('hp-page-grid');
  plain.dataset.extra = 'plain';
  plain.className = 'pg';
  plain.setAttribute('plain', '');
  plain.columns = 2;
  plain.style.width = '240px';
  plain.append(...GRID_BOXES.slice(0, 2).map(gridBox));
  kit.append(h, plain);
  app.append(kit);
  await Promise.all([...kit.querySelectorAll('hp-page-grid')].map(g => g.updateComplete));
  return kit;
}

// The dashboard kit's page (spec 44, Dashboards 2): <hp-header-bar>, <hp-chart-card>, <hp-hero-card>, <hp-group-tile> and <hp-row-card>, each at `s`, `w`, `l` and `row` in a four-column
// <hp-page-grid> 720 px wide (so a box is the same size whatever the viewport), and the bar at a tablet's, a narrow column's and a phone's width. `harness.html?kit=dash` mounts it.
// `window.kit.events` records what they say, in order: `card-open`, `range-change`, `pill-tap`, `badge-tap`, `tile-tap`, `level-change`. The words are the page's own English.
const HOUR = 3_600_000;
// a made-up day of readings, one every 30 minutes up to the half hour before the page's now, so a run draws the same whatever the time of day
const DAY_END = Math.floor(Date.now() / (HOUR / 2)) * (HOUR / 2);
const readings = (base, swing, shift = 0) =>
  Array.from({length: 49}, (_, i) => ({
    t: DAY_END - (48 - i) * (HOUR / 2),
    v: base + swing * Math.sin(((i + shift) / 48) * 2 * Math.PI),
  }));
// an own picture: a made-up sky of a gradient and a sun, as a data URI
const PHOTO = `data:image/svg+xml,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300"><defs><linearGradient id="a" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7fb2e5"/><stop offset="1" stop-color="#f3d9a4"/></linearGradient></defs><rect width="400" height="300" fill="url(#a)"/><circle cx="310" cy="90" r="38" fill="#fff6d6"/></svg>',
)}`;
const DASH_STYLE = `
#kit .pg { width: 720px; margin-bottom: 8px; }
#kit .bars { display: flex; flex-direction: column; gap: 12px; }
#kit .bars hp-header-bar { width: 720px; }
#kit .bars hp-header-bar.phone { width: 360px; }
#kit .bars hp-header-bar.narrow { width: 480px; }
#kit .pill-btn { height: 36px; padding: 0 16px; border: 0; border-radius: 18px; background: var(--card2); color: var(--fg); font: inherit; font-weight: 700; }
`;
const SIZES = ['s', 'w', 'l', 'row'];

function dashBox(el, kind, size) {
  el.dataset.size = size;
  el.dataset.kit = `${kind}-${size}`;
  return el;
}

function dashGrid(kit, id, title) {
  const h = document.createElement('h2');
  h.textContent = title;
  const grid = document.createElement('hp-page-grid');
  grid.className = 'pg';
  grid.columns = 4;
  grid.dataset.kit = id;
  kit.append(h, grid);
  return grid;
}

/** Draws the dashboard kit page over `panel`'s frame and returns its element. */
export async function mountDashKit(panel) {
  await panel.updateComplete;
  for (const tag of ['hp-header-bar', 'hp-chart-card', 'hp-hero-card', 'hp-group-tile', 'hp-row-card', 'hp-page-grid'])
    await customElements.whenDefined(tag);
  const app = panel.shadowRoot.querySelector('.app');
  const kit = document.createElement('div');
  kit.id = 'kit';
  const style = document.createElement('style');
  style.textContent = STYLE + DASH_STYLE;
  kit.append(style);
  window.kit = {events: []};
  for (const type of ['card-open', 'range-change', 'pill-tap', 'badge-tap', 'tile-tap', 'level-change'])
    kit.addEventListener(type, e =>
      window.kit.events.push({
        type,
        id: e.target.id,
        index: e.detail?.index,
        range: e.detail?.range,
        level: e.detail?.level,
      }),
    );

  // the header bar, at a tablet's width, a narrow column's and a phone's
  const heading = document.createElement('h2');
  heading.textContent = 'Header bar';
  const bars = document.createElement('div');
  bars.className = 'bars';
  bars.dataset.kit = 'bars';
  for (const [id, cls] of [
    ['tablet', ''],
    ['narrow', 'narrow'],
    ['phone', 'phone'],
  ]) {
    const bar = document.createElement('hp-header-bar');
    bar.id = `bar-${id}`;
    bar.className = cls;
    Object.assign(bar, {
      icon: 'therm',
      color: 'var(--m-orange, #d9822b)',
      heading: 'Climate',
      sub: 'Warmest in the office',
      chips: [
        {icon: 'therm', text: '20.6°', label: 'Inside 20.6 degrees'},
        {icon: 'wx', text: '4.2°', label: 'Outside 4.2 degrees'},
        {icon: 'bolt', text: '2 heating'},
      ],
    });
    // the end slot: what the shell passes, here a pill
    const pill = document.createElement('button');
    pill.slot = 'end';
    pill.className = 'pill-btn';
    pill.textContent = 'All off';
    bar.append(pill);
    bars.append(bar);
  }
  // a bar with nothing at its end and no chips
  const bare = document.createElement('hp-header-bar');
  bare.id = 'bar-bare';
  Object.assign(bare, {icon: 'house', heading: 'Devices'});
  bars.append(bare);
  kit.append(heading, bars);

  // the chart card
  const charts = dashGrid(kit, 'chart', 'Chart card');
  for (const size of SIZES) {
    const card = document.createElement('hp-chart-card');
    card.id = `chart-${size}`;
    Object.assign(card, {
      icon: 'therm',
      tone: 'heat',
      name: 'Temperature',
      figure: '19.0',
      unit: '°C',
      sub: 'Last 24 hours',
      hint: 'Opens the history',
      points: readings(19, 3),
      second: readings(4, 5, 10),
      ranges: [
        {range: 'day', label: 'Day'},
        {range: 'week', label: 'Week'},
        {range: 'month', label: 'Month'},
      ],
      range: 'day',
      formatValue: v => `${Math.round(v)}°`,
      // the large one says its curve in the owner's words; the others fall back to their labelled values
      summary: size === 'l' ? 'Low 16° overnight, high 22° in the afternoon' : undefined,
    });
    charts.append(dashBox(card, 'chart', size));
  }

  // the hero card: an object, then a photograph
  const heroes = dashGrid(kit, 'hero', 'Hero card');
  for (const size of SIZES) {
    const card = document.createElement('hp-hero-card');
    card.id = `hero-${size}`;
    Object.assign(card, {
      icon: 'bolt',
      tone: 'energy',
      name: 'Right now',
      figure: '3.2',
      unit: 'kW',
      sub: 'The house is using more than usual',
      hint: 'Opens the history',
      picture: 'plug',
      chips: [
        {icon: 'bolt', text: '1.1 kW', label: 'Grid 1.1 kilowatts'},
        {icon: 'therm', text: '0.9 kW', label: 'Heating 0.9 kilowatts'},
      ],
    });
    heroes.append(dashBox(card, 'hero', size));
  }
  for (const size of ['w', 'row']) {
    const card = document.createElement('hp-hero-card');
    card.id = `photo-${size}`;
    Object.assign(card, {
      icon: 'wx',
      name: 'Weather',
      figure: '4',
      unit: '°C',
      sub: 'Mainly sunny',
      hint: 'Opens the forecast',
      photo: PHOTO,
      chips: [{icon: 'wind', text: '12 km/h'}],
    });
    heroes.append(dashBox(card, 'photo', size));
  }

  // the group tile, in the four sizes the grid has
  const groups = dashGrid(kit, 'group', 'Group tile');
  for (const size of SIZES) {
    const tile = document.createElement('hp-group-tile');
    tile.id = `group-${size}`;
    Object.assign(tile, {
      kind: 'Lights · 3 bulbs',
      name: 'Living room',
      state: '64 %',
      count: '2 of 3 on',
      tone: 'light',
      active: true,
      level: 0.64,
      object: 'lamp',
      acts: true,
      slide: true,
      slideLabel: 'Living room brightness',
      badgeLabel: 'Living room lights, members',
    });
    groups.append(dashBox(tile, 'group', size));
  }

  // the row card: a short row of pills, and a long one that scrolls
  const rows = dashGrid(kit, 'row', 'Row card');
  const scenes = ['Morning', 'Movie night', 'Dinner', 'Reading', 'Away', 'Good night', 'Party', 'Cleaning', 'Guests'];
  const few = document.createElement('hp-row-card');
  few.id = 'row-few';
  Object.assign(few, {
    heading: 'Scenes',
    pills: [
      {label: 'Morning', icon: 'sun', active: true},
      {label: 'Movie night', icon: 'tv', active: false},
      {label: 'Good night', icon: 'moon', active: false},
    ],
  });
  rows.append(dashBox(few, 'row', 'row'));
  const many = document.createElement('hp-row-card');
  many.id = 'row-many';
  Object.assign(many, {heading: 'Scenes', pills: scenes.map(label => ({label}))});
  rows.append(dashBox(many, 'row-many', 'w'));

  app.append(kit);
  await Promise.all(
    [
      ...kit.querySelectorAll('hp-header-bar, hp-chart-card, hp-hero-card, hp-group-tile, hp-row-card, hp-page-grid'),
    ].map(e => e.updateComplete),
  );
  return kit;
}
