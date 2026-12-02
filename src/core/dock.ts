// Where the dock sits (at the bottom, on the side with icons, on the side with names) as a setting.
// Pattern: functional core (Bernhardt, Boundaries): parse at the edge, so a bad stored value becomes the default (King, Parse, don't validate), as `blur.ts` does for the Blur setting. ADR 0048.
// Must not: read a setting, a media query or the DOM, or decide what a screen draws (a phone and Material keep the bottom: src/shell/appearance-rules.ts says so).

/** Where the dock sits, in the order the Navigation choice lists them: at the bottom (the default), on the side with icons only, on the side with the names. */
export const DOCKS = ['bottom', 'side', 'side-labels'] as const;

export type Dock = (typeof DOCKS)[number];

/** The stored value as a place; nothing stored, or anything but the three names, is the bottom. */
export function parseDock(stored: string | null | undefined): Dock {
  return DOCKS.find(dock => dock === stored) ?? 'bottom';
}
