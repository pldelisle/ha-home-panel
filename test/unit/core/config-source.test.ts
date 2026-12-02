// configSource (spec 42, "the source rule"): each branch, and what a saved value it does not know says.
import {describe, expect, test, vi} from 'vitest';
import {CONFIG_KEY, configSource} from '../../../src/core/config-source.ts';

const yaml = {people: ['Alex'], _panel_custom: {name: 'home-panel'}};

describe('configSource', () => {
  test('the key is its own, beside the layouts', () => {
    expect(CONFIG_KEY).toBe('home_panel_config');
  });

  test('saved options win over the YAML block, whole', () => {
    const saved = {version: 1, config: {rooms: ['climate.office']}};
    expect(configSource(yaml, saved)).toEqual({source: 'saved', config: {rooms: ['climate.office']}});
  });

  test('an empty saved config is still saved: a house that cleared its options does not fall back', () => {
    expect(configSource(yaml, {version: 1, config: {}})).toEqual({source: 'saved', config: {}});
  });

  test('the YAML block is the source when nothing is saved', () => {
    expect(configSource(yaml, null)).toEqual({source: 'yaml', config: yaml});
    expect(configSource(yaml, undefined)).toEqual({source: 'yaml', config: yaml});
  });

  test('a block with only the key Home Assistant adds is nothing', () => {
    expect(configSource({_panel_custom: {name: 'home-panel'}}, null)).toEqual({source: 'none', config: {}});
  });

  test('no block, an empty one and one that is not a block are nothing', () => {
    expect(configSource(undefined, null)).toEqual({source: 'none', config: {}});
    expect(configSource({}, null)).toEqual({source: 'none', config: {}});
    expect(configSource(['people'], null)).toEqual({source: 'none', config: {}});
    expect(configSource('people', null)).toEqual({source: 'none', config: {}});
  });

  test('a saved version it does not know is ignored and reported, and the YAML block is the source', () => {
    const ignored = vi.fn();
    expect(configSource(yaml, {version: 2, config: {rooms: []}}, ignored)).toEqual({source: 'yaml', config: yaml});
    expect(ignored).toHaveBeenCalledExactlyOnceWith(2);
  });

  test('a saved value of an unknown version with no YAML is nothing', () => {
    const ignored = vi.fn();
    expect(configSource({}, {version: 7, config: {}}, ignored)).toEqual({source: 'none', config: {}});
    expect(ignored).toHaveBeenCalledWith(7);
  });

  test.each([
    ['a config that is not a block', {version: 1, config: ['a']}, 1],
    ['a config that is missing', {version: 1}, 1],
    ['no version', {config: {}}, undefined],
    ['text', 'saved', undefined],
    ['a list', [1], undefined],
  ])('%s is ignored and reported', (_name, saved, version) => {
    const ignored = vi.fn();
    expect(configSource(yaml, saved, ignored)).toEqual({source: 'yaml', config: yaml});
    expect(ignored).toHaveBeenCalledWith(version);
  });

  test('a caller that does not ask what was ignored still gets the answer', () => {
    expect(configSource(yaml, {version: 3})).toEqual({source: 'yaml', config: yaml});
  });

  test('nothing saved is not reported', () => {
    const ignored = vi.fn();
    configSource(yaml, null, ignored);
    configSource(yaml, undefined, ignored);
    expect(ignored).not.toHaveBeenCalled();
  });
});
