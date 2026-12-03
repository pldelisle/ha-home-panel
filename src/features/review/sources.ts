// reviewSources: which statistics this house's Review reads, decided once: the energy dashboard's when it has a grid import, else the panel's own meter and
// power roles read and split the way the Energy tab reads and splits them, else none (the tab is not offered). Spec 45, Review 4.
// Pattern: a pure resolver over plain data (Bernhardt, functional core), with the one-source rule of docs/design.md ("One figure, one source"): the panel's
// split is the shared provider's `flowUses` (ADR 0025), so the Review and the Energy tab cannot disagree on what a use is.
// Must not: call Home Assistant, read the clock, word anything a person reads (an issue is a key), or import another feature or the shell (ADR 0017).
import type {ResolvedConfig} from '../../core/config.ts';
import type {EnergySources, PowerRate} from '../../core/ha.ts';
import type {HassEntities} from '../../core/hass.ts';
import {textAttributeOf} from '../../core/states.ts';
import {flowUses} from '../../providers/power-history.ts';

/** How a statistic gives energy: a `sum` is a meter's kWh, a `mean-power` is an hourly mean in kW, read as kWh (Review 3's `meanAsEnergy`). */
export type SourceKind = 'sum' | 'mean-power';

/** Something the setup lacks that the About sheet and the cover's notice name: a key, worded by the tab. */
export type SetupIssue = 'no-grid' | 'no-price' | 'solar-without-power' | 'battery-without-soc';

/** Where the electricity went: one use, read from one or more statistics added together. */
export interface ReviewUse {
  /** The panel's group (`heat`, `wh`, `ev`) or the dashboard device's statistic. */
  key: string;
  /** The dashboard's name for the device, else its friendly name; null for the panel's groups, which the tab words. */
  name: string | null;
  stats: string[];
  kind: SourceKind;
  /** The device whose statistic already counts this one: shown under it, never added to the total. */
  parent: string | null;
}

/** The statistics the Review reads; `origin` null means the house has nothing to review. */
export interface ReviewSources {
  origin: 'energy-dashboard' | 'panel-config' | null;
  imports: {stat: string; cost: string | null; kind: SourceKind}[];
  exports: {stat: string; compensation: string | null}[];
  solar: string[];
  /** Each battery's meters, its state of charge (%) and its power sensor(s), the peaks' source. */
  batteries: {
    name: string | null;
    charge: string[];
    discharge: string[];
    soc: string | null;
    power: PowerRate | null;
  }[];
  uses: ReviewUse[];
  /** The water meters and their unit (`L`, `gal`, `m³`…; null when the entity has none). */
  water: {stat: string; unit: string | null}[];
  /** The gas meters, their unit, their cost statistic and their fixed price per unit (the energy dashboard's). */
  gas: {stat: string; unit: string | null; cost: string | null; price: number | null}[];
  /** The power sensors the peaks are read from. */
  gridPower: PowerRate[];
  solarPower: PowerRate[];
  issues: SetupIssue[];
}

const NOTHING: ReviewSources = {
  origin: null,
  imports: [],
  exports: [],
  solar: [],
  batteries: [],
  uses: [],
  water: [],
  gas: [],
  gridPower: [],
  solarPower: [],
  issues: ['no-grid'],
};

const signed = (stat: string): PowerRate => ({kind: 'signed', stat, inverted: false});

function fromDashboard(prefs: EnergySources, states: HassEntities): ReviewSources {
  const issues: SetupIssue[] = [];
  if (prefs.grid.imports.every(source => source.cost === null)) issues.push('no-price');
  if (prefs.solar.some(panel => panel.power === null)) issues.push('solar-without-power');
  if (prefs.batteries.some(battery => battery.soc === null)) issues.push('battery-without-soc');
  return {
    origin: 'energy-dashboard',
    imports: prefs.grid.imports.map(({stat, cost}) => ({stat, cost, kind: 'sum'})),
    exports: prefs.grid.exports.map(({stat, cost}) => ({stat, compensation: cost})),
    solar: prefs.solar.map(panel => panel.stat),
    batteries: prefs.batteries.map(({name, charge, discharge, soc, power}) => ({name, charge, discharge, soc, power})),
    uses: prefs.devices.map(({stat, name, parent}) => ({
      key: stat,
      name: name ?? textAttributeOf(states, stat, 'friendly_name'),
      stats: [stat],
      kind: 'sum',
      parent,
    })),
    water: prefs.water.map(({stat}) => ({stat, unit: textAttributeOf(states, stat, 'unit_of_measurement')})),
    gas: prefs.gas.map(({stat, cost, price}) => ({
      stat,
      unit: textAttributeOf(states, stat, 'unit_of_measurement'),
      cost,
      price,
    })),
    gridPower: prefs.grid.power,
    solarPower: prefs.solar.flatMap(panel => panel.power ?? []),
    issues,
  };
}

function fromPanel(
  config: Pick<ResolvedConfig, 'entities' | 'rooms'>,
  meter: string | null,
  grid: string | null,
): ReviewSources {
  // the grid's power first: the Energy tab's month is its hourly means, and one figure has one source (docs/design.md); the meter when there is no power
  const imports: ReviewSources['imports'] = grid
    ? [{stat: grid, cost: null, kind: 'mean-power'}]
    : meter
      ? [{stat: meter, cost: null, kind: 'sum'}]
      : [];
  const uses = flowUses(config).flatMap(({key, power, energy}): ReviewUse[] => {
    if (energy) return [{key, name: null, stats: [energy], kind: 'sum', parent: null}];
    return power.length > 0 ? [{key, name: null, stats: [...power], kind: 'mean-power', parent: null}] : [];
  });
  return {...NOTHING, origin: 'panel-config', imports, uses, gridPower: grid ? [signed(grid)] : [], issues: []};
}

/** The statistics this house's Review reads: the energy dashboard first, the panel's meter and power roles next, else nothing. */
export function reviewSources(
  prefs: EnergySources | null,
  config: Pick<ResolvedConfig, 'entities' | 'rooms'>,
  states: HassEntities,
): ReviewSources {
  if (prefs && prefs.grid.imports.length > 0) return fromDashboard(prefs, states);
  const {energy, grid} = config.entities;
  if (energy || grid) return fromPanel(config, energy, grid);
  return NOTHING;
}

/** The uses a total adds: the top-level ones, since a child's energy is already in its parent's. */
export const countedUses = (sources: Pick<ReviewSources, 'uses'>): ReviewUse[] =>
  sources.uses.filter(use => use.parent === null);
