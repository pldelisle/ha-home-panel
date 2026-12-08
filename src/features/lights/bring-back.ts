// What the Lights key's Back on brings back, and the scene in force by time of day (spec 51, ADR 0072), and the key's two faces.
// Pattern: pure functions over the tiles (`CommandTile`, `inputs.ts`) and the resolved config, the same shape as `dashboard.ts`; the memory is
// the recorder's, read elsewhere (`src/providers/last-lit.ts`) and passed in.
// Must not: read the clock, `hass` or the recorder (all passed in), send a command, or word a string.
import type {HassEntities} from '../../core/hass.ts';
import type {ResolvedConfig} from '../../core/config.ts';
import type {LastLit} from '../../providers/last-lit.ts';
import type {CommandTile} from './commands.ts';

/** A scene Back on may run, with the lights it names. */
export interface BringBackScene {
  id: string;
  lights: string[];
}

export interface BringBack {
  /** The lights to turn back on, in the tiles' order. */
  lights: string[];
  /** The time-of-day scene in force, with its lights; null when none is configured or the house has no such scene. */
  scene: BringBackScene | null;
  /** Which answer won: the recorder's memory, the configured set, the rooms Adaptive Lighting runs, or none. */
  from: 'memory' | 'set' | 'adaptive' | 'none';
}

/** The scene whose `at` is the latest at or before `minuteOfDay`, else the last of the list (the evening's scene runs past midnight); null for an empty list. */
export function sceneFor(scenes: ResolvedConfig['lightsKey']['scenes'], minuteOfDay: number): string | null {
  if (!scenes.length) return null;
  const sorted = [...scenes].sort((a, b) => a.at - b.at);
  const started = sorted.filter(s => s.at <= minuteOfDay);
  return (started.length ? started[started.length - 1] : sorted[sorted.length - 1]).scene;
}

const membersOf = (states: HassEntities, id: string): string[] => {
  const members: unknown = states[id]?.attributes?.entity_id;
  return Array.isArray(members) ? members.filter((m): m is string => typeof m === 'string') : [id];
};

/** Which lights Back on turns on, the first answer that gives at least one: the memory, the configured set, the adaptive rooms; and the scene in force. */
export function bringBack(
  tiles: readonly CommandTile[],
  key: ResolvedConfig['lightsKey'],
  memory: LastLit | null,
  states: HassEntities,
  minuteOfDay: number,
): BringBack {
  const inHouse = (ids: readonly string[]) => tiles.flatMap(t => t.ids).filter(id => ids.includes(id));
  const set = () => inHouse(key.lights.flatMap(id => membersOf(states, id)));
  const memorised = () => (key.bringBack === 'last' && memory ? inHouse(memory.lights) : []);
  const adaptive = () => tiles.filter(t => t.mode.alOn).flatMap(t => t.ids);
  const answers: [BringBack['from'], () => string[]][] = [
    ['memory', memorised],
    ['set', set],
    ['adaptive', adaptive],
  ];
  let lights: string[] = [];
  let from: BringBack['from'] = 'none';
  for (const [name, read] of answers) {
    const found = read();
    if (found.length) {
      lights = found;
      from = name;
      break;
    }
  }
  const id = sceneFor(key.scenes, minuteOfDay);
  const scene = id ? {id, lights: membersOf(states, id).filter(l => l.startsWith('light.') && l !== id)} : null;
  return {lights, scene: scene && states[scene.id] ? scene : null, from};
}

/** The key's face: All off with the lit count while any light is on, Back on with the count to bring back while all are off, else none. */
export interface LightsKeyView {
  face: 'off' | 'on' | 'none';
  count: number;
}

export function lightsKeyView(tiles: readonly CommandTile[], back: BringBack): LightsKeyView {
  const lit = tiles.reduce((n, t) => n + t.state.on.length, 0);
  if (lit) return {face: 'off', count: lit};
  return back.lights.length ? {face: 'on', count: back.lights.length} : {face: 'none', count: 0};
}
