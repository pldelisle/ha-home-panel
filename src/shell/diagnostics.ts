// Copy diagnostics (spec 42, Install 17): the text a household pastes into a bug report (the version, the browser, what the panel showed), and the way it leaves the device: shared, copied, or shown to select.
// Pattern: functional core, imperative shell (Bernhardt, Boundaries): `diagnostics` is a pure function of a plain environment the shell reads once, and `deliverDiagnostics` takes the clipboard and the share function as parameters, so a test fakes both.
// The text is `key: value` lines, as Home Assistant's own "Download diagnostics" is, and lists only enumerations and counts: what the person typed (a name, an entity, an unknown setting) is left out of a problem's path.
// Must not: read `navigator`, `window` or any global, name a person, an entity, an area, an address or an option's value, or throw (a refusal is an outcome).
import type {ConfigSourceName} from '../core/config-source.ts';

/** What the panel shows, as plain values the shell read: nothing here names the house. */
export interface DiagnosticsEnv {
  /** The panel's build. */
  version: string;
  /** Home Assistant's version, when it says. */
  haVersion: string | undefined;
  /** The URL the panel's module was loaded from (`import.meta.url`): only the kind of install is kept of it. */
  moduleUrl: string;
  userAgent: string;
  viewport: {width: number; height: number};
  pixelRatio: number;
  /** The design, theme and surface (blur) in force: the settings' own words. */
  design: string;
  theme: string;
  surface: string;
  language: string;
  admin: boolean;
  /** Each subject of the registry and whether this house shows it. */
  subjects: readonly {key: string; shown: boolean}[];
  configSource: ConfigSourceName;
  /** What the config checker found: where, and which catalog message says it. */
  problems: readonly {path: string; key: string}[];
}

/** `zip` when the module is served from `/local/` (the `www` folder, the manual install), else `integration` (HACS or the custom component serves it from its own path). */
export function installKind(moduleUrl: string): 'integration' | 'zip' {
  try {
    return new URL(moduleUrl).pathname.startsWith('/local/') ? 'zip' : 'integration';
  } catch {
    return 'integration';
  }
}

// the settings whose keys are the household's own words (an entity, an area, a language's names, a custom card's options): nothing under them is printed
const DICTIONARIES = /^(entities|adaptive_lighting_areas|names|_panel_custom)(?![\w])/;
// the messages that name a key the panel does not know: the key is whatever was typed, so it is not printed
const UNKNOWN_KEY: ReadonlySet<string> = new Set([
  'config.unknownKey',
  'config.unknownKeyHint',
  'config.unknownEntity',
]);

/** A problem's place without anything the household typed: under a dictionary only its name, and for an unknown key only the list place it sits in. */
function placeOf(path: string, key: string): string {
  const dictionary = DICTIONARIES.exec(path);
  if (dictionary) return `${dictionary[1]}.*`;
  if (!UNKNOWN_KEY.has(key)) return path;
  const list = path.lastIndexOf(']');
  return list === -1 ? '*' : `${path.slice(0, list + 1)}.*`;
}

// a value on one line: a line break would end the line it is on
const oneLine = (value: string): string => value.replace(/\s+/g, ' ').trim();

/** The diagnostics text: `key: value` lines, the panel's version first. Contains no name, entity id, area, URL or option value. */
export function diagnostics(env: DiagnosticsEnv): string {
  const lines: [string, string][] = [
    ['panel', env.version],
    ['home-assistant', env.haVersion || 'unknown'],
    ['install', installKind(env.moduleUrl)],
    ['user-agent', env.userAgent],
    ['viewport', `${env.viewport.width}x${env.viewport.height}`],
    ['pixel-ratio', String(env.pixelRatio)],
    ['design', env.design],
    ['theme', env.theme],
    ['surface', env.surface],
    ['language', env.language],
    ['admin', env.admin ? 'yes' : 'no'],
    ...env.subjects.map<[string, string]>(s => [`subject.${s.key}`, s.shown ? 'shown' : 'hidden']),
    ['config-source', env.configSource],
    ...(env.problems.length
      ? env.problems.map<[string, string]>(p => ['config-problem', `${placeOf(p.path, p.key)} ${p.key}`])
      : [['config-problems', 'none'] as [string, string]]),
  ];
  return lines.map(([key, value]) => `${key}: ${oneLine(value)}`).join('\n');
}

/** What the browser says of the device, for `handheld`. */
export interface HandheldHint {
  userAgent: string;
  maxTouchPoints: number;
}

/** A phone or a tablet: iOS and Android say so, and an iPad that asks for the desktop site says Macintosh with a touch screen. */
export function handheld({userAgent, maxTouchPoints}: HandheldHint): boolean {
  return /\b(iPhone|iPad|iPod|Android)\b/.test(userAgent) || (/\bMacintosh\b/.test(userAgent) && maxTouchPoints > 1);
}

/** What the shell has to take the text away with: both are the browser's own, absent where it has none. */
export interface DiagnosticsOut {
  /** `navigator.clipboard.writeText`. */
  clipboard?: (text: string) => Promise<void>;
  /** `navigator.share` with the text. */
  share?: (text: string) => Promise<void>;
  /** The device is a phone or a tablet: only there does Copy diagnostics share. */
  handheld: boolean;
}

/** `shared` and `copied` left the device; `cancelled` is a person who closed the share sheet; `shown` is neither working, so the text goes in a box to select. */
export type Delivered = 'shared' | 'copied' | 'cancelled' | 'shown';

/** Shares the text where the device is a phone or tablet that can, else writes it to the clipboard, else says to show it. A refusal falls to the next way; none throws. */
export async function deliverDiagnostics(
  text: string,
  {clipboard, share, handheld}: DiagnosticsOut,
): Promise<Delivered> {
  if (share && handheld) {
    try {
      await share(text);
      return 'shared';
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') return 'cancelled';
    }
  }
  if (clipboard) {
    try {
      await clipboard(text);
      return 'copied';
    } catch {
      // refused: the text is shown
    }
  }
  return 'shown';
}

/** What the shell hands the settings popup: the text, read when the button is pressed (the viewport and the problems are those of the moment) given the build's version, which the popup already has, and the ways out. */
export interface DiagnosticsPort {
  text: (version: string) => string;
  out: DiagnosticsOut;
}
