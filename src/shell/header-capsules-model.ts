// headerCapsules: the two capsules of the header bar, how many lights are on and the house's power, with the tab each leads to (spec 30 ticket A6).
// Pattern: a pure view-model function (Fowler, PoEAA, Presentation Model) over the store: the lights are counted as the Lights tab's tiles group them (`lightAreas`),
// the power is the grid's reading as the Energy tile says it (`powerNow`, `power`), so a capsule and a tile never disagree; the words are catalog messages.
// Must not: import Lit or the DOM, read the clock, or word a string of its own (the catalogs do).
import {power} from '../core/i18n/format.ts';
import {registriesOf} from '../core/registry.ts';
import type {PanelStore} from '../core/store.ts';
import {lightAreas} from '../providers/light-areas.ts';
import {powerNow} from '../providers/power.ts';
import {lightIds} from '../features/lights/index.ts';
import type {FeatureKey} from '../ui/feature.ts';
import type {IconName} from '../ui/icons.ts';

/** What the store must answer: the states and the registries, the config, the names, the catalog and the formats. */
export type CapsuleStore = Pick<PanelStore, 'hass' | 'config' | 'names' | 't' | 'fmt'>;

export interface HeaderCapsule {
  key: 'lights' | 'energy';
  icon: IconName;
  /** "4 lights on", "Lights off", "3.2 kW". */
  label: string;
  /** What a screen reader says for the button: the label, with the power named ("House power, 3.2 kW"), since "3.2 kW" alone does not say what it is. */
  name: string;
  /** Where a tap goes. */
  tab: FeatureKey;
}

/** The capsules the house has: Lights always (it says "Lights off" at none), the power only while the grid sensor reads a number; none before the first states. */
export function headerCapsules({hass, config, names, t, fmt}: CapsuleStore): HeaderCapsule[] {
  if (!hass) return [];
  const on = lightAreas(hass.states, registriesOf(hass), names, config)
    .flatMap(area => area.ids)
    .filter(id => hass.states[id]?.state === 'on').length;
  const lights = on ? t('lights.lightsOn', {n: on}) : t('home.header.lightsOff');
  const capsules: HeaderCapsule[] = [{key: 'lights', icon: 'bulb', label: lights, name: lights, tab: 'lights'}];
  const kw = powerNow(hass.states, config).grid;
  if (kw !== null) {
    const label = power(fmt, kw * 1000);
    capsules.push({key: 'energy', icon: 'bolt', label, name: t('home.header.power', {power: label}), tab: 'energy'});
  }
  return capsules;
}

/** The ids the capsules read: every light, and the grid's sensors (the live one, else the meter). */
export function headerCapsuleIds(store: Pick<PanelStore, 'hass' | 'config'>): string[] {
  const {grid, gridLive} = store.config.entities;
  return [...lightIds(store), ...[gridLive ?? grid].filter((id): id is string => !!id)];
}
