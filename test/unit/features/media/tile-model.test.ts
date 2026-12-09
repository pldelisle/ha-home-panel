// mediaTileModel: a player's tile of the Media list as the model `<hp-device-tile>` draws (spec 30 A12): the television and the speakers say one word large,
// take the media tone while they are on, and a speaker's volume is the tile's level, which a slide sets.
import {describe, expect, test} from 'vitest';
import {mediaModel, type MediaTileView} from '../../../../src/features/media/model.ts';
import {mediaTileModel} from '../../../../src/features/media/tile-model.ts';
import {readMedia, type MediaInputs, type SpeakerInputs} from '../../../../src/features/media/inputs.ts';
import type {TvInputs} from '../../../../src/providers/tv-source.ts';
import {tileView} from '../../../../src/ui/device-tile-view.ts';
import {depsOf, fullHouse, readingOf, type Language} from './support.ts';

const unheld = <T>(_key: string, current: T): T => current;

const tvInputs = (over: Partial<TvInputs> = {}): TvInputs => ({
  id: 'media_player.tv',
  name: 'Samsung TV',
  defaultName: 'media.samsungTv',
  areaId: 'living_room',
  wakeButton: null,
  state: 'on',
  source: 'Netflix',
  summarySource: 'Netflix',
  muted: false,
  playback: 'unknown',
  ...over,
});

const speakerInputs = (over: Partial<SpeakerInputs> = {}): SpeakerInputs => ({
  id: 'media_player.hp',
  name: 'HomePod mini',
  areaId: 'living_room',
  device: 'speaker',
  state: 'playing',
  available: true,
  title: 'Test tone',
  artist: 'Nobody',
  album: null,
  picture: null,
  volume: 0.35,
  features: 1 | 4 | 16384,
  ...over,
});

const tilesOf = (inputs: MediaInputs, language: Language = 'en'): MediaTileView[] => {
  const {t, names} = depsOf(fullHouse, language);
  return mediaModel(inputs, {t, names, overlay: unheld}).tiles;
};

const modelsOf = (inputs: MediaInputs, language: Language = 'en') => tilesOf(inputs, language).map(mediaTileModel);

describe('the television', () => {
  test('on: the media wash, the television drawn, its input after the kind word, and no level to slide', () => {
    expect(modelsOf({tv: tvInputs(), speakers: []})).toEqual([
      {
        kind: 'Television · Netflix',
        name: 'Samsung TV',
        state: 'On',
        tone: 'media',
        active: true,
        object: 'television',
        acts: true,
        hint: 'Opens the controls',
      },
    ]);
  });

  test('off: neutral and unlit, and the word says Off', () => {
    expect(modelsOf({tv: tvInputs({state: 'off'}), speakers: []})[0]).toMatchObject({
      kind: 'Television',
      state: 'Off',
      active: false,
    });
  });

  test('not responding says so, and is no unavailable tile: the tap still opens its controls', () => {
    const [model] = modelsOf({tv: tvInputs({state: 'unavailable'}), speakers: []});
    expect(model).toMatchObject({state: 'Not responding', active: false, acts: true});
    expect(model.unavailable).toBeUndefined();
  });

  test('in French', () => {
    expect(modelsOf({tv: tvInputs({state: 'off'}), speakers: []}, 'fr')[0].kind).toBe('Téléviseur');
  });
});

describe('a speaker', () => {
  test('playing: the media wash, the speaker drawn, the track after the kind word, and the volume as the level a slide sets', () => {
    expect(modelsOf({tv: null, speakers: [speakerInputs()]})).toEqual([
      {
        kind: 'Speaker · Test tone · Nobody',
        name: 'Living room',
        state: 'Playing',
        tone: 'media',
        active: true,
        object: 'speaker',
        acts: true,
        hint: 'Opens the controls',
        level: 0.35,
        slide: true,
        slideLabel: 'Living room volume',
        washed: true,
      },
    ]);
  });

  test('paused or idle: unlit, the word says which, and the level is still there to slide', () => {
    const paused = modelsOf({tv: null, speakers: [speakerInputs({state: 'paused'})]})[0];
    expect(paused).toMatchObject({kind: 'Speaker · Test tone · Nobody', state: 'Paused', active: false, level: 0.35});
    const idle = modelsOf({tv: null, speakers: [speakerInputs({state: 'idle', title: null})]})[0];
    expect(idle).toMatchObject({kind: 'Speaker', state: 'Idle', active: false, slide: true});
  });

  test('with a volume shows it as a fill while not playing: the level is washed, so a slide has something to move', () => {
    const {t} = depsOf(fullHouse, 'en');
    for (const state of ['paused', 'idle', 'off']) {
      const view = tileView(modelsOf({tv: null, speakers: [speakerInputs({state})]})[0], t);
      expect([state, view.lit, view.wash]).toEqual([state, false, {shape: 'fill', fraction: 0.35}]);
    }
  });

  test('the slider is named for the volume, the tap for the speaker', () => {
    const {t} = depsOf(fullHouse, 'en');
    const view = tileView(modelsOf({tv: null, speakers: [speakerInputs()]})[0], t);
    expect([view.sliderLabel, view.label]).toEqual(['Living room volume', 'Living room, Playing']);
    expect(view.description).toBe('Speaker · Test tone · Nobody. Opens the controls');
  });

  test('that cannot set a volume has no level and no slide', () => {
    const [model] = modelsOf({tv: null, speakers: [speakerInputs({features: 1 | 16384})]});
    expect(model.level).toBeUndefined();
    expect(model.slide).toBeUndefined();
  });

  test('that is off the air says Unavailable, with no level and no slide', () => {
    const [model] = modelsOf({tv: null, speakers: [speakerInputs({state: 'unavailable', available: false})]});
    expect(model).toMatchObject({state: 'Unavailable', active: false});
    expect(model.slide).toBeUndefined();
    expect(model.washed).toBeUndefined();
  });

  test('in French, the kind word and the state', () => {
    expect(modelsOf({tv: null, speakers: [speakerInputs()]}, 'fr')[0]).toMatchObject({
      kind: 'Haut-parleur · Test tone · Nobody',
      state: 'En lecture',
    });
  });
});

describe('an Apple player', () => {
  test.each([
    ['homePodMini', 'HomePod mini'],
    ['homePod', 'HomePod'],
    ['appleTv', 'Apple TV'],
  ] as const)('a %s is drawn as itself, and its kind word is its model', (device, word) => {
    for (const language of ['en', 'fr'] as const) {
      expect(modelsOf({tv: null, speakers: [speakerInputs({device})]}, language)[0]).toMatchObject({
        object: device,
        kind: `${word} · Test tone · Nobody`,
      });
    }
  });
});

describe('the test house', () => {
  const {states, registries, names} = readingOf(fullHouse);
  const models = modelsOf(readMedia(states, registries, names));
  const {t} = depsOf(fullHouse, 'en');

  test('draws the television, then its speaker', () => {
    expect(models.map(model => [model.object, model.name, model.state])).toEqual([
      ['television', 'Samsung TV', 'On'],
      ['speaker', 'Living room', 'Playing'],
    ]);
  });

  test('and the tile names each by its name and its word for a screen reader', () => {
    expect(models.map(model => tileView(model, t).label)).toEqual(['Samsung TV, On', 'Living room, Playing']);
  });
});
