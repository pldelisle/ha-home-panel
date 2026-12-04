// The door view's rule (spec 32, ADR 0065): nextDoorView, every row of its table, and doorOpenings, which paired doors opened between two readings.
import {describe, expect, test} from 'vitest';
import {
  doorOpenings,
  nextDoorView,
  type DoorPairing,
  type DoorView,
} from '../../../../src/features/security/door-view.ts';

const FRONT: DoorPairing = {door: 'binary_sensor.front_door', camera: 'camera.porch', ms: 60_000};
const GARAGE: DoorPairing = {door: 'binary_sensor.garage_door', camera: 'camera.driveway', ms: 90_000};
const opened = (pairing: DoorPairing, at: number, since = at) => ({type: 'opened' as const, ...pairing, since, at});
const SHOWN: DoorView = {door: FRONT.door, camera: FRONT.camera, until: 61_000};

describe('nextDoorView', () => {
  test('an opening at rest shows the pairing until its duration has passed', () => {
    expect(nextDoorView(null, opened(FRONT, 1_000))).toEqual({door: FRONT.door, camera: FRONT.camera, until: 61_000});
  });

  test('the newest opening wins: another door, or the same one again, starts its own time', () => {
    expect(nextDoorView(SHOWN, opened(GARAGE, 5_000))).toEqual({
      door: GARAGE.door,
      camera: GARAGE.camera,
      until: 95_000,
    });
    expect(nextDoorView(SHOWN, opened(FRONT, 30_000))).toEqual({...SHOWN, until: 90_000});
  });

  test('an opening older than its own duration (a reconnection delivering an old change) starts nothing', () => {
    expect(nextDoorView(null, opened(FRONT, 100_000, 40_000))).toBeNull();
    expect(nextDoorView(SHOWN, opened(GARAGE, 100_000, 10_000))).toBe(SHOWN);
    // younger than its duration: it is shown for the whole duration from when it was seen
    expect(nextDoorView(null, opened(FRONT, 100_000, 50_000))).toEqual({...SHOWN, until: 160_000});
  });

  test('elapsed ends the view at its end, and before it keeps the same state', () => {
    expect(nextDoorView(SHOWN, {type: 'elapsed', at: 60_999})).toBe(SHOWN);
    expect(nextDoorView(SHOWN, {type: 'elapsed', at: 61_000})).toBeNull();
    expect(nextDoorView(null, {type: 'elapsed', at: 61_000})).toBeNull();
  });

  test('dismissed and gone end the view, from any state', () => {
    expect(nextDoorView(SHOWN, {type: 'dismissed'})).toBeNull();
    expect(nextDoorView(SHOWN, {type: 'gone'})).toBeNull();
    expect(nextDoorView(null, {type: 'dismissed'})).toBeNull();
  });
});

describe('doorOpenings', () => {
  const PAIRS = [FRONT, GARAGE];

  test('a paired door off before and on now opened', () => {
    expect(doorOpenings({[FRONT.door]: false}, {[FRONT.door]: true}, PAIRS)).toEqual([FRONT]);
  });

  test('the first reading, and a door the previous reading did not know, never count', () => {
    expect(doorOpenings({}, {[FRONT.door]: true, [GARAGE.door]: true}, PAIRS)).toEqual([]);
    expect(doorOpenings({[GARAGE.door]: false}, {[FRONT.door]: true, [GARAGE.door]: false}, PAIRS)).toEqual([]);
  });

  test('a door already open, or closing, did not open', () => {
    expect(
      doorOpenings({[FRONT.door]: true, [GARAGE.door]: true}, {[FRONT.door]: true, [GARAGE.door]: false}, PAIRS),
    ).toEqual([]);
  });

  test('two doors at once come in the config order', () => {
    const prev = {[GARAGE.door]: false, [FRONT.door]: false};
    const next = {[GARAGE.door]: true, [FRONT.door]: true};
    expect(doorOpenings(prev, next, PAIRS)).toEqual([FRONT, GARAGE]);
    expect(doorOpenings(prev, next, [GARAGE, FRONT])).toEqual([GARAGE, FRONT]);
  });

  test('a door that is not paired opens nothing', () => {
    expect(doorOpenings({'binary_sensor.patio': false}, {'binary_sensor.patio': true}, PAIRS)).toEqual([]);
  });
});
