// The message catalogs and t(): parity between English and French, plurals and fallback, at the catalog seam.
// Expected strings are literals; the ICU parity check parses with the parser intl-messageformat itself depends on.
import {describe, expect, test} from 'vitest';
import {
  isArgumentElement,
  isDateElement,
  isNumberElement,
  isPluralElement,
  isSelectElement,
  isTagElement,
  isTimeElement,
  parse,
  type MessageFormatElement,
} from '@formatjs/icu-messageformat-parser';
import {en, type MessageKey} from '../../src/core/i18n/en.ts';
import {fr} from '../../src/core/i18n/fr.ts';
import {createMessages, type Catalogs, type MessageValues} from '../../src/core/i18n/messages.ts';
import type {PanelLocaleSpec} from '../../src/core/i18n/locale.ts';

const spec = (tag: string): PanelLocaleSpec => ({
  language: tag.split('-')[0],
  tag,
  timeZone: 'America/Toronto',
  numberLocale: tag,
  useGrouping: true,
});

/** The argument names of a message, and for each plural or select its sorted option keys. */
function shape(elements: MessageFormatElement[], args = new Set<string>(), options = new Map<string, string[]>()) {
  for (const el of elements) {
    if (isTagElement(el)) shape(el.children, args, options);
    else if (isPluralElement(el) || isSelectElement(el)) {
      args.add(el.value);
      options.set(`${el.type}:${el.value}`, Object.keys(el.options).sort());
      for (const option of Object.values(el.options)) shape(option.value, args, options);
    } else if (isArgumentElement(el) || isNumberElement(el) || isDateElement(el) || isTimeElement(el)) {
      args.add(el.value);
    }
  }
  return {args: [...args].sort(), options: [...options].sort()};
}

const keys = Object.keys(en) as MessageKey[];

describe('the shipped catalogs', () => {
  test('every English key is in French and French has no other (the compiler also requires it)', () => {
    expect(Object.keys(fr).sort()).toEqual([...keys].sort());
  });

  test.each(keys)('%s: the ICU argument names and plural categories match', key => {
    expect(shape(parse(fr[key]))).toEqual(shape(parse(en[key])));
  });

  test.each(keys)('%s: no message is empty', key => {
    expect(en[key].trim()).not.toBe('');
    expect(fr[key].trim()).not.toBe('');
  });
  // #119, #201: a French message that is the English text is a word left untranslated, unless Québec French says it the same way (a name,
  // a unit, a word both languages share, or a message that is only its arguments). A new one is added here only when that is so.
  test('no French message is the English one, except the words Québec French says the same way', () => {
    const same = keys.filter(key => /[a-z]{3}/i.test(en[key]) && fr[key] === en[key]);
    expect(
      same,
      'French left as the English: translate it, or list it here if Québec French says it the same way',
    ).toEqual(SAME_IN_FRENCH);
  });
});

const SAME_IN_FRENCH: MessageKey[] = [
  'arrange.resized',
  'pages.icon.palette',
  // only their arguments and a full stop: the Home sentence's lead and its whole (spec 33)
  'home.sentence.one',
  'home.sentence.clauses',
  'home.sentence.whole',
  // a brand name: the Hilo status tile's title (spec 33, ADR 0076)
  'home.tile.challenge',
  'whatsNew.version',
  // only their arguments and a middle dot: the Morning brief's weather and an event's time and title (spec 34)
  'brief.weather.value',
  'brief.events.at',
  'air.title',
  'media.samsungTv',
  'media.volumeDownShort',
  'media.volumeUpShort',
  'media.volume',
  'media.pause',
  // the group chip is only its placeholders, and Navigation is the same word in Québec French (spec 53)
  'media.player.groupChip',
  'media.remote.navigation',
  // the connection map's radios and product names, and the counts of services, which Québec French writes as English does (spec 54)
  'network.connections.link.thread',
  'network.connections.link.zigbee',
  'network.connections.link.zwave',
  'network.connections.link.bluetooth',
  'network.connections.home',
  'network.connections.services',
  'network.connections.sentence.zigbee',
  'network.connections.sentence.zwave',
  'network.connections.sentence.bluetooth',
  'network.connections.summary',
  'network.connections.strip.signal',
  // a number and a word that read the same in both: the port's and the SFP port's name, how many, and the screen reader's "Port 3, 1 Gb/s"
  'network.port',
  'network.sfp',
  'network.ports.count',
  'network.port.aria',
  // the same word in both languages: the areas Internet and DNS, the line's join (a line, a middle dot and how long it has stood) and the Internet card's name and join (the speed test's result, a middle dot and when), and the Internet detail's chart title (a reading, a comma and its range)
  'network.health.internet',
  'network.health.dns',
  'network.health.aged',
  'network.item.internet',
  'network.internet.testAt',
  'network.item.dns',
  // an access point's state and its devices, a middle dot between them
  'network.ap.sub',
  // Thread: the protocol's name, a unit and a word Québec French writes as English does (spec 56)
  'network.thread.title',
  'network.thread.tile.detail',
  'network.thread.parent',
  'network.thread.dbm',
  'network.thread.fact.parent',
  'network.internet.chartTitle',
  'auto.short',
  'nav.sections',
  'settings.theme.auto',
  'settings.theme.autoState',
  'settings.design.title',
  'settings.design.apple',
  'settings.design.material',
  // a unit: Québec French writes minutes as `min` too
  'settings.screen.minutes',
  'settings.text.auto',
  'settings.text.normal',
  'settings.text.maximum',
  'settings.surface.title',
  'settings.dock.title',
  'settings.version',
  'weather.sub.humidexLower',
  'weather.hours.title',
  'weather.wind.direction',
  'weather.moon.illumination',
  'weather.series.air',
  'weather.series.humidex',
  'weather.detail.radar',
  'weather.sheet.duration',
  'weather.sheet.moon.distance',
  'weather.history.title',
  'security.motionTag',
  'security.heading',
  'security.duration.minutes',
  'security.duration.hours',
  'air.automagic',
  'air.chartTitle',
  'energy.hilo.title',
  'energy.hiloTile',
  'energy.donut.total',
  'energy.chip.rate',
  'energy.rings.kwh',
  'energy.tile.waterLine',
  'energy.load.sum',
  'energy.used.costSub',
  'climate.hpAction',
  'climate.normal',
  'climate.word.auto',
  'climate.word.boost',
  'climate.swing.positionAt',
  'climate.mode',
  'climate.picture.thermostat',
  'car.stamp',
  'car.ford.dated',
  'car.sessions.sessions',
  'car.sessions.date',
  // the same word in both languages: the areas Internet and DNS
  'live.upkeep.updateLine',
  'live.check.health.internet',
  'live.check.health.dns',
  'automations.domain.script',
  'automations.domain.homeassistant',
  'automations.domain.persistentNotification',
  'automations.domain.wakeOnLan',
  'automations.domain.icloud',
  'automations.verb.mediaPause',
  'automations.verb.create',
  'automations.kind.zone',
  'automations.kind.variables',
  'automations.names.more',
  'automations.template.is',
  'automations.value.check',
  'automations.trigger.becomes',
  'automations.trigger.changesTo',
  'automations.condition.attribute',
  'automations.condition.unnamed',
  'automations.action.setTemperature',
  'automations.action.mode',
  'automations.action.verbTarget',
  'automations.timeline.one',
  'automations.timeline.item',
  'automations.elapsed',
  'lights.glance.room',
  'lights.saturation',
  'live.labelWith',
  'live.phaseSpan',
  'live.rate',
  'lights.type',
  'stack.unit.minutes',
  'stack.lights.unit',
  'ask.understood.moments',
  'ask.summary.total',
  'ask.understood.total',
  'ui.tile.kind.thermostat',
  // product names: the three Apple players' kind words (ADR 0078)
  'ui.tile.kind.homePodMini',
  'ui.tile.kind.homePod',
  'ui.tile.kind.appleTv',
  'devices.calendar.agenda',
  'devices.lock.code',
  'devices.cover.position',
  'devices.switch.power',
  'devices.fan.preset',
  'devices.fan.presetNone',
  'devices.fan.oscillate',
  'devices.vacuum.action.pause',
  'devices.pin.timestamp',
  'devices.calendar.week',
  'devices.humidifier.mode',
  'devices.humidifier.mode.normal',
  'devices.humidifier.mode.auto',
  'devices.waterHeater.state',
  'devices.waterHeater.degrees',
  'devices.waterHeater.modeLabel',
  'devices.waterHeater.mode.performance',
  'devices.valve.position',
  'devices.timer.action.pause',
  'devices.alarm.code',
  'houseSettings.section.upkeep',
  'houseSettings.group.hilo',
  'houseSettings.group.hydroQuebec',
  'houseSettings.rooms.item.climate.label',
  'houseSettings.modes.label',
  'houseSettings.review.figures.item.how.option.total',
  'houseSettings.entities.humidex.label',
  'review.monthYear',
  'review.yearSpan',
  'review.fig.cost',
  'review.fig.cop',
  'review.fig.cycles',
  'welcome.found.climate',
  // the Québec grid (spec 55): a source line, a percent, two place names and a chart's name that are the same words in Québec French
  'quebec.sub.plain',
  'quebec.percent',
  'quebec.neighbour.newYork',
  'quebec.neighbour.ontario',
  'quebec.chart.label',
];

describe('the parity check itself', () => {
  test('it tells a plural with other categories, or another argument name, from a match', () => {
    const one = shape(parse('{n, plural, one {# door} other {# doors}}'));
    expect(shape(parse('{n, plural, one {# porte} other {# portes}}'))).toEqual(one);
    expect(shape(parse('{n, plural, other {# portes}}'))).not.toEqual(one);
    expect(shape(parse('{count, plural, one {# porte} other {# portes}}'))).not.toEqual(one);
  });

  test('it sees arguments inside tags, selects, numbers, dates and times', () => {
    const m = parse('<b>{a}</b> {s, select, x {{b}} other {y}} {n, number} {d, date} {t, time}');
    expect(shape(m).args).toEqual(['a', 'b', 'd', 'n', 's', 't']);
  });
});

describe('t()', () => {
  // a test catalog: the shipped ones hold no plural yet, and the cast is the cost of keys nobody ships
  const catalogs = {
    en: {'x.doors': '{n, plural, one {# door open} other {# doors open}}', 'x.hello': 'Hello {name}'},
    fr: {'x.doors': '{n, plural, one {# porte ouverte} other {# portes ouvertes}}', 'x.hello': 'Bonjour {name}'},
  } as unknown as Catalogs;
  const say = (tag: string, key: string, values?: MessageValues) =>
    (createMessages(spec(tag), catalogs).t as (k: string, v?: MessageValues) => string)(key, values);

  test('a plural renders in English', () => {
    expect(say('en-CA', 'x.doors', {n: 1})).toBe('1 door open');
    expect(say('en-CA', 'x.doors', {n: 2})).toBe('2 doors open');
  });

  test('a plural renders in French, where zero and one are both singular', () => {
    expect(say('fr-CA', 'x.doors', {n: 0})).toBe('0 porte ouverte');
    expect(say('fr-CA', 'x.doors', {n: 1})).toBe('1 porte ouverte');
    expect(say('fr-CA', 'x.doors', {n: 2})).toBe('2 portes ouvertes');
  });

  test('a placeholder is filled', () => {
    expect(say('fr-CA', 'x.hello', {name: 'Alex'})).toBe('Bonjour Alex');
  });

  test('an unknown language falls back to the English text', () => {
    expect(say('de-DE', 'x.hello', {name: 'Alex'})).toBe('Hello Alex');
    expect(say('de-DE', 'x.doors', {n: 2})).toBe('2 doors open');
  });

  test('the same key twice gives each call its own values (the compiled message is reused)', () => {
    const t = createMessages(spec('en-CA'), catalogs).t as (k: string, v?: MessageValues) => string;
    expect(t('x.hello', {name: 'A'})).toBe('Hello A');
    expect(t('x.hello', {name: 'B'})).toBe('Hello B');
  });
});
