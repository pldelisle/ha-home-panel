// The idle screen's scene (src/shell/idle-scene.ts, ADR 0064): every row of the truth table. StandBy first, then Now Playing, then the clock.
import {expect, test} from 'vitest';
import {idleScene} from '../../../src/shell/idle-scene.ts';

test.each([
  {standby: false, playing: false, scene: 'clock'},
  {standby: false, playing: true, scene: 'now-playing'},
  {standby: true, playing: false, scene: 'clock'},
  {standby: true, playing: true, scene: 'clock'},
] as const)('standby $standby, a speaker playing $playing: the $scene scene', ({standby, playing, scene}) => {
  expect(idleScene({standby, playing})).toBe(scene);
});
