// A scene's look: the colours and brightness its lights took when it last ran, and which scene was used last (spec 51).
// Pattern: a functional core over `HistoryPoint` rows (`src/core/ha.ts`) read elsewhere (`scene-look-loader.ts`) from the recorder, so a tile shows what the lights did, not a guess.
// Must not: read the clock, `hass` or the recorder (all passed in), word anything, or send a command.
import {kelvinRGB} from '../../core/color.ts';
import type {HistoryPoint} from '../../core/ha.ts';
import type {HassEntities, Registries} from '../../core/hass.ts';
import {isHidden} from '../../core/registry.ts';
import {isAvailable} from '../../core/states.ts';

/** One dot of a scene tile: a light's colour, how bright it was (0 to 1), and whether it was on (off is drawn hollow). */
export interface Swatch {
  color: string;
  level: number;
  on: boolean;
}

/** How many dots a tile draws. */
export const MAX_SWATCHES = 5;

const WARM_WHITE_K = 2700;

/** The `light.*` ids of a scene's `entity_id` attribute, in its order. */
export function sceneLights(states: HassEntities, id: string): string[] {
  const named: unknown = states[id]?.attributes?.entity_id;
  return Array.isArray(named) ? named.filter((e): e is string => typeof e === 'string' && e.startsWith('light.')) : [];
}

const isRgb = (v: unknown): v is [number, number, number] =>
  Array.isArray(v) && v.length >= 3 && v.slice(0, 3).every(n => typeof n === 'number' && Number.isFinite(n));

/** The dot of one point: `rgb_color`, else the colour temperature's white, else the warm white; the level is `brightness / 255`. */
function swatchOf(point: HistoryPoint): Swatch | null {
  if (point.state !== 'on' && point.state !== 'off') return null;
  const a = point.attributes ?? {};
  const rgb: unknown = a.rgb_color;
  const kelvin: unknown = a.color_temp_kelvin;
  const color = isRgb(rgb)
    ? `rgb(${rgb[0]} ${rgb[1]} ${rgb[2]})`
    : kelvinRGB(typeof kelvin === 'number' && Number.isFinite(kelvin) ? kelvin : WARM_WHITE_K);
  const brightness: unknown = a.brightness;
  const level = typeof brightness === 'number' ? Math.max(0, Math.min(1, brightness / 255)) : 1;
  return point.state === 'on' ? {color, level, on: true} : {color, level: 0, on: false};
}

/** One swatch per light that has a point at or before `until`, from its last such point, in the scene's order, at most five. */
export function sceneLook(
  history: Readonly<Record<string, readonly HistoryPoint[]>>,
  lights: readonly string[],
  until: number,
): Swatch[] {
  const swatches: Swatch[] = [];
  for (const id of lights) {
    const upTo = (history[id] ?? []).filter(p => p.lastUpdated <= until);
    const last = upTo[upTo.length - 1];
    const swatch = last ? swatchOf(last) : null;
    if (swatch) swatches.push(swatch);
  }
  return swatches.slice(0, MAX_SWATCHES);
}

/** The id of the visible scene with the latest valid time, when two or more have one; else null (with one, its own "Last 2 h ago" line says it). */
export function usedLast(states: HassEntities, registries: Registries): string | null {
  const ran = Object.keys(states)
    .filter(id => id.startsWith('scene.') && !isHidden(id, registries) && isAvailable(states[id]))
    .map(id => ({id, at: Date.parse(states[id].state)}))
    .filter(s => !isNaN(s.at));
  if (ran.length < 2) return null;
  return ran.reduce((latest, s) => (s.at > latest.at ? s : latest)).id;
}
