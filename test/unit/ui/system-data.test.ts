// SystemDataController at the controller seam (ADR 0005): a fake API, a fake store and a fake host; no Lit element is mounted in Node.
import {describe, expect, test, vi} from 'vitest';
import type {PanelSystemData} from '../../../src/core/ha.ts';
import {withLayout} from '../../../src/core/system-data.ts';
import {SystemDataController, type SystemDataPatch} from '../../../src/ui/controllers/system-data.ts';

/** An API whose reads are held until a test answers them, and whose writes succeed unless `refuse` is set. */
function setup(initial: PanelSystemData | null = {light_order: ['office']}) {
  const reads: {resolve: (v: PanelSystemData | null) => void; reject: (e: unknown) => void}[] = [];
  const writes: [string, PanelSystemData][] = [];
  const state = {refuse: null as Error | null, generation: 1, deps: true};
  const api = {
    getSystemData: vi.fn(() => new Promise<PanelSystemData | null>((resolve, reject) => reads.push({resolve, reject}))),
    setSystemData: vi.fn((key: string, value: PanelSystemData) => {
      writes.push([key, value]);
      return state.refuse ? Promise.reject(state.refuse) : Promise.resolve();
    }),
  };
  const host = {
    active: false,
    addController: vi.fn(),
    removeController: vi.fn(),
    requestUpdate: vi.fn(),
    updateComplete: Promise.resolve(true),
  };
  const store = {
    get generation() {
      return state.generation;
    },
  };
  const controller = new SystemDataController(host, () => (state.deps ? {api, store} : null), 'home_panel');
  const answer = async (value: PanelSystemData | null = initial) => {
    reads.at(-1)!.resolve(value);
    await Promise.resolve();
  };
  /** A save, its fresh read answered with `fresh` (the house's value now), and the save awaited. */
  const save = async (patch: SystemDataPatch, fresh: PanelSystemData | null = initial) => {
    const done = controller.set(patch);
    done.catch(() => {});
    await Promise.resolve();
    reads.at(-1)!.resolve(fresh);
    await done;
  };
  return {controller, api, host, state, reads, writes, answer, save};
}

describe('SystemDataController', () => {
  test("reads parsed, but a save writes the raw value back with the patch, so a newer panel's keys survive", async () => {
    const raw = {
      light_order: ['a'],
      layouts: {
        home: {phone: {items: [{key: 'x', size: 's', note: 'later'}], hidden: []}, xl: {items: [], hidden: []}},
      },
      pages: Array.from({length: 9}, (_, i) => ({id: `p${i}`, name: `P${i}`, icon: 'i'})),
    } as unknown as PanelSystemData;
    const copy = structuredClone(raw);
    const {controller, writes, answer, save} = setup(raw);
    controller.hostConnected();
    await answer();
    expect(controller.parsed.pages).toHaveLength(8);
    expect(controller.parsed.layouts?.home).toEqual({phone: {items: [{key: 'x', size: 's'}], hidden: []}});
    const layout = {items: [{key: 'light:a', size: 's' as const}], hidden: []};
    await save(fresh => ({light_order: ['b'], ...withLayout(fresh, 'lights', 'phone', layout)}), raw);
    expect(writes[0][1]).toEqual({...copy, light_order: ['b'], layouts: {...copy.layouts, lights: {phone: layout}}});
  });

  test('registers with its host and reads once per generation, the same under every config', async () => {
    const {controller, api, host, state, answer} = setup();
    expect(host.addController).toHaveBeenCalledWith(controller);
    controller.hostConnected();
    controller.hostUpdate();
    expect(api.getSystemData).toHaveBeenCalledTimes(1);
    expect(api.getSystemData).toHaveBeenCalledWith('home_panel', {stale: false});
    await answer();
    expect(controller.value).toEqual({light_order: ['office']});
    expect(host.requestUpdate).toHaveBeenCalledTimes(1);
    controller.hostUpdate();
    expect(api.getSystemData).toHaveBeenCalledTimes(1);
    state.generation = 2;
    controller.hostUpdate();
    expect(api.getSystemData).toHaveBeenCalledTimes(2);
    await answer(); // the same value tells the host nothing
    expect(host.requestUpdate).toHaveBeenCalledTimes(1);
  });

  test('reads again when its pane is shown, since another screen may have rearranged meanwhile', () => {
    const {controller, api, host} = setup();
    controller.hostConnected();
    host.active = true;
    controller.hostUpdate();
    controller.hostUpdate();
    expect(api.getSystemData).toHaveBeenCalledTimes(2);
    host.active = false;
    controller.hostUpdate();
    host.active = true;
    controller.hostUpdate();
    expect(api.getSystemData).toHaveBeenCalledTimes(3);
  });

  test('drops a reply that arrives after its host left, and a failed read leaves the value as it was', async () => {
    const {controller, reads, answer} = setup();
    controller.hostConnected();
    controller.hostDisconnected();
    await answer();
    expect(controller.value).toBeNull();
    controller.hostConnected(); // connected again under the same generation and hidden: no read
    expect(reads).toHaveLength(1);
  });

  test('a failed read is quiet', async () => {
    const {controller, reads, state} = setup();
    controller.hostConnected();
    reads[0].reject(new Error('no connection'));
    await Promise.resolve();
    expect(controller.value).toBeNull();
    state.deps = false;
    controller.hostUpdate(); // no store yet: nothing is asked
    expect(reads).toHaveLength(1);
  });

  test('set writes through: the value changes at once, the host is told, and a read in flight cannot undo it', async () => {
    const {controller, host, writes, reads, answer} = setup();
    controller.hostConnected();
    const done = controller.set({light_links: [['a', 'b']]});
    expect(controller.value).toEqual({light_links: [['a', 'b']]}); // at once
    expect(host.requestUpdate).toHaveBeenCalledTimes(1);
    await Promise.resolve();
    reads.at(-1)!.resolve(null);
    await done;
    expect(writes).toEqual([['home_panel', {light_links: [['a', 'b']]}]]);
    reads[0].resolve({light_order: ['stale']});
    await Promise.resolve();
    expect(controller.value).toEqual({light_links: [['a', 'b']]});
    void answer;
  });

  test('a save made before any read is merged into a fresh read: with none, nothing is written and the caller is told', async () => {
    const {controller, writes, reads} = setup(null);
    const done = controller.set(fresh => ({light_links: [['a', 'b']], light_order: fresh?.light_order}));
    done.catch(() => {});
    await Promise.resolve();
    expect(controller.value).toEqual({light_links: [['a', 'b']], light_order: undefined});
    reads.at(-1)!.reject(new Error('no connection'));
    await expect(done).rejects.toThrow('no connection');
    expect(writes).toEqual([]);
    expect(controller.value).toBeNull();
  });

  test("the fresh value's other keys survive a save made on a null or stale value", async () => {
    const {controller, writes, save} = setup(null);
    const layout = {items: [{key: 'card:people', size: 'w' as const}], hidden: []};
    await save(fresh => withLayout(fresh, 'home', 'tablet', layout), {
      light_order: ['kitchen'],
      light_links: [['a', 'b']],
    });
    expect(writes[0][1]).toEqual({
      light_order: ['kitchen'],
      light_links: [['a', 'b']],
      layouts: {home: {tablet: layout}},
    });
    expect(controller.value).toEqual(writes[0][1]);
  });

  test('a refused write keeps the old value and rejects with the reason, for the caller to say', async () => {
    const {controller, state, answer, save} = setup();
    controller.hostConnected();
    await answer();
    state.refuse = new Error('Unauthorized');
    await expect(save({light_order: null})).rejects.toEqual(state.refuse);
    expect(controller.value).toEqual({light_order: ['office']});
  });

  test('a refused write that a later write overtook leaves the later value; with no store yet nothing is written and the caller is told', async () => {
    const {controller, api, state, reads} = setup(null);
    state.refuse = new Error('Unauthorized');
    const first = controller.set({light_order: ['a']});
    first.catch(() => {});
    await Promise.resolve();
    state.refuse = null;
    const second = controller.set({light_order: ['b']});
    await Promise.resolve();
    reads[0].resolve(null);
    await first.catch(() => {});
    await Promise.resolve();
    reads[1].resolve(null);
    await second;
    await first.catch(() => {});
    expect(controller.value).toEqual({light_order: ['b']});
    state.deps = false;
    await expect(controller.set({light_order: ['c']})).rejects.toThrow('not connected');
    expect(controller.value).toEqual({light_order: ['b']});
    expect(api.setSystemData).toHaveBeenCalledTimes(2);
  });

  test('settled is true after the first reply, or the first failure, and false again when the host leaves', async () => {
    const {controller, reads, host} = setup();
    controller.hostConnected();
    expect(controller.settled).toBe(false);
    reads[0].resolve({light_order: ['office']});
    await Promise.resolve();
    expect(controller.settled).toBe(true);
    controller.hostDisconnected();
    expect(controller.settled).toBe(false);
    expect(host.requestUpdate).toHaveBeenCalled();
  });

  test('a failed first read settles too', async () => {
    const {controller, reads} = setup();
    controller.hostConnected();
    reads[0].reject(new Error('no connection'));
    await Promise.resolve();
    await Promise.resolve();
    expect(controller.settled).toBe(true);
  });

  test('a reply equal to what is held changes nothing but settles; a later equal reply does not tell the host again', async () => {
    const {controller, reads, host} = setup();
    controller.hostConnected();
    reads[0].resolve(null);
    await Promise.resolve();
    expect(controller.settled).toBe(true);
    expect(controller.value).toBeNull();
    expect(host.requestUpdate).toHaveBeenCalledTimes(1);
    host.active = true; // shown now: read again
    controller.hostUpdate();
    reads[1].resolve(null);
    await Promise.resolve();
    expect(host.requestUpdate).toHaveBeenCalledTimes(1);
  });

  test('a failed read after the first reply, and a failure that the host leaving overtook, change nothing', async () => {
    const {controller, reads, host} = setup();
    controller.hostConnected();
    reads[0].resolve({light_order: ['a']});
    await Promise.resolve();
    host.active = true;
    controller.hostUpdate();
    reads[1].reject(new Error('no connection'));
    await Promise.resolve();
    await Promise.resolve();
    expect(controller.value).toEqual({light_order: ['a']});
    const other = setup();
    other.controller.hostConnected();
    other.controller.hostDisconnected(); // its read is now older than the host's life
    other.reads[0].reject(new Error('late'));
    await Promise.resolve();
    await Promise.resolve();
    expect(other.controller.settled).toBe(false);
  });

  test('a failed fresh read after a newer save leaves the newer value', async () => {
    const {controller, reads} = setup(null);
    const first = controller.set({light_order: ['a']});
    first.catch(() => {});
    await Promise.resolve();
    const second = controller.set({light_order: ['b']});
    await Promise.resolve();
    reads[0].reject(new Error('no connection'));
    await expect(first).rejects.toThrow('no connection');
    await Promise.resolve();
    reads[1].resolve(null);
    await second;
    expect(controller.value).toEqual({light_order: ['b']});
  });

  test('saves go to Home Assistant one at a time, in order: the second reads after the first has written, so it keeps the first’s keys', async () => {
    const {controller, api, writes, reads} = setup(null);
    expect(controller.busy).toBe(false);
    const first = controller.set(fresh => ({light_order: [...((fresh?.light_order as string[]) ?? []), 'a']}));
    const second = controller.set(fresh => ({light_links: [...((fresh?.light_links as string[][]) ?? []), ['x']]}));
    expect(controller.busy).toBe(true);
    // both show at once, but only the first has asked Home Assistant for its fresh value
    expect(controller.value).toEqual({light_order: ['a'], light_links: [['x']]});
    await Promise.resolve();
    expect(api.getSystemData).toHaveBeenCalledTimes(1);
    reads[0].resolve(null);
    await first;
    expect(writes).toEqual([['home_panel', {light_order: ['a']}]]);
    expect(controller.busy).toBe(true);
    await Promise.resolve();
    // the second reads what the first wrote
    reads[1].resolve({light_order: ['a']});
    await second;
    expect(writes.at(-1)).toEqual(['home_panel', {light_order: ['a'], light_links: [['x']]}]);
    expect(controller.busy).toBe(false);
  });

  test('a refused save does not hold the next one back', async () => {
    const {controller, state, reads, writes} = setup(null);
    state.refuse = new Error('Unauthorized');
    const first = controller.set({light_order: ['a']});
    first.catch(() => {});
    const second = controller.set({light_links: [['x']]});
    await Promise.resolve();
    reads[0].resolve(null);
    await first.catch(() => {});
    state.refuse = null;
    await Promise.resolve();
    reads[1].resolve(null);
    await second;
    expect(writes.at(-1)).toEqual(['home_panel', {light_links: [['x']]}]);
    expect(controller.busy).toBe(false);
  });

  test('adopting a value another reader has: the host is settled at once, and a later read that agrees changes nothing', async () => {
    const {controller, host, answer} = setup({light_order: ['office']});
    controller.hostConnected();
    expect(controller.settled).toBe(false);
    controller.adopt({light_order: ['office']});
    expect(controller.settled).toBe(true);
    expect(controller.value).toEqual({light_order: ['office']});
    expect(host.requestUpdate).toHaveBeenCalledTimes(1);
    await answer({light_order: ['office']});
    expect(host.requestUpdate).toHaveBeenCalledTimes(1);
  });

  test('a value adopted for a house with none saved settles it with nothing', () => {
    const {controller} = setup();
    controller.adopt(null);
    expect(controller.settled).toBe(true);
    expect(controller.value).toBeNull();
  });

  test('an adopted value is replaced by what the house answers, and one that has been read is not replaced by an adoption of the same', async () => {
    const {controller, host, answer} = setup({light_order: ['den']});
    controller.hostConnected();
    controller.adopt({light_order: ['office']});
    await answer({light_order: ['den']});
    expect(controller.value).toEqual({light_order: ['den']});
    host.requestUpdate.mockClear();
    controller.adopt({light_order: ['den']});
    expect(host.requestUpdate).not.toHaveBeenCalled();
  });
});
