// readScene and sceneIds over a real store (spec 47): what the scene's two elements read, and the ids they listen to.
import {describe, expect, test} from 'vitest';
import {sceneIds} from '../../../../src/features/now-playing/ids.ts';
import {readScene} from '../../../../src/features/now-playing/reading.ts';
import {resolveConfig} from '../../../../src/core/config.ts';
import {createStore} from '../../../../src/core/store.ts';
import type {FakeHass} from '../../fake-hass.ts';
import {fullHouse, storeOf} from '../media/support.ts';

const NOW = Date.parse('2026-11-07T23:30:00-05:00');
const SPEAKER = 'media_player.living_room_speaker';

/** the full house with the speaker paused `ago` milliseconds before NOW */
const pausedAgo = (ago: number): FakeHass => ({
  ...fullHouse,
  states: {
    ...fullHouse.states,
    [SPEAKER]: {...fullHouse.states[SPEAKER], state: 'paused', last_changed: new Date(NOW - ago).toISOString()},
  },
});

describe('readScene', () => {
  test('the full house: its speaker plays "Test tone" by "Nobody" in the living room', () => {
    expect(readScene(storeOf(fullHouse), NOW)).toMatchObject({
      title: 'Test tone',
      artist: 'Nobody',
      place: 'Living room',
      picture: null,
      until: null,
    });
  });

  test('a speaker paused a moment ago is held until fifteen seconds after the pause', () => {
    expect(readScene(storeOf(pausedAgo(5_000)), NOW)?.until).toBe(NOW + 10_000);
    expect(readScene(storeOf(pausedAgo(20_000)), NOW)).toBeNull();
  });

  test('before Home Assistant’s first states: nothing', () => {
    const store = createStore({defaultTimeZone: 'America/Toronto', resolve: resolveConfig});
    expect(readScene(store, NOW)).toBeNull();
    expect(sceneIds(store)).toEqual([]);
  });
});

describe('sceneIds', () => {
  test('every media player of the house', () => {
    expect(sceneIds(storeOf(fullHouse))).toEqual(['media_player.living_room_tv', SPEAKER]);
  });
});
