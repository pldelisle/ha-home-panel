// The settings reader, given a Map-backed Storage in place of the browser's localStorage.
import {describe, expect, test} from 'vitest';
import {createSettings, type KeyValueStorage} from '../../src/core/settings.ts';

const mapStorage = (init: Record<string, string> = {}) => {
  const map = new Map(Object.entries(init));
  const storage: KeyValueStorage = {
    getItem: k => map.get(k) ?? null,
    setItem: (k, v) => void map.set(k, v),
  };
  return {map, storage};
};

const throwing: KeyValueStorage = {
  getItem: () => {
    throw new Error('blocked');
  },
  setItem: () => {
    throw new Error('quota');
  },
};

const DEFAULTS = {
  theme: 'auto',
  text: 'auto',
  glass: 'dawn',
  wallpaperChoice: '',
  glassLevel: 50,
  accent: '',
  darkFrom: '',
  darkTo: '',
  scope: 'person',
  cards: 'solid',
  tab: 'home',
  design: 'apple',
  seed: 'house',
  blur: 'live',
  dock: 'bottom',
  sleepAfter: '5',
  asleep: 'clock',
  nightFrom: '',
  nightTo: '',
  wakeOn: [],
  openOn: 'last',
  kiosk: 'off',
  kioskSidebar: '',
  nowPlaying: 'off',
  briefDay: '',
};

describe('reading', () => {
  test('a missing key gives the default', () => {
    expect(createSettings(mapStorage().storage).get()).toEqual(DEFAULTS);
  });

  test('every text size the slider stands on, and auto, is read back as stored', () => {
    for (const text of ['smaller', 'normal', 'large', 'larger', 'auto']) {
      const {storage} = mapStorage({'home-panel-text': text});
      expect(createSettings(storage).get().text).toBe(text);
    }
  });

  test('stored values are read from the keys', () => {
    const {storage} = mapStorage({
      'home-panel-theme': 'dark',
      'home-panel-text': 'large',
      'home-panel-glass': 'night',
      'home-panel-wallpaper': 'glass',
      'home-panel-glass-t': '20',
      'home-panel-cards': 'glass',
      'home-panel-tab': 'climate',
      'home-panel-design': 'material',
      'home-panel-seed': 'meadow',
      'home-panel-blur': 'light',
      'home-panel-dock': 'side-labels',
      'home-panel-sleep-after': '1',
      'home-panel-asleep': 'black',
      'home-panel-night-from': '22:00',
      'home-panel-night-to': '06:30',
      'home-panel-wake-on': '["binary_sensor.hall_motion"]',
      'home-panel-open-on': 'room:kitchen',
      'home-panel-kiosk': 'on',
      'home-panel-kiosk-sidebar': 'auto',
      'home-panel-now-playing': 'on',
      'home-panel-accent': '#FF8800',
      'home-panel-dark-from': '20:00',
      'home-panel-dark-to': '07:00',
      'home-panel-scope': 'device',
      'home-panel-brief-day': '2026-11-07',
    });
    expect(createSettings(storage).get()).toEqual({
      theme: 'dark',
      text: 'large',
      glass: 'night',
      wallpaperChoice: 'glass',
      glassLevel: 20,
      accent: '#ff8800',
      darkFrom: '20:00',
      darkTo: '07:00',
      scope: 'device',
      cards: 'glass',
      tab: 'climate',
      design: 'material',
      seed: 'meadow',
      blur: 'light',
      dock: 'side-labels',
      sleepAfter: '1',
      asleep: 'black',
      nightFrom: '22:00',
      nightTo: '06:30',
      wakeOn: ['binary_sensor.hall_motion'],
      openOn: 'room:kitchen',
      kiosk: 'on',
      kioskSidebar: 'auto',
      nowPlaying: 'on',
      briefDay: '2026-11-07',
    });
  });

  test("This screen's keys: a bad value is today's behaviour", () => {
    const {storage} = mapStorage({
      'home-panel-sleep-after': '3',
      'home-panel-asleep': 'off',
      'home-panel-night-from': '25:00',
      'home-panel-night-to': '7',
      'home-panel-wake-on': 'binary_sensor.hall_motion',
      'home-panel-open-on': 'Not a key!',
      'home-panel-kiosk': 'yes',
      'home-panel-kiosk-sidebar': 'always_hidden',
    });
    const s = createSettings(storage).get();
    expect([s.sleepAfter, s.asleep, s.nightFrom, s.nightTo, s.wakeOn, s.openOn, s.kiosk, s.kioskSidebar]).toEqual([
      '5',
      'clock',
      '',
      '',
      [],
      'last',
      'off',
      '',
    ]);
  });

  test("the Morning brief's day: an ISO day is read back and written as it is; anything else is never shown", () => {
    const {map, storage} = mapStorage({'home-panel-brief-day': '2026-11-07'});
    const settings = createSettings(storage);
    expect(settings.get().briefDay).toBe('2026-11-07');
    settings.set('briefDay', '2026-11-08');
    expect(map.get('home-panel-brief-day')).toBe('2026-11-08');
    for (const bad of ['yesterday', '2026-11-7', '']) {
      expect(createSettings(mapStorage({'home-panel-brief-day': bad}).storage).get().briefDay).toBe('');
    }
  });

  test('wakeOn is written as JSON and read back as the list', () => {
    const {map, storage} = mapStorage();
    const settings = createSettings(storage);
    settings.set('wakeOn', ['binary_sensor.a', 'binary_sensor.b']);
    expect(map.get('home-panel-wake-on')).toBe('["binary_sensor.a","binary_sensor.b"]');
    expect(settings.get().wakeOn).toEqual(['binary_sensor.a', 'binary_sensor.b']);
    settings.set('sleepAfter', 'never');
    expect(map.get('home-panel-sleep-after')).toBe('never');
  });

  test('the seed is house unless the stored value names one of the seven', () => {
    expect(createSettings(mapStorage().storage).get().seed).toBe('house');
    expect(createSettings(mapStorage({'home-panel-seed': 'aurora'}).storage).get().seed).toBe('aurora');
    for (const junk of ['', 'Meadow', 'sky', 'none', '#a0e0c4'])
      expect(createSettings(mapStorage({'home-panel-seed': junk}).storage).get().seed).toBe('house');
  });

  test('the design is apple unless the stored value says material', () => {
    expect(createSettings(mapStorage().storage).get().design).toBe('apple');
    expect(createSettings(mapStorage({'home-panel-design': 'material'}).storage).get().design).toBe('material');
    for (const junk of ['', 'Material', 'google', 'apple'])
      expect(createSettings(mapStorage({'home-panel-design': junk}).storage).get().design).toBe('apple');
  });

  test("with no choice stored the design is the device's, and a stored choice wins over it", () => {
    const android = {design: 'material'} as const;
    expect(createSettings(mapStorage().storage, android).get().design).toBe('material');
    expect(createSettings(mapStorage({'home-panel-design': 'apple'}).storage, android).get().design).toBe('apple');
    expect(createSettings(mapStorage({'home-panel-design': 'google'}).storage, android).get().design).toBe('material');
    expect(createSettings(throwing, android).get().design).toBe('material');
  });

  test('the sidebar of 2.x is retired: whatever it stored, the settings have no such field and read the other keys as ever (ADR 0043)', () => {
    for (const stored of ['open', 'collapsed', 'junk']) {
      const settings = createSettings(
        mapStorage({'home-panel-sidebar': stored, 'home-panel-theme': 'dark'}).storage,
      ).get();
      expect(settings).not.toHaveProperty('sidebar');
      expect(settings.theme).toBe('dark');
    }
  });

  test('the retired sidebar key is neither read nor changed: a write of another setting leaves it as it was', () => {
    const {map, storage} = mapStorage({'home-panel-sidebar': 'open'});
    const settings = createSettings(storage);
    settings.get();
    settings.set('theme', 'dark');
    expect(map.get('home-panel-sidebar')).toBe('open');
    expect([...map.keys()].sort()).toEqual(['home-panel-settings', 'home-panel-sidebar', 'home-panel-theme']);
  });

  test('the blur is live unless the stored value names Light or Off', () => {
    expect(createSettings(mapStorage().storage).get().blur).toBe('live');
    expect(createSettings(mapStorage({'home-panel-blur': 'light'}).storage).get().blur).toBe('light');
    expect(createSettings(mapStorage({'home-panel-blur': 'off'}).storage).get().blur).toBe('off');
    for (const junk of ['', 'Light', 'heavy', 'true'])
      expect(createSettings(mapStorage({'home-panel-blur': junk}).storage).get().blur).toBe('live');
  });

  test('the dock is at the bottom unless the stored value names one of the two sides', () => {
    expect(createSettings(mapStorage().storage).get().dock).toBe('bottom');
    for (const dock of ['bottom', 'side', 'side-labels'])
      expect(createSettings(mapStorage({'home-panel-dock': dock}).storage).get().dock).toBe(dock);
    for (const junk of ['', 'Side', 'left', 'right', 'top', 'side labels', 'true'])
      expect(createSettings(mapStorage({'home-panel-dock': junk}).storage).get().dock).toBe('bottom');
    expect(createSettings(throwing).get().dock).toBe('bottom');
  });

  test('the dock is written under its own key, and the retired sidebar key does not stand in for it', () => {
    const {map, storage} = mapStorage({'home-panel-sidebar': 'open'});
    const settings = createSettings(storage);
    expect(settings.get().dock).toBe('bottom');
    settings.set('dock', 'side');
    expect(map.get('home-panel-dock')).toBe('side');
    expect(map.get('home-panel-sidebar')).toBe('open');
  });

  test('the blur is written under its own key', () => {
    const {map, storage} = mapStorage();
    createSettings(storage).set('blur', 'off');
    expect(map.get('home-panel-blur')).toBe('off');
  });

  test('cards are solid unless the stored value says glass', () => {
    expect(createSettings(mapStorage({'home-panel-cards': 'nonsense'}).storage).get().cards).toBe('solid');
    expect(createSettings(mapStorage({'home-panel-cards': 'glass'}).storage).get().cards).toBe('glass');
  });

  test('Now Playing on the idle clock is off unless the stored value says on (spec 47)', () => {
    expect(createSettings(mapStorage().storage).get().nowPlaying).toBe('off');
    expect(createSettings(mapStorage({'home-panel-now-playing': 'on'}).storage).get().nowPlaying).toBe('on');
    expect(createSettings(mapStorage({'home-panel-now-playing': 'ON'}).storage).get().nowPlaying).toBe('off');
    expect(createSettings(mapStorage({'home-panel-now-playing': 'true'}).storage).get().nowPlaying).toBe('off');
  });

  test('Now Playing is written under its own key, and the subscribers are told', () => {
    const {map, storage} = mapStorage();
    const settings = createSettings(storage);
    let told = 0;
    settings.subscribe(() => told++);
    settings.set('nowPlaying', 'on');
    expect(map.get('home-panel-now-playing')).toBe('on');
    expect(settings.get().nowPlaying).toBe('on');
    expect(told).toBe(1);
  });

  test('the wallpaper choice is house or glass, under its own key; anything else is nothing chosen', () => {
    const {map, storage} = mapStorage();
    createSettings(storage).set('wallpaperChoice', 'glass');
    expect(map.get('home-panel-wallpaper')).toBe('glass');
    expect(createSettings(storage).get().wallpaperChoice).toBe('glass');
    expect(createSettings(mapStorage({'home-panel-wallpaper': 'house'}).storage).get().wallpaperChoice).toBe('house');
    expect(createSettings(mapStorage({'home-panel-wallpaper': 'lake'}).storage).get().wallpaperChoice).toBe('');
  });

  test('an empty string gives the default, as the old reads did', () => {
    const {storage} = mapStorage({'home-panel-theme': '', 'home-panel-tab': ''});
    expect(createSettings(storage).get()).toMatchObject({theme: 'auto', tab: 'home'});
  });

  test('a glass level that is not a number gives 50', () => {
    expect(createSettings(mapStorage({'home-panel-glass-t': 'abc'}).storage).get().glassLevel).toBe(50);
  });

  test('a glass level of 250 is clamped to 100 and one below zero to 0', () => {
    expect(createSettings(mapStorage({'home-panel-glass-t': '250'}).storage).get().glassLevel).toBe(100);
    expect(createSettings(mapStorage({'home-panel-glass-t': '-7'}).storage).get().glassLevel).toBe(0);
  });

  test('a storage whose getItem throws gives the defaults', () => {
    expect(createSettings(throwing).get()).toEqual(DEFAULTS);
  });
});

describe('writing', () => {
  test('set writes the key as before and the schema version once, on the first write', () => {
    const {map, storage} = mapStorage();
    const settings = createSettings(storage);
    settings.set('glassLevel', 30);
    settings.set('theme', 'dark');
    settings.set('text', 'small');
    settings.set('glass', 'noon');
    settings.set('tab', 'energy');
    expect(Object.fromEntries(map)).toEqual({
      'home-panel-settings': '1',
      'home-panel-glass-t': '30',
      'home-panel-theme': 'dark',
      'home-panel-text': 'small',
      'home-panel-glass': 'noon',
      'home-panel-tab': 'energy',
    });
    expect(settings.get()).toEqual({
      ...DEFAULTS,
      theme: 'dark',
      text: 'small',
      glass: 'noon',
      glassLevel: 30,
      cards: 'solid',
      tab: 'energy',
      design: 'apple',
      seed: 'house',
      blur: 'live',
      dock: 'bottom',
    });
  });

  test('reading writes nothing', () => {
    const {map, storage} = mapStorage();
    createSettings(storage).get();
    expect(map.size).toBe(0);
  });

  test('a storage whose setItem throws never throws and the version is tried again on the next write', () => {
    const writes: string[] = [];
    let full = true;
    const storage: KeyValueStorage = {
      getItem: () => null,
      setItem: k => {
        if (full) throw new Error('quota');
        writes.push(k);
      },
    };
    const settings = createSettings(storage);
    expect(() => settings.set('tab', 'climate')).not.toThrow();
    full = false;
    settings.set('tab', 'climate');
    expect(writes).toEqual(['home-panel-settings', 'home-panel-tab']);
  });

  test('a fully blocked storage lets both get and set return quietly', () => {
    const settings = createSettings(throwing);
    expect(() => settings.set('theme', 'dark')).not.toThrow();
    expect(settings.get().theme).toBe('auto');
  });
});

describe('subscribing', () => {
  test('a listener is told after each write, and sees the value written', () => {
    const settings = createSettings(mapStorage().storage);
    const seen: string[] = [];
    settings.subscribe(() => seen.push(settings.get().theme));
    settings.set('theme', 'dark');
    settings.set('theme', 'light');
    expect(seen).toEqual(['dark', 'light']);
  });

  test('a listener that stopped is not told again, and the others still are', () => {
    const settings = createSettings(mapStorage().storage);
    const calls: string[] = [];
    const stop = settings.subscribe(() => calls.push('first'));
    settings.subscribe(() => calls.push('second'));
    stop();
    settings.set('text', 'large');
    expect(calls).toEqual(['second']);
  });

  test('a listener that stops another during a write does not change who is told that time', () => {
    const settings = createSettings(mapStorage().storage);
    const calls: string[] = [];
    let stopSecond = () => {};
    settings.subscribe(() => {
      calls.push('first');
      stopSecond();
    });
    stopSecond = settings.subscribe(() => calls.push('second'));
    settings.set('glass', 'lake');
    settings.set('glass', 'sand');
    expect(calls).toEqual(['first', 'second', 'first']);
  });

  test('a write the storage refused still tells the listener, which then reads the unchanged setting', () => {
    const settings = createSettings(throwing);
    const seen: string[] = [];
    settings.subscribe(() => seen.push(settings.get().theme));
    settings.set('theme', 'dark');
    expect(seen).toEqual(['auto']);
  });
});
