// The ids of the sheets Energy asks the shell for: the page's tiles and cards ask for the detail, the water heater's card, Hilo's card, the energy rings and a load's history, and the pane answers to them.
// Pattern: a named constant for the `<owner>.<name>` id of ADR 0021, so a sheet is asked for by a name the compiler checks.
// Must not: hold anything but the ids, or be imported by the shell for more than naming them.
import {ENERGY_WATER_SHEET} from '../../providers/water-heater-switch.ts';

/** The detail: the history's charts, the Sankey and the donut, in a sheet on every shape (Home's Energy tile and the hero, the chart card and the flow card ask for it). */
export const DETAIL_SHEET = 'energy.detail';

/** The water heater's card in a sheet: its tile asks for it, and so do Home's Water heater tile and a switched water heater's device tile (the id lives in the provider, below both). */
export const WATER_SHEET = ENERGY_WATER_SHEET;

/** Hilo's card in a sheet. */
export const HILO_SHEET = 'energy.hilo';

/** The energy rings in a sheet, the three rows under them (spec 38): the Today tile asks for it. */
export const RINGS_SHEET = 'energy.rings';

/** A load's own history in a sheet (the charger's, the room heating's, the rest of the home's): its tile asks, saying which load. */
export const LOAD_SHEET = 'energy.load';
