// climateTone: which colour a thermostat's or heat pump's controls wear: heat's, cool's, or both ends for a unit that does either.
// Pattern: a pure decision table (Fowler, Replace Conditional with Polymorphism's data cousin), read by the model for the dial and the controls; the owner's rule of 2026-12-01 is that cooling is blue
// (`--tile-glow-cool`, `--tile-wash-cool`) and heating is orange (`--tile-glow-heat`, `--tile-wash-heat`), so a unit in `cool` mode wears blue even while it idles, as `onCoolingSide` has it for the tiles.
// Must not: read an entity or the store, know a colour (the CSS maps the three words), or say anything about a unit that is off (its owner draws no arc and no tone for that).

/** What the controls wear: `heat` is orange, `cool` is blue, `both` is a unit that heats and cools by itself (the arc runs from blue to orange, the figures keep the text colour). */
export type ClimateTone = 'heat' | 'cool' | 'both';

/**
 * The tone of a unit from its mode (`heat`, `cool`, `heat_cool`, `auto`, `dry`, `fan_only`, or null) and what it is doing now (`hvac_action`, or null). The mode decides when it names a side;
 * an automatic unit follows its action, and shows both ends while it idles.
 */
export function climateTone(mode: string | null, action: string | null): ClimateTone {
  if (mode === 'cool') return 'cool';
  if (mode === 'heat') return 'heat';
  if (action === 'cooling') return 'cool';
  if (action === 'heating') return 'heat';
  return mode === 'auto' || mode === 'heat_cool' ? 'both' : 'heat';
}
