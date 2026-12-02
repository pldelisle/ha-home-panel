// The harness's test-only subject (spec 44, Dashboards 3): a feature that declares a `dashboard`, joined to the panel's registry, so that the shell's drawing of a dashboard pane (the header bar, the page grid, edit mode and its
// saves under the feature's key) is driven through the built panel before any real pane is one. `harness.html?dash=1` mounts it; `window.dashFeature` is the test's side of it.
// The harness loads only the built panel, so the descriptor is plain data and its templates are Lit's own shape, built with a tag of this file (a template result is `{_$litType$, strings, values}`): the panel's Lit renders them.
// The subject's key is `dash`, which is no real subject's, so what it saves (`layouts.dash.<class>`) is nobody's; its items are the kit's own cards (the hero, chart, group and row cards), one of each size the grid has.
const KEY = 'dash';
const html = (strings, ...values) => ({_$litType$: 1, strings, values});

const ITEMS = ['dash.hero', 'dash.lamp', 'dash.fan', 'dash.chart', 'dash.scenes', 'dash.history'];
const NAMES = {
  'dash.hero': 'Right now',
  'dash.lamp': 'Reading lamp',
  'dash.fan': 'Desk fan',
  'dash.chart': 'Temperature',
  'dash.scenes': 'Scenes',
  'dash.history': 'History',
};
const readings = (base, swing) =>
  Array.from({length: 24}, (_, i) => ({t: Date.UTC(2026, 0, 1, i), v: base + swing * Math.sin(i / 3.8)}));

const state = {covers: ['peak'], chips: 3};

const kind = {
  prefix: 'dash.',
  group: 'cards',
  sizes: ['s', 'w', 'l', 'row'],
  default: 's',
  keys: () => ITEMS,
  known: key => ITEMS.includes(key),
  name: key => NAMES[key] ?? key,
  template: (key, size) => {
    switch (key) {
      case 'dash.hero':
        return html`<hp-hero-card
          data-key=${key}
          data-size=${size}
          .icon=${'bolt'}
          .tone=${'energy'}
          .name=${'Right now'}
          .figure=${'3.2'}
          .unit=${'kW'}
          .sub=${'The house is using more than usual'}
          .hint=${'Opens the history'}
          .chips=${[{icon: 'wind', text: '12 km/h'}]}
          .picture=${'car'}
        ></hp-hero-card>`;
      case 'dash.chart':
      case 'dash.history':
        return html`<hp-chart-card
          data-key=${key}
          data-size=${size}
          .icon=${'therm'}
          .tone=${'heat'}
          .name=${NAMES[key]}
          .figure=${'19.0'}
          .unit=${'°C'}
          .sub=${'Last 24 hours'}
          .hint=${'Opens the history'}
          .points=${readings(19, 3)}
          .formatValue=${v => `${Math.round(v)}°`}
        ></hp-chart-card>`;
      case 'dash.scenes':
        return html`<hp-row-card
          data-key=${key}
          data-size=${size}
          .heading=${'Scenes'}
          .pills=${[
            {label: 'Morning', icon: 'sun', active: true},
            {label: 'Movie night', icon: 'tv'},
            {label: 'Good night', icon: 'moon'},
          ]}
        ></hp-row-card>`;
      default:
        return html`<hp-group-tile
          data-key=${key}
          data-size=${size}
          .kind=${'Test'}
          .name=${NAMES[key]}
          .state=${'On'}
          .tone=${'light'}
          .active=${true}
          .object=${key === 'dash.lamp' ? 'lamp' : 'fan'}
        ></hp-group-tile>`;
    }
  },
};

// the default order, the same for every class: the hero beside two tiles and the chart, then two rows
const defaultLayout = () => [
  {key: 'dash.hero', size: 'l'},
  {key: 'dash.lamp', size: 's'},
  {key: 'dash.fan', size: 's'},
  {key: 'dash.chart', size: 'w'},
  {key: 'dash.scenes', size: 'row'},
  {key: 'dash.history', size: 'row'},
];

const feature = {
  key: KEY,
  title: 'devices.title',
  icon: 'therm',
  color: 'var(--m-orange)',
  phoneBar: false,
  items: [kind],
  pane: () => html`<p>the pane that a dashboard replaces</p>`,
  dashboard: {
    header: () => ({
      icon: 'therm',
      color: 'var(--m-orange)',
      heading: 'Test dashboard',
      sub: 'A page of the page grid',
      chips: Array.from({length: state.chips}, (_, i) => ({icon: 'wind', text: `${i + 1} chip`})),
      covers: state.covers,
    }),
    defaultLayout,
  },
};

/** Joins the test subject to the panel's registry and has the frame drawn again; resolves when it is in the dock. */
export async function mountDashFeature(panel) {
  await panel.updateComplete;
  for (const tag of ['hp-header-bar', 'hp-page-grid', 'hp-dashboard-pane']) await customElements.whenDefined(tag);
  panel.env.features.push(feature);
  panel.requestFrame();
  await panel.updateComplete;
  const app = () => panel.shadowRoot.querySelector('.app');
  window.dashFeature = {
    key: KEY,
    /** what the bar says: the chips' number and which of the shell's header chips it covers (`HeaderBarView.covers`) */
    set(patch) {
      Object.assign(state, patch);
      panel.requestUpdate();
      panel.requestFrame();
    },
    /** a card of a page asking for this tab, as Home's weather card does on a phone */
    open() {
      app().dispatchEvent(new CustomEvent('tab-select', {bubbles: true, composed: true, detail: {key: KEY}}));
    },
  };
}
