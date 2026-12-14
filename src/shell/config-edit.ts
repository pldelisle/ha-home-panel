// The shell's one-option writer for the saved config (spec 56, the Thread sheet's Name button; ADR 0079): the options as House settings holds them, one path changed, and written under the same rule House settings writes by.
// Pattern: a function over a small gateway it is given (`api`), an optimistic write (Fowler, Patterns of Enterprise Application Architecture, "Optimistic Offline Lock"): the key is read first, and a value other than the one the
// screen knows is taken instead of written over. The baseline is `editableConfig`, which House settings begins from too, so the two edit the same options the same way.
// Must not: draw or word anything (the shell says the outcome), touch the DOM or the console, check or resolve the config, or write more than the one path it is given.
import {rejectionReason, type PanelApi} from '../core/api.ts';
import {isRecord, pruneConfig} from '../core/config.ts';
import {setAt, type Draft} from '../core/config-fields.ts';
import {CONFIG_KEY, SAVED_VERSION, configSource, type ConfigSourceName} from '../core/config-source.ts';
import type {SavedConfigData} from '../core/ha.ts';

/** The key Home Assistant adds to a custom panel's config: not an option, so it is never saved. */
const HOME_ASSISTANT_KEY = '_panel_custom';

/**
 * The options a person edits, and where they are from: the saved config as it is; the YAML block as the panel reads it (without what it cannot read, and without Home Assistant's own key), which the first
 * write turns into saved options (ADR 0079); nothing at all otherwise.
 */
export function editableConfig(yaml: unknown, saved: unknown): {source: ConfigSourceName; config: Draft} {
  const {source, config} = configSource(yaml, saved);
  if (source === 'yaml')
    return {
      source,
      config: Object.fromEntries(Object.entries(pruneConfig(config)).filter(([key]) => key !== HOME_ASSISTANT_KEY)),
    };
  return {source, config: isRecord(config) ? config : {}};
}

/** What a write came to: written (the value the key holds now), or not, and why. */
export type ConfigEditResult =
  | {done: 'saved'; value: SavedConfigData}
  /** The option already holds the value: nothing was written (a YAML block is not turned into saved options for nothing). */
  | {done: 'unchanged'}
  /** The key holds something other than what the screen knew: that, to take in place of the change. */
  | {done: 'conflict'; value: SavedConfigData | null}
  /** Home Assistant refused the read or the write (not an admin, no connection); `reason` is its words. */
  | {done: 'failed'; reason: string};

export interface ConfigEdit {
  /** Home Assistant's system data. */
  api: Pick<PanelApi, 'getSystemData' | 'setSystemData'>;
  /** The YAML block the panel was given. */
  yaml: unknown;
  /** The saved key as the screen last knew it (raw). */
  known: unknown;
  path: string;
  value: unknown;
}

const same = (a: unknown, b: unknown): boolean => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

/** Writes one option, only when it changes it; never throws. */
export async function editSavedConfig({api, yaml, known, path, value}: ConfigEdit): Promise<ConfigEditResult> {
  try {
    const now = await api.getSystemData(CONFIG_KEY, {stale: false});
    if (!same(now, known)) return {done: 'conflict', value: now as SavedConfigData | null};
    const {config} = editableConfig(yaml, now);
    const changed = setAt(config, path, value);
    if (same(changed, config)) return {done: 'unchanged'};
    const next: SavedConfigData = {version: SAVED_VERSION, config: changed};
    await api.setSystemData(CONFIG_KEY, next);
    return {done: 'saved', value: next};
  } catch (error) {
    return {done: 'failed', reason: rejectionReason(error)};
  }
}
