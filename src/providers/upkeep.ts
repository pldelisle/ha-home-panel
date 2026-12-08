// Upkeep: Home Assistant's own software that waits for an update and its automatic backup, read from the registries and the states for the Status checks and the smart stack (spec 49).
// Pattern: a specification over the registries and the states (Evans and Fowler), found by platform and translation key as `unifiNetwork` finds its entities (ADR 0025, ADR 0070); `backupLate` lives here because the Status checks and the smart stack both read it.
// Must not: word anything a person reads, read the clock (`now` is passed in), name an entity id, count a device's firmware, or import a feature.
import {DAY_MS, HOUR_MS} from '../core/figures.ts';
import type {ResolvedConfig} from '../core/config.ts';
import type {EntityRegistryEntry, HassEntities, Registries} from '../core/hass.ts';
import {textAttributeOf, textOf} from '../core/states.ts';

/** One update of Home Assistant's own software that waits to be installed. */
export interface UpkeepUpdate {
  id: string;
  /** What the update is for: the entity's `title`, else its name. */
  title: string;
  /** The version it would install (`latest_version`); null when the entity says none. */
  version: string | null;
  /** The update is being installed now. */
  installing: boolean;
}

/** The backup integration's automatic backup, as its sensors say it; a moment is in milliseconds, null when the sensor has none. */
export interface UpkeepBackup {
  lastSuccess: number | null;
  lastAttempt: number | null;
  next: number | null;
  /** A backup is being created now. */
  running: boolean;
}

/** The backup integration's sensors, by translation key. */
const BACKUP_KEYS = [
  'last_successful_automatic_backup',
  'last_attempted_automatic_backup',
  'next_scheduled_automatic_backup',
  'backup_manager_state',
] as const;
type BackupKey = (typeof BACKUP_KEYS)[number];

/** The margin Home Assistant's own Backups page allows before it calls a backup late (a daylight-saving shift). */
export const BACKUP_MARGIN_MS = 3 * HOUR_MS;

/** The enabled entries of the registry, in its order. */
const enabled = ({entities}: Registries): EntityRegistryEntry[] =>
  Object.values(entities ?? {}).filter(entry => !entry.disabled_by);

/** The update entities of Home Assistant's own platforms. */
const updateEntries = (registries: Registries, config: Pick<ResolvedConfig, 'upkeep'>): EntityRegistryEntry[] =>
  enabled(registries).filter(
    entry => entry.entity_id.startsWith('update.') && config.upkeep.updatePlatforms.includes(entry.platform ?? ''),
  );

/** The backup integration's sensors by translation key: the first enabled one of each. */
const backupEntries = (registries: Registries): Partial<Record<BackupKey, string>> => {
  const found: Partial<Record<BackupKey, string>> = {};
  for (const entry of enabled(registries)) {
    if (entry.platform !== 'backup') continue;
    const key = BACKUP_KEYS.find(k => k === entry.translation_key);
    if (key && !found[key]) found[key] = entry.entity_id;
  }
  return found;
};

/** A timestamp sensor's moment in milliseconds; null when it is unknown, unavailable, missing or not a date. */
const momentOf = (states: HassEntities, id: string | undefined): number | null => {
  const at = Date.parse(textOf(states, id) ?? '');
  return Number.isFinite(at) ? at : null;
};

/** Home Assistant's own updates that wait: platform in `config.upkeep.updatePlatforms`, state `on`, not skipped; null when the house has no update entity of those platforms. */
export function upkeepUpdates(
  states: HassEntities,
  registries: Registries,
  config: Pick<ResolvedConfig, 'upkeep'>,
): UpkeepUpdate[] | null {
  const entries = updateEntries(registries, config);
  if (!entries.length) return null;
  return entries.flatMap(({entity_id: id}) => {
    const state = states[id];
    if (state?.state !== 'on') return [];
    const latest = textAttributeOf(states, id, 'latest_version');
    const skipped = textAttributeOf(states, id, 'skipped_version');
    if (skipped !== null && skipped === latest) return [];
    return [
      {
        id,
        title: textAttributeOf(states, id, 'title') || textAttributeOf(states, id, 'friendly_name') || id,
        version: latest,
        installing: state.attributes.in_progress === true,
      },
    ];
  });
}

/** The backup integration's four sensors, by `platform: 'backup'` and translation key; null when the house has none of them. */
export function upkeepBackup(states: HassEntities, registries: Registries): UpkeepBackup | null {
  const ids = backupEntries(registries);
  if (!BACKUP_KEYS.some(key => ids[key])) return null;
  return {
    lastSuccess: momentOf(states, ids.last_successful_automatic_backup),
    lastAttempt: momentOf(states, ids.last_attempted_automatic_backup),
    next: momentOf(states, ids.next_scheduled_automatic_backup),
    running: textOf(states, ids.backup_manager_state) === 'create_backup',
  };
}

/** The ids the two reads need, for the pill's and the stack's subscriptions. */
export function upkeepIds(
  _states: HassEntities,
  registries: Registries,
  config: Pick<ResolvedConfig, 'upkeep'>,
): string[] {
  return [...updateEntries(registries, config).map(entry => entry.entity_id), ...backupIds(registries)];
}

/** The backup integration's sensors alone, for the smart stack's subscription. */
export function backupIds(registries: Registries): string[] {
  return Object.values(backupEntries(registries));
}

/** Null while a backup runs, when automatic backups are not set up (no success and no next), or when all is well. */
export function backupLate(backup: UpkeepBackup, now: number, overdueDays: number): 'overdue' | 'failed' | null {
  const {lastSuccess, lastAttempt, next, running} = backup;
  if (running || (lastSuccess === null && next === null)) return null;
  if (lastAttempt !== null && (lastSuccess === null || lastAttempt > lastSuccess)) return 'failed';
  if (next !== null && now - next > BACKUP_MARGIN_MS) return 'overdue';
  if (lastSuccess !== null && now - lastSuccess > overdueDays * DAY_MS - BACKUP_MARGIN_MS) return 'overdue';
  return null;
}
