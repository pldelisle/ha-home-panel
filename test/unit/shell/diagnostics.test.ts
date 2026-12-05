// Copy diagnostics (spec 42, Install 17): the text a household pastes into a bug report, and how it leaves the device (shared, copied or shown).
// Pattern: example-based tests of two pure seams (Meszaros, xUnit Test Patterns); the clipboard and the share function are fakes the test hands in.
// Must not: hold a real person, address or device; the house is the full test house, whose names are made up.
import {describe, expect, test, vi} from 'vitest';
import {checkConfig} from '../../../src/core/config.ts';
import {FEATURES} from '../../../src/shell/features.ts';
import {
  deliverDiagnostics,
  diagnostics,
  handheld,
  installKind,
  type DiagnosticsEnv,
} from '../../../src/shell/diagnostics.ts';
import * as full from '../../houses/full.mjs';
import {fakeHass} from '../fake-hass';

const ENV: DiagnosticsEnv = {
  version: '1.2.3',
  haVersion: '2026.12.0',
  moduleUrl: 'https://ha.example/local/home-panel/home-panel.js',
  userAgent: 'Mozilla/5.0 (X11; Linux x86_64) Test/1.0',
  viewport: {width: 1180, height: 820},
  pixelRatio: 2,
  design: 'apple',
  theme: 'auto',
  surface: 'live',
  language: 'en',
  admin: true,
  subjects: [
    {key: 'home', shown: true},
    {key: 'car', shown: false},
  ],
  configSource: 'yaml',
  problems: [],
};

describe('installKind', () => {
  test.each([
    ['https://ha.example/local/home-panel/home-panel.js', 'zip'],
    ['http://ha.example:8123/local/community/home-panel.js?v=3', 'zip'],
    ['https://ha.example/home_panel/static/home-panel.js', 'integration'],
    ['https://ha.example/hacsfiles/home-panel/home-panel.js', 'integration'],
    ['https://ha.example/api/local/x.js', 'integration'],
    ['', 'integration'],
    ['not a url', 'integration'],
  ])('%s is %s', (url, kind) => {
    expect(installKind(url)).toBe(kind);
  });
});

describe('diagnostics', () => {
  test('is lines of key: value, the panel first, with each fact on its own line', () => {
    expect(diagnostics(ENV)).toBe(
      [
        'panel: 1.2.3',
        'home-assistant: 2026.12.0',
        'install: zip',
        'user-agent: Mozilla/5.0 (X11; Linux x86_64) Test/1.0',
        'viewport: 1180x820',
        'pixel-ratio: 2',
        'design: apple',
        'theme: auto',
        'surface: live',
        'language: en',
        'admin: yes',
        'subject.home: shown',
        'subject.car: hidden',
        'config-source: yaml',
        'config-problems: none',
      ].join('\n'),
    );
  });

  test('says unknown for a Home Assistant that gave no version, and no for a member', () => {
    const text = diagnostics({...ENV, haVersion: undefined, admin: false});
    expect(text).toContain('home-assistant: unknown\n');
    expect(text).toContain('admin: no\n');
  });

  test('names the config source it is given, and each problem as its path and message key', () => {
    const text = diagnostics({
      ...ENV,
      configSource: 'saved',
      problems: [
        {path: 'rooms[1].icon', key: 'config.badValue'},
        {path: 'car.paint', key: 'config.unknownKey'},
        {path: 'rooms[0].climat', key: 'config.unknownKeyHint'},
      ],
    });
    expect(text).toContain('config-source: saved\n');
    expect(text).toContain('config-problem: rooms[1].icon config.badValue\n');
    // a setting the panel does not know is the household's own word: only its place in a list is kept
    expect(text).toContain('config-problem: * config.unknownKey\n');
    expect(text).toMatch(/config-problem: rooms\[0\]\.\* config\.unknownKeyHint$/);
  });

  test('a key the household typed (an entity, a name, an unknown setting) is not in a problem’s path', () => {
    const problems = checkConfig({
      'sensor.mine': 1,
      entities: {my_secret_alias: 'nope'},
      names: {en: {'sensor.house_power': 5}},
    });
    const text = diagnostics({...ENV, problems});
    expect(problems.length).toBeGreaterThan(0);
    expect(text).not.toMatch(/sensor|my_secret_alias|house_power/);
    expect(text).toContain('config-problem: entities.* ');
  });

  test('a problem under a custom card’s options keeps only the setting’s name', () => {
    const text = diagnostics({...ENV, problems: [{path: '_panel_custom.my_card.title', key: 'config.wrongType'}]});
    expect(text).toContain('config-problem: _panel_custom.* config.wrongType');
    expect(text).not.toContain('my_card');
  });

  test('puts a user agent that holds a line break back on one line', () => {
    expect(diagnostics({...ENV, userAgent: 'a\nb: c'})).toContain('user-agent: a b: c\n');
  });
});

describe('on the full test house', () => {
  const hass = fakeHass.fromHouse(full);
  const text = diagnostics({
    ...ENV,
    subjects: FEATURES.map(f => ({key: f.key, shown: true})),
    problems: checkConfig({
      'sensor.house_power': 1,
      entities: {'person.alex': 'x'},
      names: {en: {'light.living_room_1': 'x'}},
    }),
  });

  // everything the house is called: ids, the states' names (the people's too), the three registries' names, the house and the signed-in user
  const everyName: unknown[] = [
    ...Object.keys(hass.states),
    ...Object.values(hass.states).map(s => s.attributes.friendly_name),
    ...Object.values(hass.entities ?? {}).flatMap((e): unknown[] => [e.name, e.original_name]),
    ...Object.values(hass.devices ?? {}).flatMap(d => [d.name, d.name_by_user]),
    ...Object.values(hass.areas ?? {}).map(a => a.name),
    hass.config.location_name,
    hass.user?.name,
  ];
  const named = everyName.filter((n): n is string => typeof n === 'string' && n.length >= 4);

  test('the house has something to hide', () => {
    expect(named.length).toBeGreaterThan(50);
    expect(named).toContain('Maple House');
    expect(named).toContain('Alex Example');
  });

  test('no state id, registry name, person or house name appears in the text', () => {
    const lower = text.toLowerCase();
    expect(named.filter(n => lower.includes(n.toLowerCase()))).toEqual([]);
  });
});

describe('handheld', () => {
  test.each([
    ['Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)', 0, true],
    ['Mozilla/5.0 (iPad; CPU OS 18_0 like Mac OS X)', 5, true],
    ['Mozilla/5.0 (Linux; Android 15; Tablet) Chrome/130', 5, true],
    ['Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari/605', 5, true],
    ['Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari/605', 0, false],
    ['Mozilla/5.0 (X11; Linux x86_64) Chrome/130', 0, false],
  ])('%s with %i touch points: %s', (userAgent, maxTouchPoints, expected) => {
    expect(handheld({userAgent, maxTouchPoints})).toBe(expected);
  });
});

describe('deliverDiagnostics', () => {
  const ok = () => Promise.resolve();
  const no = () => Promise.reject(new Error('refused'));

  test('on a phone or tablet with a share function, it shares', async () => {
    const share = vi.fn(ok);
    const clipboard = vi.fn(ok);
    expect(await deliverDiagnostics('x', {share, clipboard, handheld: true})).toBe('shared');
    expect(share).toHaveBeenCalledWith('x');
    expect(clipboard).not.toHaveBeenCalled();
  });

  test('on a desktop with a share function, it copies', async () => {
    const share = vi.fn(ok);
    const clipboard = vi.fn(ok);
    expect(await deliverDiagnostics('x', {share, clipboard, handheld: false})).toBe('copied');
    expect(clipboard).toHaveBeenCalledWith('x');
    expect(share).not.toHaveBeenCalled();
  });

  test('a person who closes the share sheet is left alone', async () => {
    const clipboard = vi.fn(ok);
    const share = () => Promise.reject(new DOMException('closed', 'AbortError'));
    expect(await deliverDiagnostics('x', {share, clipboard, handheld: true})).toBe('cancelled');
    expect(clipboard).not.toHaveBeenCalled();
  });

  test('a share that fails otherwise falls back to the clipboard', async () => {
    const clipboard = vi.fn(ok);
    expect(await deliverDiagnostics('x', {share: no, clipboard, handheld: true})).toBe('copied');
    expect(clipboard).toHaveBeenCalledWith('x');
  });

  test('with a clipboard that refuses, or none, the text is to be shown', async () => {
    expect(await deliverDiagnostics('x', {clipboard: no, handheld: false})).toBe('shown');
    expect(await deliverDiagnostics('x', {handheld: false})).toBe('shown');
    expect(await deliverDiagnostics('x', {share: no, handheld: true})).toBe('shown');
  });

  test('a clipboard function that throws at once is a refusal too', async () => {
    const clipboard = () => {
      throw new Error('blocked');
    };
    expect(await deliverDiagnostics('x', {clipboard, handheld: false})).toBe('shown');
  });
});
