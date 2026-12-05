// discovery: what the panel found in the house by itself and what it has no source for, as the welcome sheet's two lists (spec 42, Install 14).
// Pattern: a pure view model over the feature registry (the registry pattern of ADR 0017: the shell asks each plug-in, it never counts a subject's entities): a subject says its own found line (`found`, with the count where one makes
// sense); the shell words only what a subject lacks, from the table below: a line and the field of House settings that would enable it, or none where the way is an integration to install.
// Must not: read an entity or count a subject's entities (a feature's `found` does), touch the DOM or a global, know whether the welcome is due (`welcomeDue`) or draw anything, or import a feature.
import type {MessageKey} from '../core/i18n/en.ts';
import type {FeatureDescriptor, FeatureEnv, FeatureKey} from '../ui/feature.ts';
import type {IconName} from '../ui/icons.ts';

/** One line of the welcome sheet. */
export interface DiscoveryLine {
  key: FeatureKey;
  /** The subject's name, for a button's accessible name. */
  title: string;
  /** The subject's icon and colour token, which its row wears. */
  icon: IconName;
  color: string;
  /** The line in words. */
  text: string;
  /** For a missing line, the field of the config that would enable the subject (a path House settings opens on), or null where none does (an integration to install). Always null for a found line. */
  at: string | null;
}

export interface Discovery {
  found: DiscoveryLine[];
  missing: DiscoveryLine[];
}

/** What a subject that can lack its source needs: the words of its missing line and the field that would enable it (`null`: an integration, not an option). */
const NEEDS: Partial<Record<FeatureKey, {line: MessageKey; at: string | null}>> = {
  lights: {line: 'welcome.missing.lights', at: null},
  climate: {line: 'welcome.missing.climate', at: 'rooms'},
  weather: {line: 'welcome.missing.weather', at: 'entities.weather'},
  car: {line: 'welcome.missing.car', at: null},
  energy: {line: 'welcome.missing.energy', at: 'entities.grid_power'},
  review: {line: 'welcome.missing.review', at: null},
  air: {line: 'welcome.missing.air', at: null},
  media: {line: 'welcome.missing.media', at: null},
  cams: {line: 'welcome.missing.cams', at: null},
  auto: {line: 'welcome.missing.auto', at: null},
};

// Home is the panel itself and Devices has a tab only for what has no other home: neither has a source to find
const SKIPPED: readonly FeatureKey[] = ['home', 'devices'];

/** The line a subject says it found, or null when it has nothing: its tab hidden, or its own reader finding none. A subject with no reader is found whenever its tab shows, as its title. */
function foundLine(feature: FeatureDescriptor, env: FeatureEnv): string | null {
  if (feature.available && !feature.available(env)) return null;
  return feature.found ? feature.found(env) : env.store.t(feature.title);
}

/** What the house has and what it lacks, in registry order. Empty before Home Assistant has answered. */
export function discovery(env: FeatureEnv): Discovery {
  const result: Discovery = {found: [], missing: []};
  if (!env.store.hass) return result;
  const {t} = env.store;
  for (const feature of env.features) {
    if (SKIPPED.includes(feature.key)) continue;
    const title = t(feature.title);
    const text = foundLine(feature, env);
    if (text !== null) {
      result.found.push({key: feature.key, title, icon: feature.icon, color: feature.color, text, at: null});
      continue;
    }
    const needs = NEEDS[feature.key];
    if (needs)
      result.missing.push({
        key: feature.key,
        title,
        icon: feature.icon,
        color: feature.color,
        text: t(needs.line),
        at: needs.at,
      });
  }
  return result;
}
