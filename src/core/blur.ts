// The Blur setting (Live, Light or Off) and what the panel does with it: the strength in force for a device, a setting and a pane.
// Pattern: functional core (Bernhardt, Boundaries): the shell reads the setting, the media query and the user agent, these decide;
// parse at the edge, so a bad stored value becomes the default (King, Parse, don't validate). Spec 30, "The glass recipe", ADR 0042.
// Must not: read a setting, a media query, `navigator` or the DOM, or name a surface (the stylesheets do).

/** The three strengths, in the order the Settings popup lists them: Live (backdrop blur), Light (a pre-blurred copy of the wallpaper, no backdrop filter), Off (solid). */
export const BLURS = ['live', 'light', 'off'] as const;
export type Blur = (typeof BLURS)[number];

/** The stored value as a strength; nothing stored, or anything but the three names, is Live. */
export function parseBlur(stored: string | null | undefined): Blur {
  return BLURS.find(b => b === stored) ?? 'live';
}

/** What decides besides the setting. */
export interface BlurContext {
  /** The device asks for less transparency. */
  reducedTransparency: boolean;
  /** The engine is WebKit (`isWebKit`), where a live blur ghosts over the Automations flow charts. */
  webkit: boolean;
  /** The section shown (its descriptor's key), or null while a room view is. */
  section: string | null;
}

// the Automations descriptor's key
const AUTOMATIONS = 'auto';

/**
 * The strength in force. Reduce Transparency forces Off. On WebKit a Live setting is Light inside the Automations pane; a person
 * who chose Light or Off keeps it.
 */
export function resolveBlur(setting: Blur, context: BlurContext): Blur {
  if (context.reducedTransparency) return 'off';
  if (setting === 'live' && context.webkit && context.section === AUTOMATIONS) return 'light';
  return setting;
}

/**
 * Whether the engine is WebKit: Safari, and every browser on iOS (they all run WebKit). Chrome, Edge and Opera on desktop or Android are Blink,
 * Firefox is Gecko; all of them name "AppleWebKit" in the string, so what follows decides.
 */
export function isWebKit(userAgent: string): boolean {
  if (!/AppleWebKit\//.test(userAgent)) return false;
  if (/\b(CriOS|FxiOS|EdgiOS|OPiOS)\//.test(userAgent)) return true;
  // `HeadlessChrome` is one word, so Chrome is found by its slash, not by a word boundary
  return !/Chrome\/|\b(Chromium|Edg|OPR|Android)\b/.test(userAgent);
}
