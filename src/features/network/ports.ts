// portLayout: the ports of a switch or a gateway placed as on the front of the device, in two rows, and coloured by their link speed.
// Pattern: a pure geometry function (ADR 0013; Bernhardt, functional core): ports in, cells with a row, a column and a colour out, drawn by `<hp-port-panel>` and worded by the model. A port with a number sits at its place, odd on
// the top row and even below, two to a column; the SFP ports follow in a group of their own to the right; a port the household named has no number in anything Home Assistant gives (the controller's name replaces "Port N" in the
// entity's name), so it fills the free places in the order of its name and keeps that name for its label. Colour is the link speed's: down an outline in `--fg3`, 10 and 100 Mb/s `--warn`, 1 Gb/s `--ok`, 2.5 Gb/s and up `--m-blue`.
// Must not: import Lit or the DOM, word a string (the model does), read an entity, or place a port by its position in the list (the gateway's WAN is a port like another, told by its name).
import type {UnifiPort} from '../../providers/unifi-network.ts';

/** How fast a link runs, in the four steps the panel colours: no link, below a gigabit, a gigabit, above it. */
export type PortSpeed = 'down' | 'slow' | 'full' | 'fast';

/** One port of the panel. */
export interface PortCell {
  /** The provider's key: `p3`, `sfp1`, or `n:<entity id>` for a named port. */
  key: string;
  /** The link speed sensor's entity id. */
  id: string;
  /** Its place in its group, from 1: the number of the port, or the free place a named one fills. */
  place: number;
  /** 0 for the top row, 1 for the bottom. */
  row: 0 | 1;
  /** The column from the left of its group (the SFP group counts its own). */
  col: number;
  /** An SFP port: it is in the group to the right. */
  sfp: boolean;
  /** The number for "Port 3" or "SFP 1"; null for a named port, which says its name. */
  number: number | null;
  /** The name the household gave the port; null for a numbered one. */
  name: string | null;
  /** The link speed; 0 is down, null when the sensor has no value. */
  mbps: number | null;
  speed: PortSpeed;
  /** The colour token of the speed, as a CSS value. */
  color: string;
  /** No link (or no reading): drawn as an outline, not filled. */
  down: boolean;
}

/** The front panel: the cells in the order the eye reads them (the group on the left, then the SFP group), and how many columns each group has. */
export interface PortPanelGeometry {
  cols: number;
  sfpCols: number;
  ports: PortCell[];
}

/** The colour of each step, as a CSS value. */
export const PORT_COLORS: Record<PortSpeed, string> = {
  down: 'var(--fg3)',
  slow: 'var(--warn)',
  full: 'var(--ok)',
  fast: 'var(--m-blue)',
};

/** The step a link speed is in: nothing (0, or no reading) is down, under a gigabit is slow, up to 2.5 Gb/s full, from there fast. */
export function speedOf(mbps: number | null): PortSpeed {
  if (!mbps || mbps <= 0) return 'down';
  if (mbps < 1000) return 'slow';
  return mbps < 2500 ? 'full' : 'fast';
}

const NUMBERED = /^p(\d+)$/;
const SFP = /^sfp(\d+)$/;

/** A cell at a place of its group. */
const cellOf = (
  port: UnifiPort,
  place: number,
  sfp: boolean,
  who: {number: number | null; name: string | null},
): PortCell => {
  const speed = speedOf(port.mbps);
  return {
    key: port.key,
    id: port.id,
    place,
    row: place % 2 === 1 ? 0 : 1,
    col: Math.floor((place - 1) / 2),
    sfp,
    ...who,
    mbps: port.mbps,
    speed,
    color: PORT_COLORS[speed],
    down: speed === 'down',
  };
};

/** The numbered ports of a group by the number their key carries, and the rest. */
function split(ports: readonly UnifiPort[], pattern: RegExp): {numbered: [number, UnifiPort][]; others: UnifiPort[]} {
  const numbered: [number, UnifiPort][] = [];
  const others: UnifiPort[] = [];
  for (const port of ports) {
    const found = pattern.exec(port.key);
    if (found) numbered.push([Number(found[1]), port]);
    else others.push(port);
  }
  return {numbered: numbered.sort((a, b) => a[0] - b[0]), others};
}

const columns = (cells: readonly PortCell[]): number => Math.ceil(Math.max(0, ...cells.map(cell => cell.place)) / 2);

/** The panel of a device with these ports, for any count: 24 + 2, 16 + 2, 8 + 2, 9 + 1. */
export function portLayout(device: {ports: readonly UnifiPort[]}): PortPanelGeometry {
  const sfpPorts = device.ports.filter(port => SFP.test(port.key));
  const copper = split(
    device.ports.filter(port => !SFP.test(port.key)),
    NUMBERED,
  );
  // the named ports take the free places in the order of their names; there are always enough: the panel has at least as many places as ports
  const places = Math.max(
    Math.max(0, ...copper.numbered.map(([n]) => n)),
    copper.numbered.length + copper.others.length,
  );
  const taken = new Set(copper.numbered.map(([n]) => n));
  const free = Array.from({length: places}, (_, i) => i + 1).filter(place => !taken.has(place));
  const named = [...copper.others]
    .sort((a, b) => a.label.localeCompare(b.label))
    .map((port, i) => cellOf(port, free[i], false, {number: null, name: port.label}));
  const copperCells = [
    ...copper.numbered.map(([n, port]) => cellOf(port, n, false, {number: n, name: null})),
    ...named,
  ].sort((a, b) => a.place - b.place);
  const sfpCells = split(sfpPorts, SFP).numbered.map(([n, port]) => cellOf(port, n, true, {number: n, name: null}));
  return {cols: columns(copperCells), sfpCols: columns(sfpCells), ports: [...copperCells, ...sfpCells]};
}
