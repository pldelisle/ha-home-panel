// Where the panel's options come from: the saved config in Home Assistant's frontend system data (key `home_panel_config`), else the YAML block, else nothing.
// Pattern: a pure function over two values it is handed (Bernhardt, Boundaries), a tolerant reader (Fowler) of a versioned envelope: a version it does not know is
// ignored and reported, never thrown; the rule is spec 42's source rule and ADR 0054 (saved options live in the frontend system data, one source at a time).
// Must not: touch the DOM, the console or any global (it tells its caller what it ignored), read the clock, merge the two sources (one wins whole), or check the config
// (`checkConfig` and `resolveConfig` read what it returns, unchanged).
import {isRecord} from './config.ts';

/** The system-data key the saved config is under; the layouts and the look are under `home_panel` (ADR 0046), so a large config is not rewritten on every drag. */
export const CONFIG_KEY = 'home_panel_config';

/** Which source the options come from: the saved ones, the YAML block, or neither (a house that was never set up). */
export type ConfigSourceName = 'saved' | 'yaml' | 'none';

export interface ConfigSource {
  source: ConfigSourceName;
  /** What the store resolves from: the saved config, the YAML block as Home Assistant gave it, or an empty one. */
  config: unknown;
}

/** The version of the envelope this panel reads. */
export const SAVED_VERSION = 1;

/** The key Home Assistant adds to every custom panel's config; it is not an option. */
const HOME_ASSISTANT_KEY = '_panel_custom';

/**
 * Chooses the source: `saved` when `saved` is `{version: 1, config: <object>}`; else `yaml` when the YAML config has any key but `_panel_custom`; else `none`, with an
 * empty config. A saved value that is not nothing and not that envelope (another version, a config that is not an object) is ignored, and `onIgnored` is
 * given its `version` each time the function runs: the caller says it once.
 */
export function configSource(
  yamlConfig: unknown,
  saved: unknown,
  onIgnored: (version: unknown) => void = () => {},
): ConfigSource {
  if (saved !== null && saved !== undefined) {
    if (isRecord(saved) && saved.version === SAVED_VERSION && isRecord(saved.config))
      return {source: 'saved', config: saved.config};
    onIgnored(isRecord(saved) ? saved.version : undefined);
  }
  if (isRecord(yamlConfig) && Object.keys(yamlConfig).some(key => key !== HOME_ASSISTANT_KEY))
    return {source: 'yaml', config: yamlConfig};
  return {source: 'none', config: {}};
}
