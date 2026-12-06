// The switch's front panel (spec 27, "Geometry"): the ports of a switch or a gateway placed as on the device, odd on the top row, even below, the SFP ports to the right, each coloured by its link speed.
// Called with literal ports, as the UniFi provider reads them: a key (`p3`, `sfp1` or `n:<entity id>` for a port the household named), a label, the link speed and the sensor's id.
import {describe, expect, test} from 'vitest';
import {portLayout} from '../../../../src/features/network/ports.ts';
import type {UnifiPort} from '../../../../src/providers/unifi-network.ts';

const numbered = (n: number, mbps: number | null = 1000): UnifiPort => ({
  key: `p${n}`,
  label: `Port ${n}`,
  mbps,
  id: `sensor.sw_port_${n}`,
});
const sfp = (n: number, mbps: number | null = 0): UnifiPort => ({
  key: `sfp${n}`,
  label: `SFP ${n}`,
  mbps,
  id: `sensor.sw_sfp_${n}`,
});
const named = (name: string, mbps: number | null = 1000): UnifiPort => ({
  key: `n:sensor.sw_${name}`,
  label: name,
  mbps,
  id: `sensor.sw_${name}`,
});
const range = (n: number, make: (i: number) => UnifiPort) => Array.from({length: n}, (_, i) => make(i + 1));

describe('portLayout: the shapes', () => {
  test('8 + 2: odd ports on the top row, even below, in columns of two, the SFP ports in a column of their own to the right', () => {
    const panel = portLayout({ports: [...range(8, n => numbered(n)), ...range(2, n => sfp(n))]});
    expect(panel.cols).toBe(4);
    expect(panel.sfpCols).toBe(1);
    expect(panel.ports.filter(cell => !cell.sfp).map(cell => [cell.number, cell.row, cell.col])).toEqual([
      [1, 0, 0],
      [2, 1, 0],
      [3, 0, 1],
      [4, 1, 1],
      [5, 0, 2],
      [6, 1, 2],
      [7, 0, 3],
      [8, 1, 3],
    ]);
    expect(panel.ports.filter(cell => cell.sfp).map(cell => [cell.number, cell.row, cell.col])).toEqual([
      [1, 0, 0],
      [2, 1, 0],
    ]);
  });

  test('24 + 2: twelve columns, the two SFP ports one above the other', () => {
    const panel = portLayout({ports: [...range(24, n => numbered(n)), ...range(2, n => sfp(n))]});
    expect([panel.cols, panel.sfpCols]).toEqual([12, 1]);
    const last = panel.ports.find(cell => cell.number === 24 && !cell.sfp);
    expect([last?.row, last?.col]).toEqual([1, 11]);
    expect(panel.ports).toHaveLength(26);
  });

  test('16 + 2: eight columns', () => {
    const panel = portLayout({ports: [...range(16, n => numbered(n)), ...range(2, n => sfp(n))]});
    expect([panel.cols, panel.sfpCols, panel.ports.length]).toEqual([8, 1, 18]);
  });

  test('9 + 1: an odd count leaves the last column with its top port only, and one SFP port sits on the top row', () => {
    const panel = portLayout({ports: [...range(9, n => numbered(n)), sfp(1)]});
    expect([panel.cols, panel.sfpCols]).toEqual([5, 1]);
    expect(panel.ports.find(cell => cell.number === 9 && !cell.sfp)).toMatchObject({row: 0, col: 4});
    expect(panel.ports.find(cell => cell.sfp)).toMatchObject({row: 0, col: 0});
  });

  test('ports given out of order are placed by their numbers, and a device with no SFP port has no SFP group', () => {
    const panel = portLayout({ports: [numbered(4), numbered(1), numbered(3), numbered(2)]});
    expect(panel.ports.map(cell => cell.number)).toEqual([1, 2, 3, 4]);
    expect([panel.cols, panel.sfpCols]).toEqual([2, 0]);
  });

  test('a device with no port has an empty panel', () => {
    expect(portLayout({ports: []})).toEqual({cols: 0, sfpCols: 0, ports: []});
  });

  test('a port 10 is placed after port 9, not after port 1, as a number and not as text', () => {
    const panel = portLayout({ports: [numbered(10), numbered(9), numbered(2), numbered(1)]});
    expect(panel.ports.map(cell => cell.number)).toEqual([1, 2, 9, 10]);
    expect(panel.cols).toBe(5);
  });
});

describe('portLayout: the ports the household named', () => {
  test('a named port fills the free place among the numbered ones and keeps its name for its label', () => {
    const panel = portLayout({ports: [...[1, 2, 3, 5, 6, 7, 8].map(n => numbered(n)), named('Office desk')]});
    const desk = panel.ports.find(cell => cell.name === 'Office desk');
    expect(desk).toMatchObject({number: null, place: 4, row: 1, col: 1, sfp: false});
    expect(panel.ports.map(cell => cell.place)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(panel.cols).toBe(4);
  });

  test('named ports fill the free places in the order of their names, not of the list', () => {
    const panel = portLayout({ports: [...range(6, n => numbered(n)), named('Zeta'), named('alpha')]});
    expect(panel.ports.slice(6).map(cell => [cell.name, cell.place])).toEqual([
      ['alpha', 7],
      ['Zeta', 8],
    ]);
  });

  test('named ports that find no free place go after the last one, and a panel of named ports only is numbered from its first place', () => {
    const after = portLayout({ports: [...range(8, n => numbered(n)), named('Uplink')]});
    expect(after.ports.at(-1)).toMatchObject({name: 'Uplink', place: 9, row: 0, col: 4});
    expect(after.cols).toBe(5);
    const only = portLayout({ports: [named('B'), named('A'), named('C')]});
    expect(only.ports.map(cell => [cell.name, cell.place])).toEqual([
      ['A', 1],
      ['B', 2],
      ['C', 3],
    ]);
  });

  test('the gateway’s WAN is told by its name, whatever its place in the list', () => {
    const panel = portLayout({ports: [named('WAN'), ...range(4, n => numbered(n)), sfp(1, 10000)]});
    expect(panel.ports.find(cell => cell.name === 'WAN')).toMatchObject({place: 5, sfp: false});
    expect(panel.ports.find(cell => cell.number === 3)).toMatchObject({place: 3});
  });

  test('a gap among the numbered ports stays a gap when no named port fills it', () => {
    const panel = portLayout({ports: [numbered(1), numbered(2), numbered(4)]});
    expect(panel.ports.map(cell => cell.place)).toEqual([1, 2, 4]);
    expect(panel.cols).toBe(2);
  });
});

describe('portLayout: the colours', () => {
  const colorOf = (mbps: number | null) =>
    portLayout({ports: [numbered(1, mbps)]}).ports[0] as {speed: string; color: string; down: boolean};

  test('a port that is down is an outline in the quiet colour, whether the link is 0 or the sensor has no value', () => {
    expect(colorOf(0)).toMatchObject({speed: 'down', color: 'var(--fg3)', down: true});
    expect(colorOf(null)).toMatchObject({speed: 'down', color: 'var(--fg3)', down: true});
  });

  test('10 and 100 Mb/s are the warning colour, which is the cable stuck at 100 that stands out', () => {
    expect(colorOf(10)).toMatchObject({speed: 'slow', color: 'var(--warn)', down: false});
    expect(colorOf(100)).toMatchObject({speed: 'slow', color: 'var(--warn)', down: false});
  });

  test('1 Gb/s is the good colour', () => {
    expect(colorOf(1000)).toMatchObject({speed: 'full', color: 'var(--ok)', down: false});
  });

  test('2.5 Gb/s and up are the blue', () => {
    for (const mbps of [2500, 5000, 10000, 25000]) {
      expect(colorOf(mbps)).toMatchObject({speed: 'fast', color: 'var(--m-blue)'});
    }
  });

  test('a speed between two steps takes the lower one’s colour', () => {
    expect(colorOf(999)).toMatchObject({speed: 'slow'});
    expect(colorOf(2000)).toMatchObject({speed: 'full'});
  });
});
