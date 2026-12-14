import {describe, expect, test, vi} from 'vitest';
import {editSavedConfig, editableConfig} from '../../../src/shell/config-edit.ts';

const saved = (config: Record<string, unknown>) => ({version: 1, config});

const apiOf = (held: unknown, fail?: Error) => ({
  getSystemData: vi.fn(() => Promise.resolve(held)),
  setSystemData: vi.fn(() => (fail ? Promise.reject(fail) : Promise.resolve())),
});

describe('editableConfig', () => {
  test('is the saved config as it is, the YAML block without its own key, or nothing', () => {
    expect(editableConfig(undefined, saved({names: {a: 'b'}}))).toEqual({source: 'saved', config: {names: {a: 'b'}}});
    expect(editableConfig({_panel_custom: {}, rooms: ['climate.den']}, null)).toEqual({
      source: 'yaml',
      config: {rooms: ['climate.den']},
    });
    expect(editableConfig({_panel_custom: {}}, null)).toEqual({source: 'none', config: {}});
  });
});

describe('editSavedConfig', () => {
  const address = '3a1f2b4c5d6e7f80';
  const path = `network.thread.names.${address}`;

  test('reads the key, then writes the whole config with the one path changed', async () => {
    const held = saved({rooms: ['climate.den'], network: {watch: 'device_tracker.printer'}});
    const api = apiOf(held);
    const result = await editSavedConfig({api, yaml: undefined, known: held, path, value: 'Hall hub'});
    const written = saved({
      rooms: ['climate.den'],
      network: {watch: 'device_tracker.printer', thread: {names: {[address]: 'Hall hub'}}},
    });
    expect(result).toEqual({done: 'saved', value: written});
    expect(api.getSystemData).toHaveBeenCalledWith('home_panel_config', {stale: false});
    expect(api.setSystemData).toHaveBeenCalledWith('home_panel_config', written);
  });

  test('turns the YAML block into saved options on the first write, as House settings does', async () => {
    const api = apiOf(null);
    const result = await editSavedConfig({
      api,
      yaml: {_panel_custom: {}, rooms: ['climate.den']},
      known: null,
      path,
      value: 'Hall hub',
    });
    expect(result).toEqual({
      done: 'saved',
      value: saved({rooms: ['climate.den'], network: {thread: {names: {[address]: 'Hall hub'}}}}),
    });
  });

  test('writes nothing when the option already holds the value, saved or in the YAML block', async () => {
    const held = saved({network: {thread: {names: {[address]: 'Hall hub'}}}});
    const api = apiOf(held);
    expect(await editSavedConfig({api, yaml: undefined, known: held, path, value: 'Hall hub'})).toEqual({
      done: 'unchanged',
    });
    const fromYaml = apiOf(null);
    expect(
      await editSavedConfig({
        api: fromYaml,
        yaml: {network: {thread: {names: {[address]: 'Hall hub'}}}},
        known: null,
        path,
        value: 'Hall hub',
      }),
    ).toEqual({done: 'unchanged'});
    expect(api.setSystemData).not.toHaveBeenCalled();
    expect(fromYaml.setSystemData).not.toHaveBeenCalled();
  });

  test('takes what the key holds instead of writing over a change made elsewhere', async () => {
    const elsewhere = saved({names: {a: 'b'}});
    const api = apiOf(elsewhere);
    const result = await editSavedConfig({api, yaml: undefined, known: saved({}), path, value: 'Hall hub'});
    expect(result).toEqual({done: 'conflict', value: elsewhere});
    expect(api.setSystemData).not.toHaveBeenCalled();
  });

  test('says why a refused write was refused, and never throws', async () => {
    const held = saved({});
    const result = await editSavedConfig({
      api: apiOf(held, new Error('Unauthorized')),
      yaml: undefined,
      known: held,
      path,
      value: 'Hall hub',
    });
    expect(result.done).toBe('failed');
  });
});
