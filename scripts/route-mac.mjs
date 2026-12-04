// Chooses where a pull request's end-to-end suite runs (the `route` job of .github/workflows/ci.yml,
// docs/mac-runner.md). There are three places: a fast self-hosted Mac (label `home-panel`, the whole suite in about 20
// minutes with the screenshots), a slower one (label `mac-air`, about 42 minutes with four workers) and GitHub's own
// runners (four shards side by side, about 50 minutes counting the wait for them). GitHub cannot prefer a runner, and
// a job cannot move once it is queued, so the choice is made here, once, when the run starts: the suite goes where it
// would finish first, counting the suites already waiting in each place. With nothing waiting that is the fast Mac, so
// a lone pull request always runs there; the slower Mac takes a run when two or more are ahead of it on the fast one,
// and GitHub takes one when both Macs are that far behind.
//
// What it reads: the other runs of the CI workflow that are not finished, and their jobs, through GitHub's REST API
// with the job's own token (actions: read), and the log of the `route` job of a run that has chosen but whose suite
// job does not exist yet. What it writes: `runner=<place>` to $GITHUB_OUTPUT and a line to the job
// summary. It decides nothing else and changes nothing on GitHub.
//
// It never fails the run: without the token or on an API error the answer is the fast Mac, which is what CI did before
// this script existed. The slower Mac is a choice only with OVERFLOW `on`, GitHub only with SPILL `on`.
import {appendFileSync, realpathSync} from 'node:fs';
import {fileURLToPath} from 'node:url';

export const FAST = 'home-panel';
export const SLOW = 'mac-air';
export const HOSTED = 'github';

// the Mac jobs of a run that carry the suite: `e2e (mac)`, and the `e2e (mac 1/2)` shards of an older branch
const isMacSuite = job => job.name.startsWith('e2e (mac');
// GitHub's own shards (`e2e (1)` …): a run sent there, a fork's pull request, or a run with the Macs off
const isHostedSuite = job => job.name.startsWith('e2e (') && !isMacSuite(job);
const isOpen = job => job.status !== 'completed';
// The line this script prints, which is also how one run learns what another chose: the suite job waits for lint, so
// for the first two minutes or so of a run its choice is nowhere but in the log of its `route` job.
const line = (runner, why) => `End-to-end suite on \`${runner}\`: ${why}.`;

/**
 * The place a `route` job chose, read from its log.
 * @param {string} log the log of a `route` job
 * @returns {string | undefined} `home-panel`, `mac-air` or `github`; undefined when the log has no such line
 */
export function choiceIn(log) {
  const runner = /End-to-end suite on `([a-z-]+)`/.exec(log)?.[1];
  return [FAST, SLOW, HOSTED].includes(runner) ? runner : undefined;
}

/**
 * How many suites wait (or run) in each place, from the unfinished runs other than this one.
 * A run with no suite job yet counts where its `route` job chose (`chosen`), so that runs started within minutes of
 * each other do not all take the same free place. One that has not chosen yet and started before this one is counted
 * on the fast Mac, where it most likely goes.
 * @param {{id: number, chosen?: string, jobs: {name: string, status: string, labels?: string[]}[]}[]} runs the other
 * unfinished runs
 * @param {number} self this run's id (ids grow with time)
 * @returns {{fast: number, slow: number, hosted: number}}
 */
export function waiting(runs, self) {
  let fast = 0;
  let slow = 0;
  let hosted = 0;
  for (const run of runs) {
    if (run.id === self) continue;
    // a run counts once, whatever the number of shards it is split in
    if (run.jobs.some(isHostedSuite)) {
      if (run.jobs.some(job => isHostedSuite(job) && isOpen(job))) hosted += 1;
      continue;
    }
    const suites = run.jobs.filter(isMacSuite);
    if (suites.length === 0) {
      if (run.chosen === SLOW) slow += 1;
      else if (run.chosen === HOSTED) hosted += 1;
      else if (run.chosen === FAST || run.id < self) fast += 1;
      continue;
    }
    const open = suites.filter(isOpen);
    if (open.length === 0) continue;
    if (open.some(job => (job.labels ?? []).includes(SLOW))) slow += 1;
    else fast += 1;
  }
  return {fast, slow, hosted};
}

/**
 * Where this run's suite goes: the place it would finish first. On a tie, the fast Mac, then the slower one.
 * @param {{fast: number, slow: number, hosted: number}} queue the suites ahead in each place
 * @param {{overflow: boolean, spill: boolean, fastMinutes: number, slowMinutes: number, hostedMinutes: number}} options
 * whether the slower Mac and GitHub's runners may be used, and the minutes one run takes in each place
 * @returns {'home-panel' | 'mac-air' | 'github'}
 */
export function route(queue, {overflow, spill, fastMinutes, slowMinutes, hostedMinutes}) {
  const places = [{runner: FAST, done: (queue.fast + 1) * fastMinutes}];
  if (overflow) places.push({runner: SLOW, done: (queue.slow + 1) * slowMinutes});
  if (spill) places.push({runner: HOSTED, done: (queue.hosted + 1) * hostedMinutes});
  // the first of the soonest: `places` is in order of preference
  return places.reduce((best, place) => (place.done < best.done ? place : best)).runner;
}

async function get(path, token) {
  const response = await fetch(`https://api.github.com${path}`, {
    headers: {
      accept: 'application/vnd.github+json',
      authorization: `Bearer ${token}`,
      'x-github-api-version': '2022-11-28',
    },
  });
  if (!response.ok) throw new Error(`GET ${path}: ${response.status}`);
  return response;
}

const api = async (path, token) => (await get(path, token)).json();

// What a run chose, when only its `route` job can say: the job is done and no suite job exists yet. Undefined when
// the run has not chosen, when its suite jobs exist (they say it themselves) or when the log cannot be read.
async function chosen(repository, token, jobs) {
  if (jobs.some(job => job.name.startsWith('e2e'))) return undefined;
  const routed = jobs.find(job => job.name === 'route' && job.status === 'completed');
  if (!routed) return undefined;
  try {
    const log = await get(`/repos/${repository}/actions/jobs/${routed.id}/logs`, token);
    const choice = choiceIn(await log.text());
    console.log(`Run ${routed.run_id} has no suite job yet; its route job chose ${choice}.`);
    return choice;
  } catch (error) {
    console.log(
      `Run ${routed.run_id} has no suite job yet and its route job's log could not be read (${error.message}).`,
    );
    return undefined;
  }
}

// the unfinished runs of the CI workflow, each with its jobs and, before its suite job exists, with what it chose
async function unfinishedRuns(repository, token) {
  const {workflow_runs: runs} = await api(`/repos/${repository}/actions/workflows/ci.yml/runs?per_page=100`, token);
  const open = runs.filter(run => run.status !== 'completed');
  return Promise.all(
    open.map(async run => {
      const {jobs} = await api(`/repos/${repository}/actions/runs/${run.id}/jobs?per_page=100`, token);
      return {id: run.id, jobs, chosen: await chosen(repository, token, jobs)};
    }),
  );
}

// run directly (also through a symlink), not when a test imports it
if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  const {GITHUB_REPOSITORY, GITHUB_RUN_ID, GITHUB_TOKEN, GITHUB_OUTPUT, GITHUB_STEP_SUMMARY} = process.env;
  const options = {
    overflow: process.env.OVERFLOW === 'on',
    spill: process.env.SPILL === 'on',
    fastMinutes: Number(process.env.FAST_MINUTES) || 20,
    slowMinutes: Number(process.env.SLOW_MINUTES) || 42,
    hostedMinutes: Number(process.env.HOSTED_MINUTES) || 50,
  };
  let runner = FAST;
  let why = 'the slower Mac and GitHub’s runners are both off';
  if (options.overflow || options.spill) {
    try {
      const queue = waiting(await unfinishedRuns(GITHUB_REPOSITORY, GITHUB_TOKEN), Number(GITHUB_RUN_ID));
      runner = route(queue, options);
      why =
        `${queue.fast} ahead on the fast Mac (${options.fastMinutes} min each), ` +
        (options.overflow
          ? `${queue.slow} ahead on the slower one (${options.slowMinutes} min each), `
          : 'the slower Mac off, ') +
        (options.spill
          ? `${queue.hosted} ahead on GitHub’s runners (${options.hostedMinutes} min each)`
          : 'GitHub’s runners off');
    } catch (error) {
      why = `the queue could not be read (${error.message}), so the fast Mac`;
    }
  }
  console.log(line(runner, why));
  if (GITHUB_OUTPUT) appendFileSync(GITHUB_OUTPUT, `runner=${runner}\n`);
  if (GITHUB_STEP_SUMMARY) appendFileSync(GITHUB_STEP_SUMMARY, `${line(runner, why)}\n`);
}
