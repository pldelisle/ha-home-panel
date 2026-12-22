// The French of a moved string: for every English message a move introduced, the French catalog renders what the rewrite layer
// (src/i18n/fr.js) makes of the English text, so moving a feature into the catalog cannot change a French pixel. A string whose
// French would differ is a visible change and needs an approved baseline, not an edit here: a `translated` one records that change
// (the layer left the English, or got it wrong); a `written` one is French the legacy
// panel wrote itself, where the layer is no oracle, and `was` records the old output of an entry the move deleted from the map.
// The list of messages is a fixture the move writes (test/unit/fixtures/moved/<move>.json); this file and the fixtures are
// deleted with the layer in phase 4.
import {readdirSync, readFileSync} from 'node:fs';
import {describe, expect, test} from 'vitest';
import {en} from '../../../src/core/i18n/en.ts';
import {createMessages, type MessageValues} from '../../../src/core/i18n/messages.ts';
import {createFrench} from '../../../src/i18n/fr.js';
import {fakeHass} from '../fake-hass.ts';

interface Moved {
  key: keyof typeof en;
  /** The sample values the English message is rendered with. */
  values?: MessageValues;
  /** The values the French message takes where the language writes them differently (a time: `1:30 pm`, `13 h 30`). */
  fr?: MessageValues;
  /**
   * The sentence the message is read in, when the layer translates it only there (`Range, 12 months` is `Écart, 12 mois`, the
   * bare `12 months` is left as it is): the layer's output for `en + english` must be `fr + the French message`. A piece the layer
   * knows only as part of a line (`55.0 of 88.0 kWh usable · battery at 20.0°`) has what follows it, `enAfter` and `frAfter`, too.
   */
  frame?: {en: string; fr: string; enAfter?: string; frAfter?: string};
  /**
   * The French the layer made of the English text before the move deleted its entry from the map (src/i18n/fr.js), as the
   * byte comparison found it. The layer is no oracle for a deleted entry, so this text is: the catalog must say it, and the layer
   * must no longer translate the text, or the entry was not deleted and `was` is stale.
   */
  was?: string;
  /**
   * The French the catalog says where the layer is no oracle and nothing visible changes: French the legacy panel wrote itself, in
   * its own code (`isFrench ? 'Désactivé' : 'Off'`), so the text never went through the layer, which says something else of the
   * English (`Éteint`); or French the layer makes only in the sentence a piece is read in (a day's abbreviation is `Lun.` alone and
   * `lun.` in a list). The catalog must say what the pane showed. Where the layer left the English or got it wrong, use `translated`.
   */
  written?: string;
  /**
   * The French the catalog writes where the layer's is the English text as it stood, or is wrong (a tire's `low` is `min`): a visible
   * change that the pane that draws the message (#251, #252) records in its baselines. The layer is no oracle, but it must differ
   * from the catalog, or the row is `written` or a plain one. Earlier moves' fixtures wrote such rows as `written`.
   */
  translated?: string;
  /**
   * What the layer makes of the English text now that its entry is gone, when that is not the text itself (a pattern of the layer,
   * `(.+) air` → `Air : …`, still reads it). Nothing shows it: the text is no longer drawn by the guest.
   */
  after?: string;
}

const english = createMessages({language: 'en', tag: 'en-CA'});
const french = createMessages({language: 'fr', tag: 'fr-CA'});
const layer = createFrench({hass: fakeHass({locale: {language: 'fr'}}), isFrench: true, names: {name: key => key}});

/** A sample as French writes it: the decimal point of an English number is a comma, unless the fixture says otherwise. */
const inFrench = (moved: Moved): MessageValues => ({
  ...Object.fromEntries(
    Object.entries(moved.values ?? {}).map(([name, value]) => [
      name,
      typeof value === 'string' ? value.replace(/(\d)\.(\d)/g, '$1,$2') : value,
    ]),
  ),
  ...moved.fr,
});

const read = (move: string) =>
  (JSON.parse(readFileSync(new URL(`../fixtures/moved/${move}.json`, import.meta.url), 'utf8')) as {messages: Moved[]})
    .messages;

// the rail's label for the subject is the shell's (src/shell/features.ts says it), not a message the move introduced
const ofMove = (prefix: string, except: string[]) =>
  Object.keys(en).filter(key => key.startsWith(prefix) && key !== `${prefix}title` && !except.includes(key));

// the catalogs say every key, so a search that reads them finds every key: a row never lists them, nor the folder that holds them
const catalogs = ['src/core/i18n/en.ts', 'src/core/i18n/fr.ts'];

/** The text of the sources a row lists: a folder (its path ends with `/`, its `.ts` files) or a single file. */
const sourceOf = (where: string[]) =>
  where
    .flatMap(path => {
      const url = new URL(`../../../${path}`, import.meta.url);
      return path.endsWith('/')
        ? readdirSync(url)
            .filter(file => file.endsWith('.ts'))
            .map(file => new URL(file, url))
        : [url];
    })
    .map(url => readFileSync(url, 'utf8'))
    .join('\n');

/** The keys the source says neither by the key itself nor by the prefix of a computed key. */
const unsaid = (keys: string[], source: string) =>
  keys.filter(key => !source.includes(`'${key}'`) && !source.includes(`\`${key.replace(/[^.]+$/, '')}$\{`));

// a move: its fixture, the prefix of the keys it introduced, the folders that say them, and the keys outside the prefix it
// also introduced (the kit's `common.failed` came with Media's command layer; the kit says it, in src/ui/), and the keys under the prefix it
// did not (the room view's Back button, `room.back`, #511, is the shell's: src/shell/room-pane.ts; Climate's heating bars' names, #626; the Status
// checks of the house's own monitoring and the alarm's (spec 31), which came after the move and were never the legacy layer's; the speaker's state words and the camera's Live mark, A12)
describe.each([
  [
    'weather',
    'weather.',
    ['src/features/weather/', 'src/providers/'],
    [],
    // the page's bar and the hints of its cards (spec 44, Dashboards 10)
    [
      'weather.chip.noAlerts',
      'weather.chip.alerts',
      'weather.hero.hint',
      'weather.sun.hint',
      'weather.radar.hint',
      // the forecast-first page: the Conditions card, the daily list and a card for each reading (spec 44, the Weather forecast PR)
      'weather.hours.title',
      'weather.hours.now',
      'weather.hours.mode',
      'weather.hours.temperature',
      'weather.hours.precipitation',
      'weather.hours.wind',
      'weather.hours.modeTemperature',
      'weather.hours.modePrecipitation',
      'weather.hours.modeWind',
      'weather.hours.empty',
      'weather.days.title',
      'weather.days.empty',
      'weather.sun.other',
      'weather.cards.averages',
      'weather.cards.precipitation',
      'weather.cards.moon',
      'weather.cards.visibility',
      'weather.uv.advice.low',
      'weather.uv.advice.moderate',
      'weather.uv.advice.high',
      'weather.uv.advice.veryHigh',
      'weather.uv.advice.extreme',
      'weather.air.low',
      'weather.air.moderate',
      'weather.air.high',
      'weather.air.veryHigh',
      'weather.air.line',
      'weather.feels.warmer',
      'weather.feels.colder',
      'weather.feels.same',
      'weather.avg.above',
      'weather.avg.below',
      'weather.avg.same',
      'weather.avg.only',
      'weather.avg.average',
      'weather.avg.high',
      'weather.wind.speed',
      'weather.wind.gusts',
      'weather.wind.direction',
      'weather.wind.pointN',
      'weather.wind.pointE',
      'weather.wind.pointS',
      'weather.wind.pointW',
      'weather.hum.dew',
      'weather.vis.clear',
      'weather.vis.good',
      'weather.vis.reduced',
      'weather.vis.poor',
      'weather.pres.low',
      'weather.pres.high',
      'weather.precip.amount',
      'weather.precip.chance',
      'weather.precip.next',
      'weather.precip.none',
      'weather.moon.new',
      'weather.moon.waxingCrescent',
      'weather.moon.firstQuarter',
      'weather.moon.waxingGibbous',
      'weather.moon.full',
      'weather.moon.waningGibbous',
      'weather.moon.lastQuarter',
      'weather.moon.waningCrescent',
      'weather.moon.illumination',
      'weather.moon.nextFull',
      'weather.moon.nextNew',
      'weather.moon.today',
      'weather.moon.tomorrow',
      'weather.moon.inDays',
      // the detail sheet of every card, by day (spec 44, the Weather sheets PR)
      'weather.sheet.dayToday',
      'weather.sheet.days',
      'weather.sheet.previousDay',
      'weather.sheet.nextDay',
      'weather.sheet.close',
      'weather.sheet.actual',
      'weather.sheet.feelsLike',
      'weather.sheet.feelsWord',
      'weather.sheet.amountTitle',
      'weather.sheet.chanceToday',
      'weather.sheet.chanceDay',
      'weather.sheet.totalDay',
      'weather.sheet.light',
      'weather.sheet.moderate',
      'weather.sheet.heavy',
      'weather.sheet.noReading',
      'weather.sheet.noDay',
      'weather.sheet.loading',
      'weather.sheet.scrubHint',
      'weather.sheet.chartName',
      'weather.sheet.high',
      'weather.sheet.low',
      'weather.sheet.duration',
      'weather.sheet.explain.actual',
      'weather.sheet.explain.feels',
      'weather.sheet.explain.chance',
      'weather.sheet.explain.amount',
      'weather.sheet.explain.precipitation',
      'weather.sheet.explain.wind',
      'weather.sheet.explain.gusts',
      'weather.sheet.explain.hum',
      'weather.sheet.explain.dew',
      'weather.sheet.explain.pres',
      'weather.sheet.explain.uv',
      'weather.sheet.explain.aqhi',
      'weather.sheet.explain.avg',
      'weather.sheet.explain.conditions',
      'weather.sheet.fact.air',
      'weather.sheet.fact.amount',
      'weather.sheet.fact.chance',
      'weather.sheet.fact.dew',
      'weather.sheet.fact.forecastHigh',
      'weather.sheet.fact.forecastLow',
      'weather.sheet.fact.high',
      'weather.sheet.fact.low',
      'weather.sheet.fact.humidity',
      'weather.sheet.fact.normalHigh',
      'weather.sheet.fact.normalLow',
      'weather.sheet.fact.peak',
      'weather.sheet.fact.peakAt',
      'weather.sheet.fact.peakWind',
      'weather.sheet.fact.tendency',
      'weather.sheet.fact.wettest',
      'weather.sheet.moon.distance',
      'weather.sheet.moon.fullMoon',
      'weather.sheet.moon.km',
      'weather.sheet.moon.moment',
      'weather.sheet.moon.newMoon',
      'weather.sheet.moon.rise',
      'weather.sheet.moon.set',
      'weather.sheet.moon.ruler',
      'weather.sheet.moon.calendar',
      'weather.sheet.moon.previousMonth',
      'weather.sheet.moon.nextMonth',
      'weather.sheet.moon.drawing',
      'weather.sheet.sun.curve',
      'weather.sheet.sun.dawn',
      'weather.sheet.sun.dusk',
      'weather.sheet.sun.daylight',
      'weather.sheet.sun.longest',
      'weather.sheet.sun.shortest',
      'weather.sheet.sun.rise',
      'weather.sheet.sun.set',
      'weather.sheet.sun.riseToday',
      'weather.sheet.sun.riseTomorrow',
      'weather.sheet.sun.setToday',
      'weather.sheet.sun.averages',
      'weather.sheet.sun.civil',
    ],
  ],
  [
    'media',
    'media.',
    ['src/features/media/', 'src/providers/'],
    ['common.failed'],
    [
      'media.state.playing',
      'media.state.paused',
      'media.state.idle',
      // the page's bar, the media card's skip keys and the sheet's history (spec 44, Dashboards 8)
      'media.chip.playing',
      'media.previous',
      'media.next',
      // a room's Scenes row (spec 44, Dashboards 13)
      'media.roomScenes',
      // the scene used last (spec 51)
      'media.usedLast',
      // a hold on the dock's Media button (spec 50) is new words, not moved ones
      'media.dock.pause',
      'media.dock.play',
      // the player and the remote (spec 53) are new words, not moved ones
      'media.player.switch',
      'media.player.groupWith',
      'media.player.groupChip',
      'media.player.group',
      'media.player.more',
      'media.player.turnOff',
      'media.player.sources',
      'media.player.shuffle',
      'media.player.repeat',
      'media.player.repeatOne',
      'media.player.nothing',
      'media.player.volumeGroup',
      'media.player.groupVolume',
      'media.player.eachVolume',
      'media.player.ungroup',
      'media.player.joined',
      'media.player.left',
      'media.player.ungrouped',
      'media.remote.input',
      'media.remote.apps',
      'media.remote.navigation',
      'media.remote.up',
      'media.remote.down',
      'media.remote.left',
      'media.remote.right',
      'media.remote.ok',
      'media.remote.back',
      'media.remote.home',
      'media.remote.muted',
      'media.remote.volume',
    ],
  ],
  // the page's bar chip, the Last motion card, the quick actions and the history's words for a leak sensor, a lock, a garage door and an alarm (spec 44, Dashboards 11) are new words of the redesign, not moved ones; so are the door view's (spec 32)
  [
    'security',
    'security.',
    ['src/features/security/'],
    [],
    [
      'security.live',
      'security.chip.allClosed',
      'security.lastMotionCard',
      'security.history.hint',
      'security.quick.lock',
      'security.quick.unlock',
      'security.quick.open',
      'security.quick.close',
      'security.quick.stop',
      'security.garage',
      'security.wetNow',
      'security.wetFor',
      'security.timesWet',
      'security.totalWet',
      'security.wetPeriods',
      'security.notWetInPeriod',
      'security.stillUnlocked',
      'security.unlockedFor',
      'security.timesUnlocked',
      'security.totalUnlocked',
      'security.unlockedPeriods',
      'security.notUnlockedInPeriod',
      'security.stillArmed',
      'security.armedFor',
      'security.timesArmed',
      'security.totalArmed',
      'security.armedPeriods',
      'security.notArmedInPeriod',
      'security.doorView.line',
      'security.doorView.announce',
      'security.doorView.hide',
    ],
  ],
  [
    'air',
    'air.',
    ['src/features/air/', 'src/providers/'],
    [],
    // the page's bar chip and its reading tiles' names (spec 44, Dashboards 9)
    ['air.chip.outside', 'air.metricItem'],
  ],
  // the page's bar, its hero, its chart card and its tiles (spec 44, Dashboards 6) are new words of the redesign, not moved ones: the catalogs' own test covers their French
  [
    'energy',
    'energy.',
    ['src/features/energy/', 'src/providers/'],
    ['common.noReading'],
    [
      'energy.rightNow',
      'energy.rightNow.sub',
      'energy.chip.grid',
      'energy.chip.heating',
      'energy.chip.rate',
      'energy.history.hint',
      'energy.hilo.hint',
      'energy.water.hint',
      // the water heater's switch: Off on its tile and card, and its sheet's On and Off
      'energy.water.off',
      'energy.water.switchOn',
      'energy.water.switchOff',
      'energy.water.switchUnavailable',
      'energy.water.switchLabel',
      'energy.water.offAsk',
      'energy.water.offAskLine',
      'energy.water.offConfirm',
      'energy.water.offCancel',
      'energy.used',
      'energy.period.today',
      'energy.tile.waterLine',
      'energy.tile.restLine',
      'energy.load.now',
      'energy.load.sum',
      // today's cost, the lower-price block's line and the Always on and Bill estimate tiles (docs/energy-display-ideas-reddit-2026-12-02.md)
      'energy.money',
      'energy.used.costSub',
      'energy.tier.before',
      'energy.tier.beforeAside',
      'energy.tier.after',
      'energy.tier.afterAside',
      'energy.load.costLine',
      'energy.load.kwhLine',
      'energy.alwaysOn.name',
      'energy.alwaysOn.kind',
      'energy.alwaysOn.perYear',
      'energy.alwaysOn.none',
      'energy.bill.name',
      'energy.bill.kind',
      'energy.bill.soFar',
      // the anomaly notes came after the move (spec 37)
      'energy.note.water.more',
      'energy.note.water.less',
      'energy.note.heating.more',
      'energy.note.heating.less',
      'energy.note.rest.more',
      'energy.note.rest.less',
      // the energy rings came after the move (spec 38)
      'energy.rings.title',
      'energy.rings.kwh',
      'energy.rings.pct',
      'energy.rings.typical',
      'energy.rings.charging',
      'energy.rings.learning',
      'energy.rings.learningCar',
      'energy.rings.none.heat',
      'energy.rings.none',
      'energy.rings.hint',
    ],
  ],
  [
    'climate',
    'climate.',
    ['src/features/climate/'],
    [],
    [
      // the rooms as one list (the person's list view): written for the panel, never in the layer
      'climate.rooms.cooling',
      'climate.rooms.heating',
      'climate.rooms.humidity',
      'climate.rooms.name',
      'climate.rooms.outside',
      'climate.rooms.setpoint',
      'climate.rooms.temperature',
      'climate.chart.heating',
      'climate.chart.heatingTime',
      // several heat pumps: each named in the summary, counted on Home's tile
      'climate.summaryHpNamed',
      'climate.glance.hps',
      // Climate at a glance (spec 48)
      'climate.headline.comfortable',
      'climate.headline.room',
      'climate.opening.closed',
      'climate.opening.open',
      'climate.percent',
      'climate.mark.humid',
      'climate.mark.dry',
      'climate.mark.battery',
      // the rooms' anomaly notes came after the move (spec 37)
      'climate.note.colder',
      'climate.note.warmer',
      // the heater pictures' Picture row came after the move (#802)
      'climate.picture',
      'climate.pictureLabel',
      'climate.picture.baseboard',
      'climate.picture.convector',
      'climate.picture.radiator',
      'climate.picture.thermostat',
      'climate.pictureSaved',
      'climate.pictureNotSaved',
      // the tile that is the setpoint, and the sheet's target slider (spec 43, Controls 13)
      'climate.tile.spoken',
      'climate.tile.setpointOf',
      'climate.targetIs',
      'climate.targetOff',
      // a room's temperature chart (spec 44, Dashboards 13)
      'climate.roomChart.title',
      'climate.roomChart.name',
      // the page's bar, its card that sets every room and its history (spec 44, Dashboards 4)
      'climate.setEveryRoom',
      'climate.history',
      'climate.history.hint',
      'climate.chip.inside',
      'climate.chip.outside',
      'climate.chip.heating',
    ],
  ],
  [
    'car',
    'car.',
    ['src/features/car/', 'src/providers/'],
    [],
    [
      // the page's bar, its tiles and the trend its sheets lead with (spec 44, Dashboards 7)
      'car.chip.checked',
      'car.item.charger',
      'car.item.lock',
      'car.item.charging',
      'car.item.tires',
      // the map of where the car is parked
      'car.item.map',
      'car.map.label',
      'car.map.unavailable',
      'car.hint.history',
      'car.hint.details',
      'car.trend.power',
      'car.trend.failed',
      // the ideas from Reddit's car dashboards (docs/car-dashboard-ideas-reddit-2026-12-03.md): the car's line, this charge, the car's numbers and the merged chips
      'car.limit',
      'car.line.paused',
      'car.line.atLimit',
      'car.line.full',
      'car.since.time',
      'car.item.session',
      'car.item.numbers',
      'car.chip.allShut',
      'car.chip.cabin',
      'car.history.sub',
      // Charge now, which came after the move (the EV charging package's helper)
      'car.chargeNow.on',
      'car.chargeNow.off',
      'car.action.chargeNow',
      'car.action.chargeNowStop',
      'car.action.chargeNowOff',
      'car.action.chargeNowOn',
      'car.action.chargeNowTitle',
      'car.action.chargeNowLine',
      'car.chargeNowOn',
      'car.chargeNowOff',
      // the night window lights Charge now (owner, 2026-12-17)
      'car.action.chargeNowNight',
      'car.action.chargeNowHilo',
      'car.chargingStopped',
    ],
  ],
  [
    'live',
    'live.',
    ['src/features/live/'],
    [],
    [
      'live.infraSilent',
      'live.infraSilentLine',
      'live.infraAlertFor',
      'live.infraAlertLine',
      'live.infraClear',
      'live.securityWatch',
      'live.securityAct',
      'live.securityLine',
      'live.securityClear',
      'live.alarmTriggered',
      'live.alarmTriggeredLine',
      'live.leakWet',
      'live.leakWetLine',
      // the network in the Status checks (spec 28) is new words, not moved ones: the catalogs' own test covers their French
      ...Object.keys(en).filter(key => key.startsWith('live.check.')),
      // Home Assistant's own health in the Status checks (spec 49) is new words too
      ...Object.keys(en).filter(key => key.startsWith('live.upkeep.')),
    ],
  ],
  // the bar's Next chip (spec 44, Dashboards 12) is a new word of the redesign, not a moved one: the catalogs' own test covers its French
  // why a run did not run (spec 35) is new words, not moved ones: the catalogs' own test covers their French
  [
    'automations',
    'automations.',
    ['src/features/automations/'],
    [],
    [
      'automations.chip.next',
      ...Object.keys(en).filter(
        key =>
          /^automations\.(outcome|reason|didNotRun|missed)\./.test(key) ||
          [
            'automations.status.skipped',
            'automations.timeline.oneWhy',
            'automations.timeline.why',
            'automations.dots.missed',
          ].includes(key),
      ),
    ],
  ],
  // the colour row of the room's sheet (spec 31, B15) is new words, not moved ones: the catalogs' own test covers their French
  // (the name of a linked pair is said by the shell's arranged page, which draws a unit of items)
  [
    'lights',
    'lights.',
    ['src/features/lights/', 'src/shell/'],
    [],
    [
      'lights.colourRow',
      'lights.colourPick',
      'lights.colourWheel',
      'lights.hue',
      'lights.hueValue',
      'lights.saturation',
      'lights.swatch',
      // the dashboard's bar and the history of its sheets (spec 44, Dashboards 5)
      'lights.chip.adaptiveAll',
      'lights.chip.adaptiveSome',
      'lights.chip.adaptiveNone',
      'lights.history.title',
      'lights.history.series',
      'lights.history.failed',
      // the lights key: Back on, its name and its toast (spec 51)
      'lights.key.backOn',
      'lights.key.backOnLabel',
      'lights.key.backOn.done',
      // the gear's Type menu and its toast (a light's type: suspended, recessed, lamp or wall lamp)
      'lights.type',
      'lights.type.lamp',
      'lights.type.recessed',
      'lights.type.suspended',
      'lights.type.wall',
      'lights.typeNotSaved',
      'lights.typeSaved',
    ],
  ],
  ['people', 'people.', ['src/features/people/'], []],
  // the Morning brief's card (spec 34) is new words, not moved ones: the catalogs' own test covers their French
  [
    'stack',
    'stack.',
    ['src/features/stack/'],
    [],
    // the Morning brief's card, and the internet's three (spec 28, Home health 4), which came after the move
    [
      'stack.brief',
      'stack.internetDown',
      'stack.onBackupLine',
      'stack.internetBack',
      'stack.backAfter',
      'stack.sinceAt',
      // and Home health 5's two cards (the speed below the plan, the evening's waiting updates)
      'stack.speedBelowPlan',
      'stack.speedOfPlan',
      'stack.firmwareWaiting',
      ...Object.keys(en).filter(key => key.startsWith('stack.upkeep.')),
    ],
  ],
  // the room card's capsules (spec 30, A6) and the Home sentence (spec 33, said by src/features/live/sentence.ts) are new words, not moved ones: the catalogs' own test covers their French
  [
    'home',
    'home.',
    ['src/shell/'],
    [],
    [
      'home.sentence.clear',
      'home.sentence.one',
      'home.sentence.more',
      'home.sentence.challenge',
      'home.sentence.carReaches',
      'home.sentence.carCharging',
      'home.sentence.carAt',
      'home.sentence.doorsClosed',
      'home.sentence.doorsOpen',
      'home.sentence.lightsOff',
      'home.sentence.lightsOn',
      'home.sentence.clauses',
      'home.sentence.whole',
      'home.header.lightsOff',
      'home.header.power',
      'home.room.blindsAt',
      'home.room.blindsClosed',
      'home.room.blindsOpen',
      'home.room.heating',
      'home.room.heatingNow',
      'home.room.lightsOff',
      'home.room.musicPlaying',
      'home.room.tvOn',
      // the Home sentence's parts as the smart stack's tiles (ADR 0076)
      ...Object.keys(en).filter(key => key.startsWith('home.tile.')),
    ],
  ],
  ['chart', 'chart.', ['src/ui/'], []],
  ['ranges', 'range.', ['src/ui/'], []],
  // the Navigation choice (spec 40, C18), This screen (spec 41, D12 to D14), People (spec 41, D15), the look's owners (spec 41, D4 to D9), the House wallpaper (3.0.1) and Now Playing (spec 47) are new words, not moved ones: the catalogs' own test covers their French
  [
    'settings',
    'settings.',
    ['src/shell/'],
    [],
    [
      'settings.dock.title',
      'settings.dock.bottom',
      'settings.dock.side',
      'settings.dock.sideLabels',
      'settings.screen.title',
      'settings.screen.note',
      'settings.screen.state',
      'settings.screen.stateNever',
      'settings.screen.sleepAfter',
      'settings.screen.minutes',
      'settings.screen.never',
      'settings.screen.more',
      'settings.screen.asleep',
      'settings.screen.clock',
      'settings.screen.dim',
      'settings.screen.black',
      'settings.screen.night',
      'settings.screen.nightLine',
      'settings.screen.nightFrom',
      'settings.screen.nightTo',
      'settings.screen.wakeOn',
      'settings.screen.noSensor',
      'settings.screen.noRoom',
      'settings.screen.noCamera',
      'settings.screen.openOn',
      'settings.screen.openOnLine',
      'settings.screen.last',
      'settings.screen.kiosk',
      'settings.screen.kioskLine',
      'settings.screen.sidebarHidden',
      'settings.screen.awake',
      'settings.screen.cannotAwake',
      'settings.people.title',
      'settings.people.lookOnly',
      'settings.people.switch',
      'settings.people.admin',
      'settings.people.note',
      'settings.people.loading',
      'settings.people.failed',
      'settings.people.notSaved',
      'settings.people.hideSensitive',
      'settings.glass.house',
      // your own photo (spec 41, D9)
      'settings.photo.choose',
      'settings.photo.uploading',
      'settings.photo.yours',
      'settings.photo.remove',
      'settings.photo.kept',
      'settings.photo.notPicture',
      'settings.photo.notUploaded',
      'settings.nowPlaying',
      'settings.nowPlaying.caption',
      // whose the look is, and the house's look (spec 41, D4 and D5)
      'settings.scope.title',
      'settings.scope.person',
      'settings.scope.device',
      'settings.look.useHouse',
      'settings.look.saveHouse',
      'settings.look.saveHouseTitle',
      'settings.look.saveHouseLine',
      'settings.look.saveHouseConfirm',
      'settings.look.cancel',
      'settings.look.notSaved',
      // dark by the sun or by the clock (spec 41, D7)
      'settings.theme.sun',
      'settings.theme.sunCaption',
      'settings.theme.times',
      'settings.theme.from',
      'settings.theme.to',
      'settings.theme.sunState',
      'settings.theme.timesState',
      // your own colour (spec 41, D8)
      'settings.accent.title',
      'settings.accent.custom',
      'settings.accent.pick',
      'settings.accent.hex',
      'settings.accent.default',
      'settings.accent.fromPhoto',
      'settings.accent.adjusted',
    ],
  ],
  // the readings of a room's bar (spec 44, Dashboards 13) are new words, not moved ones; the only key left says a bedroom's name, in a file of the folder (a row names a file as well as a folder)
  [
    'rooms',
    'room.',
    ['src/core/i18n/room-name.ts'],
    [],
    [
      'room.back',
      // one heat pump of several, by its room
      'room.heatPump',
      'room.reading.temperature',
      'room.reading.humidity',
      // the room view's category headings (ADR 0075), the shell's and Lights', which came after the move
      'room.section.lights',
      'room.section.media',
      'room.section.climate',
      'room.section.devices',
      'room.section.scenes',
      'room.section.sensors',
      'room.section.lightsOn',
      'room.section.lightsOff',
    ],
  ],
])('the %s move', (move, prefix, folders, extra, except = []) => {
  const moved = read(move);

  test.each(moved.map(m => [`${m.key} ${JSON.stringify(m.values ?? {})}`, m] as const))('%s', (_name, m) => {
    const text = english.t(m.key, m.values);
    // the layer is untyped JavaScript
    if (m.written !== undefined) expect(french.t(m.key, inFrench(m))).toBe(m.written);
    else if (m.translated !== undefined) {
      expect(french.t(m.key, inFrench(m))).toBe(m.translated);
      expect(layer.text(text), 'the layer makes no French of it').not.toBe(m.translated);
    } else if (m.was !== undefined) {
      expect(layer.text(text), 'the map entry is deleted').toBe(m.after ?? text);
      expect(french.t(m.key, inFrench(m))).toBe(m.was);
    } else if (m.frame) {
      const {en, fr, enAfter = '', frAfter = ''} = m.frame;
      expect(fr + french.t(m.key, inFrench(m)) + frAfter).toBe(layer.text(en + text + enAfter) as string);
    } else expect(french.t(m.key, inFrench(m))).toBe(layer.text(text) as string);
  });

  test('lists every message the move introduced, and only messages that exist', () => {
    const introduced = [...ofMove(prefix, except), ...extra];
    expect([...new Set(moved.map(m => m.key))].sort()).toEqual(introduced.sort());
  });

  test('has no dead message: the feature says every one, by its key or by the prefix of a computed key', () => {
    expect([...unsaid(ofMove(prefix, except), sourceOf(folders)), ...unsaid(extra, sourceOf(['src/ui/']))]).toEqual([]);
  });

  test('never searches the catalogs, where every key is written', () => {
    expect(folders.filter(where => catalogs.some(catalog => catalog === where || catalog.startsWith(where)))).toEqual(
      [],
    );
  });

  test('the dead-message check bites: a made-up key under the prefix is reported', () => {
    const dead = `${prefix}neverSaidAnywhere`;
    const keys = ofMove(prefix, except);
    expect(unsaid(keys, sourceOf(folders))).toEqual([]);
    expect(unsaid([...keys, dead], sourceOf(folders))).toEqual([dead]);
  });
});
