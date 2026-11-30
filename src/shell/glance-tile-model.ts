// glanceTileModel: one of Home's six summary tiles as the model `<hp-device-tile>` draws (spec 30 ticket A6, ADR 0044, the owner's "status view" of 2026-11-30).
// Pattern: a pure view-model function (Fowler, PoEAA, Presentation Model; Feathers, The Humble Dialog Box): the readers' words (`GlanceView`) go to the tile
// untouched, and the one thing added is how each subject looks, a colour and a drawn object, a table so the six stay alike and a seventh is a row.
// Must not: word a string (the readers do), read an entity or the clock, import Lit or the DOM, or style the tile: it passes a model.
import type {TileModel, Tone} from '../ui/device-tile-view.ts';
import type {GlanceView} from '../ui/glance.ts';
import type {ObjectKey} from '../ui/object-keys.ts';

interface Look {
  tone: Tone;
  object: ObjectKey;
}

/**
 * What each subject wears, by the key of its reader, in the row's order: the colour of its corner wash (amber, heating, teal, blue, green, orange: the sketch's
 * board of the status view) and the thing drawn at its bottom right. The tones are the tile's own; the sketch's blue and green are the tones `air` and `ok`.
 */
export const GLANCE_LOOKS: Readonly<Record<string, Look>> = {
  lights: {tone: 'light', object: 'lamp'},
  climate: {tone: 'heat', object: 'thermostat'},
  car: {tone: 'car', object: 'car'},
  energy: {tone: 'air', object: 'plug'},
  air: {tone: 'ok', object: 'purifier'},
  water: {tone: 'warn', object: 'waterHeater'},
};

/**
 * The tile for a reading: the label is the name, the value the state (large), the line the grey status line under it, a `›` leads to the tab. The wash is
 * always on (`washed`: a calm colour at rest, as a closed door's green) and the badge lights only while the car charges. A subject with no look is a plain tile.
 */
export function glanceTileModel(view: GlanceView): TileModel {
  const look = GLANCE_LOOKS[view.key];
  // a reading that is missing is a word, and the word is drawn in the line's style, never as the big figure (#385)
  const missing = view.missing === true;
  return {
    name: view.label,
    state: missing ? '' : view.value,
    line: missing ? [view.value, view.line].filter(Boolean).join(' · ') : view.line,
    icon: view.icon,
    tone: look?.tone ?? 'neutral',
    object: look?.object,
    washed: look !== undefined,
    active: view.charging === true,
    summary: true,
    chevron: true,
    acts: true,
  };
}
