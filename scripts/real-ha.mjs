// `npm run real-ha -- <start [tag] | seed | stop>`: a real Home Assistant for the nightly run (ADR 0056), the same in
// the workflow (.github/workflows/nightly.yml) and on a maintainer's machine.
//   start [tag]  starts Home Assistant's container (`stable` by default, or `beta`, `dev`, `2026.12.0`) with the made-up
//                house (test/real-ha/house/) and the integration with its bundle copied in, then seeds it as `seed` does
//   seed         onboards a fresh Home Assistant at REAL_HA_URL through its HTTP API: the owner user (with their person),
//                the long-lived token, the house's lights put in rooms, and the panel's config entry; then checks that the
//                entry loaded and the panel is registered, and writes the address and the token to .real-ha/state.json,
//                which the Playwright project `real-ha` (playwright.real-ha.config.ts) reads
//   stop         saves the container's log to .real-ha/home-assistant.log and removes the container
// Onboarding goes through the HTTP API, the steps the frontend's own onboarding takes, and never by writing .storage,
// whose files change shape between Home Assistant versions. The files are copied into the container with `docker cp`
// rather than mounted, so nothing Home Assistant writes lands on the host as root.
// Run `npm run build` and `npm run integration:link` first. REAL_HA_PORT (8123) and REAL_HA_IMAGE
// (ghcr.io/home-assistant/home-assistant) change where it listens and what it runs.
// Must not: name a real house, write anywhere but .real-ha/, or touch a Home Assistant that was already onboarded (its
// first step refuses, and so does this script).
import {execFileSync, spawnSync} from 'node:child_process';
import {existsSync, mkdirSync, writeFileSync} from 'node:fs';
import {randomBytes} from 'node:crypto';
import {fileURLToPath} from 'node:url';

const root = new URL('..', import.meta.url);
const path = relative => fileURLToPath(new URL(relative, root));

const CONTAINER = 'home-panel-real-ha';
const IMAGE = process.env.REAL_HA_IMAGE ?? 'ghcr.io/home-assistant/home-assistant';
const PORT = Number(process.env.REAL_HA_PORT ?? 8123);
const URL_BASE = (process.env.REAL_HA_URL ?? `http://localhost:${PORT}`).replace(/\/$/, '');
const STATE_DIR = path('.real-ha/');
const STATE_FILE = path('.real-ha/state.json');

// the owner of the made-up house; the onboarding gives them a person, the house's one
const OWNER = {name: 'Alex Example', username: 'owner', language: 'en'};
// the client the onboarding signs in as: Home Assistant's frontend uses its own address, and so does this script
const CLIENT_ID = `${URL_BASE}/`;
// which room each light of test/real-ha/house/configuration.yaml goes in, by the light's unique_id there, and the entity id
// the tests expect it to have; the onboarding makes the rooms in English
const ROOMS = {
  real_ha_kitchen_light: {entityId: 'light.kitchen_light', room: 'Kitchen'},
  real_ha_living_room_light: {entityId: 'light.living_room_light', room: 'Living Room'},
  real_ha_bedroom_light: {entityId: 'light.bedroom_light', room: 'Bedroom'},
};
// Home Assistant takes a while to start, longer on a cold runner and the first time it installs its frontend
const START_TIMEOUT_MS = 5 * 60_000;

const fail = message => {
  console.error(message);
  process.exit(1);
};

const docker = (...args) => execFileSync('docker', args, {encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit']});

/** The JSON of an HTTP call to Home Assistant, or a failure that says which call and what came back. */
async function http(method, url, {token, json, form} = {}) {
  const headers = {};
  if (token) headers.authorization = `Bearer ${token}`;
  let body;
  if (json !== undefined) {
    headers['content-type'] = 'application/json';
    body = JSON.stringify(json);
  } else if (form) body = new URLSearchParams(form);
  const response = await fetch(`${URL_BASE}${url}`, {method, headers, body});
  const text = await response.text();
  if (!response.ok) throw new Error(`${method} ${url} answered ${response.status}: ${text}`);
  return text ? JSON.parse(text) : null;
}

/** Waits until Home Assistant answers its onboarding status, which it does once its HTTP server is up. */
async function waitForHomeAssistant() {
  const until = Date.now() + START_TIMEOUT_MS;
  for (;;) {
    try {
      const response = await fetch(`${URL_BASE}/api/onboarding`);
      if (response.ok) return (await response.json()).map(step => step.step);
    } catch {
      // not listening yet
    }
    if (Date.now() > until) fail(`Home Assistant did not answer at ${URL_BASE} within ${START_TIMEOUT_MS / 1000} s.`);
    await new Promise(resolve => setTimeout(resolve, 2000));
  }
}

/** One authenticated WebSocket connection; `call` sends a command and resolves with its result. */
async function socket(token) {
  const ws = new WebSocket(`${URL_BASE.replace(/^http/, 'ws')}/api/websocket`);
  const pending = new Map();
  let id = 0;
  await new Promise((resolve, reject) => {
    ws.addEventListener('error', () => reject(new Error('the WebSocket did not open')));
    ws.addEventListener('message', event => {
      const message = JSON.parse(event.data);
      if (message.type === 'auth_required') ws.send(JSON.stringify({type: 'auth', access_token: token}));
      else if (message.type === 'auth_ok') resolve();
      else if (message.type === 'auth_invalid')
        reject(new Error(`the WebSocket refused the token: ${message.message}`));
      else if (message.type === 'result') {
        const {resolve: done, reject: refuse, type} = pending.get(message.id);
        pending.delete(message.id);
        if (message.success) done(message.result);
        else refuse(new Error(`${type} failed: ${JSON.stringify(message.error)}`));
      }
    });
  });
  return {
    call: command =>
      new Promise((resolve, reject) => {
        id += 1;
        pending.set(id, {resolve, reject, type: command.type});
        ws.send(JSON.stringify({id, ...command}));
      }),
    close: () => ws.close(),
  };
}

/** The onboarding, the token, the rooms and the config entry; returns what the Playwright project reads. */
async function seed() {
  const steps = await waitForHomeAssistant();
  if (!steps.length) fail(`Home Assistant at ${URL_BASE} answered no onboarding step.`);
  const done = (await http('GET', '/api/onboarding')).filter(step => step.done).map(step => step.step);
  if (done.length) fail(`Home Assistant at ${URL_BASE} is already onboarded (${done.join(', ')}): seed a fresh one.`);

  // 1. the owner, an administrator, whose person the onboarding makes; the answer is a code for the owner's first token
  const password = randomBytes(18).toString('base64url');
  const {auth_code: code} = await http('POST', '/api/onboarding/users', {
    json: {...OWNER, password, client_id: CLIENT_ID},
  });
  const {access_token: access} = await http('POST', '/auth/token', {
    form: {grant_type: 'authorization_code', code, client_id: CLIENT_ID},
  });
  // 2. the rest of the onboarding, as the frontend finishes it: the location is the configuration's, analytics stay off
  await http('POST', '/api/onboarding/core_config', {token: access, json: {}});
  await http('POST', '/api/onboarding/analytics', {token: access, json: {}});
  await http('POST', '/api/onboarding/integration', {
    token: access,
    json: {client_id: CLIENT_ID, redirect_uri: `${URL_BASE}/?auth_callback=1`},
  });

  const ws = await socket(access);
  try {
    // 3. the token the browser signs in with, for a day: the run lasts minutes, and the container is thrown away
    const token = await ws.call({type: 'auth/long_lived_access_token', client_name: 'Nightly run', lifespan: 1});

    // 4. each light in its room, made by the onboarding or here when a version makes other ones. The template lights
    // enter the entity registry only when the template integration has set up, which is after the onboarding answers,
    // so this waits for Home Assistant to be running and then for the three lights to be in the registry.
    await waitForRunning(access);
    const lights = await waitForRegistry(ws);
    const areas = await ws.call({type: 'config/area_registry/list'});
    for (const [uniqueId, {room}] of Object.entries(ROOMS)) {
      const area =
        areas.find(a => a.name.toLowerCase() === room.toLowerCase()) ??
        (await ws.call({type: 'config/area_registry/create', name: room}));
      areas.push(area);
      await ws.call({type: 'config/entity_registry/update', entity_id: lights[uniqueId], area_id: area.area_id});
    }

    // 5. the panel's config entry, through the config flow a household goes through in Settings (one step, no field)
    const flow = await http('POST', '/api/config/config_entries/flow', {token: access, json: {handler: 'home_panel'}});
    const entry =
      flow.type === 'form'
        ? await http('POST', `/api/config/config_entries/flow/${flow.flow_id}`, {token: access, json: {}})
        : flow;
    if (entry.type !== 'create_entry') fail(`The config flow of home_panel ended with ${JSON.stringify(entry)}.`);
    const state = await waitForEntry(access);
    if (state !== 'loaded') fail(`The home_panel entry is ${state}: see Home Assistant's log.`);
    const panels = await ws.call({type: 'get_panels'});
    if (!panels['home-panel']) fail('The home_panel entry loaded, but no panel is registered at /home-panel.');

    // 6. Home Assistant is running since step 4, so the template entities have drawn their state
    const {version} = await http('GET', '/api/config', {token: access});
    mkdirSync(STATE_DIR, {recursive: true});
    writeFileSync(STATE_FILE, `${JSON.stringify({url: URL_BASE, token, version}, null, 2)}\n`);
    console.log(`Home Assistant ${version} at ${URL_BASE} is seeded; its token is in ${STATE_FILE}`);
  } finally {
    ws.close();
  }
}

/** The home_panel entry's state once it has left `not_loaded` and `setup_in_progress`, or the last one seen. */
async function waitForEntry(token) {
  let state = 'missing';
  for (let tries = 0; tries < 30; tries++) {
    const entries = await http('GET', '/api/config/config_entries/entry?domain=home_panel', {token});
    state = entries[0]?.state ?? 'missing';
    if (!['missing', 'not_loaded', 'setup_in_progress'].includes(state)) return state;
    await new Promise(resolve => setTimeout(resolve, 1000));
  }
  return state;
}

/** The entity id of each light of ROOMS, by its unique_id, once all of them are in the entity registry; a light whose
 * entity id is not the one the tests expect fails with both ids. */
async function waitForRegistry(ws) {
  let missing = Object.keys(ROOMS);
  for (let tries = 0; tries < 60; tries++) {
    const entries = await ws.call({type: 'config/entity_registry/list'});
    const ids = {};
    for (const entry of entries) if (entry.unique_id in ROOMS) ids[entry.unique_id] = entry.entity_id;
    missing = Object.keys(ROOMS).filter(uniqueId => !ids[uniqueId]);
    if (!missing.length) {
      for (const [uniqueId, {entityId}] of Object.entries(ROOMS))
        if (ids[uniqueId] !== entityId)
          fail(`The light ${uniqueId} is ${ids[uniqueId]} in the entity registry; the tests expect ${entityId}.`);
      return ids;
    }
    await new Promise(resolve => setTimeout(resolve, 1000));
  }
  // what Home Assistant logged as warnings and errors says why, where the artifact cannot be opened
  const logged = await ws.call({type: 'system_log/list'}).catch(() => []);
  for (const entry of logged) console.error(`${entry.level} ${entry.name}: ${[].concat(entry.message).join(' | ')}`);
  const entries = await ws.call({type: 'config/entity_registry/list'});
  const templated = entries.filter(entry => entry.platform === 'template').map(e => `${e.entity_id} (${e.unique_id})`);
  console.error(`Template entities in the registry: ${templated.join(', ') || 'none'}`);
  const states = await ws.call({type: 'get_states'});
  console.error(`States: ${states.map(state => state.entity_id).join(', ')}`);
  const {components, config_dir: dir} = await ws.call({type: 'get_config'});
  console.error(`Config dir ${dir}; components: ${components.filter(c => !c.includes('.')).join(', ')}`);
  console.error(`Registry entries: ${entries.length}`);
  const log = spawnSync('docker', ['logs', CONTAINER], {encoding: 'utf8'});
  const lines = `${log.stdout ?? ''}${log.stderr ?? ''}`
    .split('\n')
    .filter(line => /error|warning|template/i.test(line));
  console.error(lines.slice(-60).join('\n'));
  fail(`These lights never entered the entity registry: ${missing.join(', ')}. See Home Assistant's log.`);
}

/** Home Assistant's configuration once its state is RUNNING, every integration of the start set up. */
async function waitForRunning(token) {
  const until = Date.now() + START_TIMEOUT_MS;
  for (;;) {
    const config = await http('GET', '/api/config', {token});
    if (config.state === 'RUNNING') return config;
    if (Date.now() > until) fail(`Home Assistant is still ${config.state} after ${START_TIMEOUT_MS / 1000} s.`);
    await new Promise(resolve => setTimeout(resolve, 2000));
  }
}

function start(tag = 'stable') {
  if (!existsSync(path('custom_components/home_panel/frontend/home-panel.js')))
    fail('custom_components/home_panel/frontend/ is empty: run npm run build, then npm run integration:link.');
  // a container left by an earlier run would hold an onboarded Home Assistant
  spawnSync('docker', ['rm', '--force', '--volumes', CONTAINER]);
  docker('pull', '--quiet', `${IMAGE}:${tag}`);
  docker('create', '--name', CONTAINER, '--publish', `${PORT}:8123`, '--env', 'TZ=America/Toronto', `${IMAGE}:${tag}`);
  docker('cp', path('test/real-ha/house/.'), `${CONTAINER}:/config/`);
  docker('cp', path('custom_components/'), `${CONTAINER}:/config/`);
  docker('start', CONTAINER);
  console.log(`Started Home Assistant ${tag} (${IMAGE}) as ${CONTAINER} on port ${PORT}`);
}

function stop() {
  mkdirSync(STATE_DIR, {recursive: true});
  // Home Assistant logs to stderr; the log keeps both streams
  const logs = spawnSync('docker', ['logs', CONTAINER], {encoding: 'utf8'});
  if (logs.status !== 0) {
    console.log(`There was no ${CONTAINER} to remove.`);
    return;
  }
  writeFileSync(path('.real-ha/home-assistant.log'), `${logs.stdout}${logs.stderr}`);
  docker('rm', '--force', '--volumes', CONTAINER);
  console.log(`Removed ${CONTAINER}; its log is in .real-ha/home-assistant.log`);
}

const [command, tag] = process.argv.slice(2);
if (command === 'start') {
  start(tag);
  await seed();
} else if (command === 'seed') await seed();
else if (command === 'stop') stop();
else fail('Usage: npm run real-ha -- start [stable|beta|<version>] | seed | stop');
