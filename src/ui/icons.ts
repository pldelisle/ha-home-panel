// The panel's icons as Lit templates: `ico(name, size)` draws one, `IconName` is the set a descriptor may name, and `weatherIcon`
// draws a condition. Pattern: Registry (Fowler, PoEAA) of static templates (Lit docs, Templates: parsed once, never re-rendered);
// the paths are those of the legacy class's `ico` and `wxIcon`, and a test compares the first with its text. A name arrives here with its first user.
// Must not: import a feature or the shell, or draw anything but an `<svg>`: `ico` takes its colour from `currentColor`, `weatherIcon` has its own.
import {svg, type SVGTemplateResult} from 'lit';

// the gear's outline, in pieces so no line runs past 300 characters (#53)
const GEAR_PATH =
  'M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 ' +
  '1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 ' +
  '1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 ' +
  '2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 ' +
  '1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 ' +
  '0 0 0-1.5 1z';

/** The inner markup of each icon, 24 by 24, stroked with the current colour. */
export const ICONS = {
  house: svg`<path d="M4 11 12 4l8 7v9h-5v-6H9v6H4z"/>`,
  bulb: svg`<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z"/>`,
  therm: svg`<path d="M10 3a2 2 0 0 1 4 0v10.3a4.5 4.5 0 1 1-4 0z"/><circle cx="12" cy="17" r="1.6" fill="currentColor"/>`,
  wx: svg`<path d="M9 3v1.5M3.5 5.5l1 1M2 10h1.5M13.5 6.5l1-1M5.5 10a3.5 3.5 0 0 1 6.4-2M8 20h9a3.5 3.5 0 0 0 .3-7 5 5 0 0 0-9.6 1.4A2.8 2.8 0 0 0 8 20z"/>`,
  car: svg`<path d="M5 16 6.5 10a2 2 0 0 1 2-1.5h7a2 2 0 0 1 2 1.5L19 16M4 16h16v3H4zM7 19v2M17 19v2"/>`,
  bolt: svg`<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>`,
  cal: svg`<rect x="3.5" y="5" width="17" height="15.5" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4"/>`,
  // the Review tab (spec 45): a calendar with a check
  calcheck: svg`<rect x="3.5" y="5" width="17" height="15.5" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4M9 15.3l2 2 4-4"/>`,
  coin: svg`<circle cx="12" cy="12" r="8.5"/><path d="M14.6 9.2c-.5-.9-1.5-1.4-2.7-1.4-1.6 0-2.7.8-2.7 2s1 1.7 2.8 2.1c1.8.4 2.8 1 2.8 2.2s-1.2 2.1-2.9 2.1c-1.3 0-2.4-.6-2.9-1.5M12 6v1.8M12 16.2V18"/>`,
  warn: svg`<path d="M12 3.5 2.5 20h19z"/><path d="M12 10v4.5M12 17.2v.3"/>`,
  sunup: svg`<path d="M12 3v4.5M9.5 5.5 12 3l2.5 2.5M4.9 11.4l1.6 1.6M19.1 11.4l-1.6 1.6M3 19h18M7 19a5 5 0 0 1 10 0"/>`,
  // the Network subject (spec 27): the Wi-Fi arcs over a dot, and an access point, a disc with a wave over it
  wifi: svg`<path d="M3.5 9.5a12 12 0 0 1 17 0M6.5 12.8a8 8 0 0 1 11 0M9.4 16a4 4 0 0 1 5.2 0M12 19.4h.01" stroke-width="2"/>`,
  ap: svg`<rect x="3.5" y="13.5" width="17" height="6" rx="3"/><path d="M7 16.5h.01M8.5 10a5 5 0 0 1 7 0M6 7a8.5 8.5 0 0 1 12 0"/>`,
  // the equipment of the Network subject: a gateway (a router with its two aerials) and a switch (a rack unit with its ports), and a firmware update waiting (an arrow down into a tray)
  router: svg`<rect x="3.5" y="13" width="17" height="7" rx="2"/><path d="M7.5 16.5h.01M11 16.5h.01M7 13V8M17 13V8M7 8 5.5 5.5M17 8l1.5-2.5"/>`,
  switch: svg`<rect x="3" y="8" width="18" height="8" rx="2"/><path d="M7 11.5v1M10 11.5v1M13 11.5v1M16 11.5v1"/>`,
  // the Internet card of the Network subject (spec 27): a globe, a circle with its meridian and two parallels
  globe: svg`<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c-2.6 2.5-3.8 5.3-3.8 8.5s1.2 6 3.8 8.5M12 3.5c2.6 2.5 3.8 5.3 3.8 8.5s-1.2 6-3.8 8.5"/>`,
  // the DNS card of the Network subject (spec 27): a signpost, two arrows pointing opposite ways from one post, which is what a lookup does: it says which way a name goes
  dns: svg`<path d="M12 3v18M12 5.5H6.5l-2.5 2.75L6.5 11H12M12 12.5h5.5l2.5 2.75L17.5 18H12"/>`,
  // the Thread signal (spec 56): an arrow from a device to its parent router, and a pen for the button that names a border router
  arrow: svg`<path d="M4.5 12h15M14 6.5l5.5 5.5-5.5 5.5"/>`,
  pen: svg`<path d="M4 20l1-4.2L16.2 4.6a2 2 0 0 1 2.8 0l.4.4a2 2 0 0 1 0 2.8L8.2 19zM14.5 6.3l3.2 3.2"/>`,
  download: svg`<path d="M12 4v10M7.5 10 12 14.5l4.5-4.5M5 19h14"/>`,
  wind: svg`<path d="M4 17c2-6 14-6 16 0M7 13l-1-3M12 12V8M17 13l1-3"/>`,
  // the Québec grid subject (spec 55): a transmission tower, a leaf (the other renewables), two opposed arrows (the neighbours' exchanges) and four bars of different heights (the demand)
  tower: svg`<path d="M8 21 12 3l4 18M9.5 14h5M10.5 9.5h3M4 7h16M6 7l-1 3M18 7l1 3"/>`,
  leaf: svg`<path d="M5 19c0-8 5-13 14-14-1 9-6 14-14 14zM5 19l7-7"/>`,
  swap: svg`<path d="M4 8h14l-3-3M20 16H6l3 3"/>`,
  bars: svg`<path d="M5 20V11M10 20V6M15 20v-7M20 20V9"/>`,
  minus: svg`<path d="M6.5 12h11" stroke-width="3"/>`,
  // the dock's + button in edit mode (a page of the house's own)
  plus: svg`<path d="M12 5.5v13M5.5 12h13" stroke-width="2.6"/>`,
  check: svg`<path d="m5 12.5 4.5 4.5L19 7.5" stroke-width="2.6"/>`,
  drop: svg`<path d="M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z"/>`,
  clock: svg`<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>`,
  hum: svg`<path d="M7.5 19.8a9 9 0 1 1 9 0"/><path d="M12 7.5s3 3.2 3 5.4a3 3 0 0 1-6 0c0-2.2 3-5.4 3-5.4z"/>`,
  aq: svg`<path d="M7.5 19.8a9 9 0 1 1 9 0"/><path d="M10 9h.01M14 9h.01M8.5 12h.01M12 11h.01M15.5 12h.01M10 15h.01M14 15h.01M12 13.8h.01"/>`,
  note: svg`<path d="M15 4v12.5M15 4c0 3 4 3.5 4 5.5"/><ellipse cx="11.8" cy="17" rx="3.2" ry="2.6" transform="rotate(-20 11.8 17)" fill="currentColor"/>`,
  tv: svg`<rect x="3" y="5" width="18" height="12" rx="2"/><path d="M8 20h8"/>`,
  pp: svg`<path d="M5 6v12l8-6zM16 6v12M20 6v12"/>`,
  spk: svg`<rect x="6" y="3" width="12" height="18" rx="3"/><circle cx="12" cy="7.8" r="1.3"/><circle cx="12" cy="14.5" r="3"/>`,
  // a round speaker with its flat top, a tall one with its touch surface, a streaming box: the three Apple players of the device registry (ADR 0078)
  homePodMini: svg`<path d="M6.7 7h10.6a8 8 0 1 1-10.6 0z"/><path d="M9.6 9.4h4.8"/>`,
  homePod: svg`<rect x="5.5" y="3.5" width="13" height="17" rx="5"/><path d="M9.4 7h5.2"/>`,
  appleTv: svg`<rect x="4" y="7" width="16" height="10" rx="3.6"/><path d="M4.4 11.2c1 .9 2.2 1.3 3.8 1.3h7.6c1.6 0 2.8-.4 3.8-1.3M16.5 14.8h.01"/>`,
  play: svg`<path d="M7.5 5.5v13l11-6.5z" fill="currentColor"/>`,
  pause: svg`<path d="M8.5 5.5v13M15.5 5.5v13" stroke-width="3.2"/>`,
  cam: svg`<path d="M3 7h12a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H3zM17 10.5l4-2.5v8l-4-2.5"/><circle cx="9" cy="12" r="2.5"/>`,
  door: svg`<path d="M6 21V4h12v17M4 21h16M14 12h.01"/>`,
  walk: svg`<circle cx="13" cy="4.5" r="1.8"/><path d="M9 21l2.5-6.5L14 17v4M7.5 12.5l2-4.2 3.6.7 2.2 3.5h2.2M11.5 14.5l-1.3-6"/>`,
  shield: svg`<path d="M12 3l7 3v5c0 4.5-3 8.5-7 10-4-1.5-7-5.5-7-10V6z"/><path d="M9 12l2 2 4-4"/>`,
  lock: svg`<rect x="5" y="10.5" width="14" height="10" rx="2.5"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/>`,
  unlock: svg`<rect x="5" y="10.5" width="14" height="10" rx="2.5"/><path d="M8 10.5V8a4 4 0 0 1 7.6-1.7"/>`,
  flow: svg`<circle cx="5" cy="6" r="2"/><circle cx="5" cy="18" r="2"/><circle cx="19" cy="12" r="2.2"/><path d="M7 6c5 0 5 6 9.8 6M7 18c5 0 5-6 9.8-6"/>`,
  more: svg`<rect x="4" y="4" width="7" height="7" rx="2"/><rect x="13" y="4" width="7" height="7" rx="2"/><rect x="4" y="13" width="7" height="7" rx="2"/><rect x="13" y="13" width="7" height="7" rx="2"/>`,
  // the sidebar's button that shows or hides the names (ADR 0077): a window with its sidebar
  sidebar: svg`<rect x="3" y="4.5" width="18" height="15" rx="3"/><path d="M9.5 4.5v15M5.5 8.5h1.5M5.5 11.5h1.5"/>`,
  menu: svg`<path d="M4 7h16M4 12h16M4 17h16"/>`,
  // a page's view as a list (the bar's view toggle): rows each led by a dot
  rows: svg`<path d="M9 6.5h11M9 12h11M9 17.5h11"/><circle cx="5" cy="6.5" r="1.2" fill="currentColor"/><circle cx="5" cy="12" r="1.2" fill="currentColor"/><circle cx="5" cy="17.5" r="1.2" fill="currentColor"/>`,
  // a reading's trend: rising or falling over the last hour
  rising: svg`<path d="M12 19V5M6 11l6-6 6 6"/>`,
  falling: svg`<path d="M12 5v14M6 13l6 6 6-6"/>`,
  // a thermostat's setpoint: a dial with its mark
  dial: svg`<circle cx="12" cy="12" r="8.5"/><path d="M12 12 15.5 8.5"/><circle cx="12" cy="12" r="1.4" fill="currentColor"/>`,
  gear: svg`<circle cx="12" cy="12" r="3"/><path d=${GEAR_PATH}/>`,
  moon: svg`<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/>`,
  sun: svg`<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>`,
  sunauto: svg`<path d="M3 18h18M5 18a7 7 0 0 1 14 0M12 3v3M4.2 6.2l2.1 2.1M19.8 6.2l-2.1 2.1"/>`,
  dinner: svg`<path d="M7 3v8M5 3v5a2 2 0 0 0 4 0V3M7 11v10M17 3c-2 1-3 3.5-3 7h3v11"/>`,
  exit: svg`<path d="M14 4h5v16h-5M10 8l-4 4 4 4M6 12h10"/>`,
  sofa: svg`<path d="M5 11V8a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v3M3 12a2 2 0 0 1 4 0v2h10v-2a2 2 0 0 1 4 0v6H3z"/>`,
  desk: svg`<path d="M3 9h18M5 9v11M19 9v11M14 9v6h5"/>`,
  bed: svg`<path d="M3 19V6M3 14h18v5M21 14v-2a3 3 0 0 0-3-3h-7v5M7 11.5h.01"/>`,
  bath: svg`<path d="M4 12h16v3a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4zM6 12V6a2 2 0 0 1 4 0M7 19l-1 2M17 19l1 2"/>`,
  // a battery on its side, two bars of charge: the Review's Battery card
  batt: svg`<rect x="3" y="7" width="16" height="10" rx="2"/><path d="M21 11v2M7 10v4M11 10v4"/>`,
  fan: svg`<path d="M12 12c0-5 1-8 4-8s2 5-4 8zM12 12c5 0 8 1 8 4s-5 2-8-4zM12 12c0 5-1 8-4 8s-2-5 4-8zM12 12c-5 0-8-1-8-4s5-2 8 4z"/>`,
  rear: svg`<rect x="4" y="6" width="16" height="12" rx="3"/><path d="M8 10h8M8 14h8"/>`,
  wheel: svg`<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="2"/><path d="M4.5 10h5M14.5 10h5M12 14v6"/>`,
  chev: svg`<path d="m9 6 6 6-6 6"/>`,
  grip: svg`<path d="M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01" stroke-width="3"/>`,
  link: svg`<path d="M10 13.5a4 4 0 0 0 5.7.3l3-3a4 4 0 0 0-5.7-5.6l-1.2 1.2"/><path d="M14 10.5a4 4 0 0 0-5.7-.3l-3 3a4 4 0 0 0 5.7 5.6l1.2-1.2"/>`,
  chevl: svg`<path d="m15 6-6 6 6 6"/>`,
  // a place on a map: the Car's map card
  pin: svg`<path d="M12 21s-6.5-6.2-6.5-11a6.5 6.5 0 0 1 13 0c0 4.8-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.4"/>`,
  lsun: svg`<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>`,
  lpow: svg`<path d="M12 3v8M6.4 6.6a8 8 0 1 0 11.2 0"/>`,
  lsnow: svg`<path d="M12 2v20M4 7l16 10M20 7 4 17"/>`,
  palette: svg`<path d="M12 3a9 9 0 0 0 0 18c1.3 0 2-1 1.6-2.1-.4-1.1.3-2.4 1.6-2.4H17a4 4 0 0 0 4-4C21 6.6 17 3 12 3z"/><path d="M7.5 11.5h.01M10 7.5h.01M14.5 7.5h.01M17 11h.01" stroke-width="3"/>`,
  ask: svg`<path d="M5 5h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-6l-4.5 3.5V17H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z"/><path d="M9.5 9.2a2.5 2.5 0 1 1 3.4 2.3c-.6.3-.9.7-.9 1.3M12 14.6h.01"/>`,
  cheatsheet: svg`<path d="M6 3h8l5 5v11a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z"/><path d="M14 3v5h5M8 12h8M8 15.5h8M8 19h5"/>`,
  lflame: svg`<path d="M12 22a7 7 0 0 0 7-7c0-4-3-6-4-10-2 2-3 4-3 6-1-1-2-2-2-4-2 2-5 5-5 8a7 7 0 0 0 7 7z"/>`,
  // an item's menu button (edit mode): three dots
  // the player's and the remote's (spec 53)
  shuffle: svg`<path d="M3 7h3.5c2 0 3.2 1 4.3 2.6l2.4 3.8c1.1 1.6 2.3 2.6 4.3 2.6H21M3 17h3.5c1.4 0 2.4-.5 3.3-1.4M14.2 8.4c.9-.9 1.9-1.4 3.3-1.4H21M18.5 4.5 21 7l-2.5 2.5M18.5 14.5 21 17l-2.5 2.5"/>`,
  repeat: svg`<path d="M4 11V9.5A2.5 2.5 0 0 1 6.5 7H20M17 4l3 3-3 3M20 13v1.5a2.5 2.5 0 0 1-2.5 2.5H4M7 20l-3-3 3-3"/>`,
  repeat1: svg`<path d="M4 11V9.5A2.5 2.5 0 0 1 6.5 7H20M17 4l3 3-3 3M20 13v1.5a2.5 2.5 0 0 1-2.5 2.5H4M7 20l-3-3 3-3M11.2 11l1.3-1v5"/>`,
  prev: svg`<path d="M6 5.5h2.5v13H6zM19 5.7v12.6a.7.7 0 0 1-1.1.6l-8.7-6.3a.7.7 0 0 1 0-1.1l8.7-6.3a.7.7 0 0 1 1.1.5z" fill="currentColor" stroke="none"/>`,
  next: svg`<path d="M15.5 5.5H18v13h-2.5zM5 5.7v12.6a.7.7 0 0 0 1.1.6l8.7-6.3a.7.7 0 0 0 0-1.1L6.1 5.1A.7.7 0 0 0 5 5.7z" fill="currentColor" stroke="none"/>`,
  unlink: svg`<path d="M10 13.5a4 4 0 0 0 5.7.3l3-3a4 4 0 0 0-5.7-5.6l-1.2 1.2"/><path d="M14 10.5a4 4 0 0 0-5.7-.3l-3 3a4 4 0 0 0 5.7 5.6l1.2-1.2M4 4l16 16"/>`,
  chevd: svg`<path d="m6 9 6 6 6-6"/>`,
  chevu: svg`<path d="m6 15 6-6 6 6"/>`,
  back: svg`<path d="M19 12H5M11 6l-6 6 6 6"/>`,
  input: svg`<path d="M10 4h8a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-8M3 12h11M10 8l4 4-4 4"/>`,
  dots: svg`<path d="M6 12h.01M12 12h.01M18 12h.01" stroke-width="3"/>`,
  info: svg`<circle cx="12" cy="12" r="9"/><path d="M12 11v5.5M12 7.6v.2"/>`,
  // the connection map (spec 54): the map itself, the search field's lens, a link out of the panel, and a node's icon for each link type (a cable's plug, a Thread mesh, Zigbee's Z, Bluetooth's rune, a cloud)
  map: svg`<path d="M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2zM9 4v14M15 6v14"/>`,
  search: svg`<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4 4"/>`,
  ext: svg`<path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>`,
  eth: svg`<rect x="6" y="4" width="12" height="9" rx="2"/><path d="M9 13v3h6v-3M12 16v4M9 7v2M12 7v2M15 7v2"/>`,
  thread: svg`<circle cx="12" cy="6" r="2"/><circle cx="6" cy="17" r="2"/><circle cx="18" cy="17" r="2"/><path d="M11 7.7 7 15.3M13 7.7l4 7.6M8 17h8"/>`,
  zigbee: svg`<path d="M5 7h14L5 17h14"/>`,
  bt: svg`<path d="m7 8 10 8-5 4V4l5 4-10 8"/>`,
  cloud: svg`<path d="M7 18a4 4 0 0 1-.5-7.97A5.5 5.5 0 0 1 17 8.5a4.75 4.75 0 0 1 0 9.5z"/>`,
  plug: svg`<path d="M9 3v5M15 3v5M7 8h10v3a5 5 0 0 1-10 0zM12 16v5"/>`,
  blind: svg`<path d="M4 4h16M6 4v13M18 4v13M9 8h6M9 11.5h6M9 15h6M12 17v3"/>`,
  motion: svg`<circle cx="12" cy="12" r="2"/><path d="M7.5 7.5a6.5 6.5 0 0 0 0 9M16.5 7.5a6.5 6.5 0 0 1 0 9M4.5 4.5a10.5 10.5 0 0 0 0 15M19.5 4.5a10.5 10.5 0 0 1 0 15"/>`,
  meter: svg`<path d="M4 16a8 8 0 1 1 16 0M12 16l4-5"/>`,
  // an item's size handle (edit mode): two arrows apart along the diagonal
  resize: svg`<path d="M14 4h6v6M20 4l-6.5 6.5M10 20H4v-6M4 20l6.5-6.5"/>`,
} satisfies Record<string, SVGTemplateResult>;

export type IconName = keyof typeof ICONS;

/** An icon of `size` pixels, hidden from assistive technology: the button or heading that holds it carries the name. */
export const ico = (name: IconName, size = 20) =>
  svg`<svg width=${size} height=${size} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name]}</svg>`;

/**
 * The icons an admin can give a custom page, in the order of the editor's grid: the first is the one a new page starts with. Rooms and things of the house, then the weather and the hours, and none of the
 * controls the panel draws for itself (a check mark, a chevron, the grid of More).
 */
export const PAGE_ICONS = [
  'sofa',
  'desk',
  'bed',
  'bath',
  'dinner',
  'door',
  'tv',
  'spk',
  'bulb',
  'therm',
  'fan',
  'drop',
  'wx',
  'sun',
  'moon',
  'bolt',
  'car',
  'cam',
  'shield',
  'lock',
  'walk',
  'cal',
  'clock',
  'palette',
] as const satisfies readonly IconName[];

export type PageIconName = (typeof PAGE_ICONS)[number];

/** The icon a new page starts with, and the one a page is drawn with when its saved name is not in the grid (a newer panel's, or text of another kind). */
export const DEFAULT_PAGE_ICON: PageIconName = PAGE_ICONS[0];

/** The grid's icon a saved name stands for: itself when the grid offers it, else the default. */
export const pageIcon = (saved: string): PageIconName => PAGE_ICONS.find(name => name === saved) ?? DEFAULT_PAGE_ICON;

// ---------- weather ----------

type Kind = 'clear' | 'part' | 'cloud' | 'rain' | 'snow' | 'sleet' | 'storm' | 'fog' | 'wind';

// Home Assistant's condition words, each down to one of the drawn icons
const KIND_OF_WORD: Readonly<Record<string, Kind>> = {
  'clear-night': 'clear',
  sunny: 'clear',
  partlycloudy: 'part',
  cloudy: 'cloud',
  fog: 'fog',
  rainy: 'rain',
  pouring: 'rain',
  hail: 'snow',
  snowy: 'snow',
  'snowy-rainy': 'sleet',
  lightning: 'storm',
  'lightning-rainy': 'storm',
  windy: 'wind',
  'windy-variant': 'wind',
  exceptional: 'cloud',
};

/** Which of the nine drawn icons a condition is: a Home Assistant word, or an integration's own words (`Mainly Sunny`, `Light Rain`). */
export function conditionKind(condition: string | null): Kind {
  const s = String(condition || '').toLowerCase();
  if (s in KIND_OF_WORD) return KIND_OF_WORD[s];
  if (/thunder/.test(s)) return 'storm';
  if (/snow|flurr/.test(s) && /rain|drizzle/.test(s)) return 'sleet';
  if (/snow|flurr|ice|hail/.test(s)) return 'snow';
  if (/rain|shower|drizzle/.test(s)) return 'rain';
  if (/fog|mist|haze/.test(s)) return 'fog';
  if (/wind/.test(s)) return 'wind';
  if (/partly|mix|few|a few clouds|mainly sunny|mainly clear/.test(s)) return 'part';
  if (/cloud|overcast/.test(s)) return 'cloud';
  if (/sun|clear/.test(s)) return 'clear';
  return 'cloud';
}

const sun = (day: boolean) =>
  day
    ? svg`<circle cx="12" cy="12" r="4.6" fill="var(--m-amber)"/><g class="rays" stroke="var(--m-amber)" stroke-width="1.8" stroke-linecap="round"><path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M5.3 18.7l1.6-1.6M17.1 6.9l1.6-1.6"/></g>`
    : svg`<path d="M15.5 3.5a8 8 0 1 0 5 11.8A6.5 6.5 0 0 1 15.5 3.5z" fill="var(--m-blue)"/>`;
const cloud = (x = 0, y = 0, fill = 'var(--fg3)') =>
  svg`<g class="cld"><path transform="translate(${x} ${y})" d="M7 19h10.5a4 4 0 0 0 .4-8 5.5 5.5 0 0 0-10.6-1A4.5 4.5 0 0 0 7 19z" fill="${fill}"/></g>`;
const drops = svg`<g class="drp" stroke="var(--c-home)" stroke-width="1.8" stroke-linecap="round"><path d="M8 20.5l-1 2M12 20.5l-1 2M16 20.5l-1 2"/></g>`;
const flakes = svg`<g class="flk" fill="var(--c-home)"><circle cx="7.5" cy="21.5" r="1.2"/><circle cx="12" cy="22.3" r="1.2"/><circle cx="16.5" cy="21.5" r="1.2"/></g>`;

const GLYPH: Record<Kind, (day: boolean) => SVGTemplateResult> = {
  clear: day => sun(day),
  part: day => svg`<g transform="translate(-3 -3) scale(.8)">${sun(day)}</g>${cloud(1.5, 1.5)}`,
  cloud: () => cloud(0, -1),
  rain: () => svg`${cloud(0, -3)}${drops}`,
  snow: () => svg`${cloud(0, -3)}${flakes}`,
  sleet: () =>
    svg`${cloud(0, -3)}<path d="M8 20.5l-1 2M16 20.5l-1 2" stroke="var(--c-home)" stroke-width="1.8" stroke-linecap="round"/><circle cx="12" cy="22" r="1.2" fill="var(--c-home)"/>`,
  storm: () =>
    svg`${cloud(0, -3)}<path class="bolt" d="M12.5 15.5 10 20h3l-1.5 3.5" fill="none" stroke="var(--m-amber)" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>`,
  fog: () =>
    svg`${cloud(0, -4)}<g class="fog" stroke="var(--fg3)" stroke-width="1.8" stroke-linecap="round"><path d="M4 18.5h16M6 21.5h12"/></g>`,
  wind: () =>
    svg`<g class="wnd" fill="none" stroke="var(--fg3)" stroke-width="1.9" stroke-linecap="round"><path d="M3 9h11a3 3 0 1 0-3-3M3 14h15a3 3 0 1 1-3 3M3 19h7"/></g>`,
};

/**
 * The icon of a condition, `size` pixels square, in colour (it takes none from the text); `label` is the condition's name for a
 * screen reader, in the panel's language, and `day` draws the sun or the moon where the condition has one.
 */
export const weatherIcon = (condition: string | null, size = 28, day = true, label = '') =>
  svg`<svg class="wxi" width=${size} height=${size} viewBox="0 0 24 24" role="img" aria-label=${label}>${GLYPH[conditionKind(condition)](day)}</svg>`;
