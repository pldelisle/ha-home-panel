// The connection map's partial states (spec 54, "Empty and partial states"): what the sheet says besides the picture while the house is still being read, when there is no equipment layer and when there is no device to draw.
// Pattern: a pure view-model function (Fowler's humble object, the other half): the sheet's notes are decided here from the registries, the manifests' answer and the tree, so the element only draws the ones that hold. Source: spec 54 ("Loading: the equipment
// tree first, the rest as the registries arrive"; "No UniFi: ... a line says Network equipment unknown"; "A layer with no devices is not drawn, not drawn empty"): the registries come in over the connection after the states, so until they have the picture is not
// drawn (a drawing of Home Assistant alone would be a flash of empty, redrawn a moment later); once they have, the equipment and every radio device are drawn with the provider's tables classing the rest, and the manifests, which only tell cloud from local, redraw it.
// Must not: import Lit or the DOM, read the clock, draw or word anything (the catalog says it), or decide where a device hangs (the model does).
import type {Registries} from '../../../core/hass.ts';
import type {Manifests} from '../../../providers/integration-manifests.ts';
import type {ConnectionModel} from './model.ts';

/** What the sheet says besides the picture. */
export interface SheetState {
  /** The registries are not here yet: nothing is drawn but a line that says the devices are being read. */
  reading: boolean;
  /** The registries are here and the manifests are still on their way: the picture is drawn as the tables class it, with the line that says the rest is coming. */
  settling: boolean;
  /** The house has no equipment layer (no UniFi gateway): the branches hang off Home Assistant, and "Network equipment unknown" is said. Never while the registries are being read. */
  equipmentUnknown: boolean;
  /** There is no device to draw (all hidden, or none classed): Home Assistant alone, and a line that says so. Never while the registries are being read. */
  empty: boolean;
}

/**
 * The sheet's state. `manifests` is the loader's answer: undefined while it is on its way, null when the call failed (the tables class the house for good), else the manifests; `tree` is null before Home Assistant has answered at all.
 */
export function sheetStateOf(
  registries: Registries,
  manifests: Manifests | null | undefined,
  tree: ConnectionModel | null,
): SheetState {
  const reading = !tree || !registries.devices || !registries.entities;
  return {
    reading,
    settling: !reading && manifests === undefined,
    equipmentUnknown: !reading && !tree.equipment,
    empty: !reading && tree.counts.total === 0,
  };
}
