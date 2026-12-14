// The registry of the panel's subjects, in rail order: the rail, the dock, the phone's bar and the panes are drawn from it (Devices has a tab only while some device has no other home: its `available` says when).
// Pattern: registry (Fowler, Patterns of Enterprise Application Architecture, Registry) of plug-ins (Plugin): adding a
// subject is one folder and one line here; every subject is a feature's own descriptor since the Automations move (#273).
// The dock (ADR 0043) is a third drawing of the same rows, in the same order: Home first. A house that arranges its dock saves an order and hides sections over this one (`dockRows`, dock.ts).
// Must not: hold state, or list a subject twice.
import type {FeatureDescriptor, FeatureKey} from '../ui/feature.ts';
import {airFeature} from '../features/air/index.ts';
import {automationsFeature} from '../features/automations/index.ts';
import {carFeature} from '../features/car/index.ts';
import {climateFeature} from '../features/climate/index.ts';
import {devicesFeature} from '../features/devices/index.ts';
import {energyFeature} from '../features/energy/index.ts';
import {lightsFeature} from '../features/lights/index.ts';
import {mediaFeature} from '../features/media/index.ts';
import {networkFeature} from '../features/network/index.ts';
import {quebecFeature} from '../features/quebec-grid/index.ts';
import {reviewFeature} from '../features/review/index.ts';
import {securityFeature} from '../features/security/index.ts';
import {weatherFeature} from '../features/weather/index.ts';
import {homeFeature} from './home-feature.ts';

export const FEATURES: readonly FeatureDescriptor[] = [
  homeFeature,
  lightsFeature,
  climateFeature,
  weatherFeature,
  carFeature,
  energyFeature,
  quebecFeature,
  reviewFeature,
  airFeature,
  mediaFeature,
  devicesFeature,
  securityFeature,
  networkFeature,
  automationsFeature,
];

/** The sections the phone's bar holds by default and does not: what a house that has not arranged its dock sees under More, in rail order. */
export const UNDER_MORE: readonly FeatureDescriptor[] = FEATURES.filter(f => !f.phoneBar);

/**
 * The registry in the order a phone starts from when the house has not arranged its dock: the bar's four sections, then what sits under More, each group in rail order. The tablet's dock starts from `FEATURES`.
 * A saved order replaces either (`dockRows`).
 */
export const PHONE_ORDER: readonly FeatureDescriptor[] = [...FEATURES.filter(f => f.phoneBar), ...UNDER_MORE];

export const isFeatureKey = (value: string): value is FeatureKey => FEATURES.some(f => f.key === value);

/**
 * The tab to show: the one asked for when it is a subject of the panel and this house shows it, else Home. A subject
 * the shell has no answer for counts as shown, as `availability` does.
 */
export function visibleTab(tab: string, shown: Readonly<Partial<Record<FeatureKey, boolean>>>): FeatureKey {
  return isFeatureKey(tab) && shown[tab] !== false ? tab : 'home';
}
