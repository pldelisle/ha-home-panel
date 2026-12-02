// segTone: the colour a group of a thermostat's or the heat pump's choices wears for a tone.
// Pattern: a pure lookup (the tone's CSS custom property, `<hp-seg tone>` takes a colour), read by the detail's controls and by the tile's mode choice, so a mode is the same colour in both.
// Must not: read an entity or the store, know a hex value (the tokens do), or decide the tone (`climateTone` does).
import type {ClimateTone} from './tone.ts';

/** The colour a group wears for a tone (`<hp-seg tone>` takes a CSS colour); an automatic unit's has none, since both ends are lit. */
export const SEG_TONE: Readonly<Record<ClimateTone, string | undefined>> = {
  heat: 'var(--tile-glow-heat)',
  cool: 'var(--tile-glow-cool)',
  both: undefined,
};
