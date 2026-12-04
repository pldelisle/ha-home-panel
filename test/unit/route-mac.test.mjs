// scripts/route-mac.mjs chooses where a run's end-to-end suite goes (the `route` job of ci.yml): the fast Mac, the
// slower Mac or GitHub's own runners. The rule under test: the place where the suite would finish first, counting what
// already waits in each.
import {describe, test, expect} from 'vitest';
import {FAST, SLOW, HOSTED, route, waiting} from '../../scripts/route-mac.mjs';

const minutes = {fastMinutes: 20, slowMinutes: 42, hostedMinutes: 50};
const macs = {...minutes, overflow: true, spill: false};
const all = {...minutes, overflow: true, spill: true};
const suite = (status, label = FAST, name = 'e2e (mac)') => ({name, status, labels: [label]});
const other = (name, status = 'completed') => ({name, status, labels: ['ubuntu-24.04-arm']});

describe('route between the two Macs', () => {
  test('a lone run takes the fast Mac', () => {
    expect(route({fast: 0, slow: 0, hosted: 0}, macs)).toBe(FAST);
  });

  test('one run ahead still takes the fast Mac: 40 minutes there, 42 on the slower one', () => {
    expect(route({fast: 1, slow: 0, hosted: 0}, macs)).toBe(FAST);
  });

  test('two runs ahead send the suite to the slower Mac', () => {
    expect(route({fast: 2, slow: 0, hosted: 0}, macs)).toBe(SLOW);
  });

  test('a run already on the slower Mac raises the bar: three ahead on the fast one are not enough, four are', () => {
    expect(route({fast: 3, slow: 1, hosted: 0}, macs)).toBe(FAST);
    expect(route({fast: 4, slow: 1, hosted: 0}, macs)).toBe(SLOW);
  });

  test('with the slower Mac off, the fast Mac whatever waits', () => {
    expect(route({fast: 9, slow: 0, hosted: 0}, {...macs, overflow: false})).toBe(FAST);
  });
});

describe('route with GitHub’s runners as the third place', () => {
  test('a lone run, and one with a single run ahead, stay on the fast Mac', () => {
    expect(route({fast: 0, slow: 0, hosted: 0}, all)).toBe(FAST);
    expect(route({fast: 1, slow: 0, hosted: 0}, all)).toBe(FAST);
  });

  test('the slower Mac comes before GitHub: 42 minutes against 50', () => {
    expect(route({fast: 2, slow: 0, hosted: 0}, all)).toBe(SLOW);
  });

  test('both Macs behind: GitHub', () => {
    expect(route({fast: 2, slow: 1, hosted: 0}, all)).toBe(HOSTED);
  });

  test('a run already on GitHub raises the bar there too', () => {
    expect(route({fast: 3, slow: 1, hosted: 1}, all)).toBe(FAST);
    expect(route({fast: 5, slow: 1, hosted: 1}, all)).toBe(SLOW);
    expect(route({fast: 5, slow: 2, hosted: 1}, all)).toBe(HOSTED);
  });

  test('with the slower Mac off, GitHub takes the run once two are ahead on the fast Mac', () => {
    const fastAndHosted = {...all, overflow: false};
    expect(route({fast: 1, slow: 0, hosted: 0}, fastAndHosted)).toBe(FAST);
    expect(route({fast: 2, slow: 0, hosted: 0}, fastAndHosted)).toBe(HOSTED);
  });

  test('a tie goes to a Mac', () => {
    expect(route({fast: 1, slow: 0, hosted: 0}, {...all, hostedMinutes: 40})).toBe(FAST);
  });
});

describe('waiting', () => {
  const self = 500;
  const none = {fast: 0, slow: 0, hosted: 0};

  test('counts the suites queued or running, by the Mac they asked for', () => {
    const runs = [
      {id: 400, jobs: [other('lint'), suite('in_progress')]},
      {id: 410, jobs: [other('lint'), suite('queued')]},
      {id: 420, jobs: [other('lint'), suite('queued', SLOW)]},
    ];
    expect(waiting(runs, self)).toEqual({fast: 2, slow: 1, hosted: 0});
  });

  test('a suite that is done no longer waits, even while the rest of its run goes on', () => {
    const runs = [{id: 400, jobs: [suite('completed'), other('visual (mac)', 'queued')]}];
    expect(waiting(runs, self)).toEqual(none);
  });

  test('this run does not count itself', () => {
    expect(waiting([{id: self, jobs: [other('lint', 'in_progress')]}], self)).toEqual(none);
  });

  test('an earlier run that has not chosen yet counts on the fast Mac; a later one does not', () => {
    const runs = [
      {id: 499, jobs: [other('lint', 'in_progress')]},
      {id: 501, jobs: [other('lint', 'in_progress')]},
    ];
    expect(waiting(runs, self)).toEqual({fast: 1, slow: 0, hosted: 0});
  });

  test('a run on GitHub’s own shards counts once there, whatever its number of shards, and on no Mac', () => {
    const runs = [
      {id: 400, jobs: [other('e2e (1)', 'in_progress'), other('e2e (2)', 'queued'), other('e2e (3)')]},
      {id: 510, jobs: [other('e2e (1)', 'queued')]},
    ];
    expect(waiting(runs, self)).toEqual({fast: 0, slow: 0, hosted: 2});
  });

  test('GitHub’s shards all done: the run waits nowhere', () => {
    const runs = [{id: 400, jobs: [other('e2e (1)'), other('e2e (2)'), other('visual (mac)', 'queued')]}];
    expect(waiting(runs, self)).toEqual(none);
  });

  test('the two shards of an older branch count as one run', () => {
    const runs = [
      {id: 400, jobs: [suite('in_progress', FAST, 'e2e (mac 1/2)'), suite('queued', FAST, 'e2e (mac 2/2)')]},
    ];
    expect(waiting(runs, self)).toEqual({fast: 1, slow: 0, hosted: 0});
  });

  test('a job without labels counts on the fast Mac', () => {
    expect(waiting([{id: 400, jobs: [{name: 'e2e (mac)', status: 'queued'}]}], self)).toEqual({
      fast: 1,
      slow: 0,
      hosted: 0,
    });
  });
});
