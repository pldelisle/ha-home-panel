// The door view's rule (spec 32, ADR 0065): which paired doors opened between two readings, and what the view is after each event.
// Pattern: State in its table form (Gamma et al., Design Patterns), as the idle timer's `nextIdle` is, in a functional core (Bernhardt): every time is an
// argument, so each case is a unit test with no timer; `doorOpenings` is the Home card's `newlyActive` narrowed to the paired doors.
// Must not: read the clock, the DOM or the store, read a camera's motion (only a paired door starts a view), or return a new object when nothing changed.

import type {DoorViewValue} from '../../ui/contexts.ts';

/** The view shown: the door that opened, its camera and the instant it ends; null is rest. The kit's context carries it, so the type is the kit's. */
export type DoorView = DoorViewValue;

export type DoorViewEvent =
  /** A paired door turned on at `since` (its `last_changed`), seen at `at`; `ms` is its pairing's duration. */
  | {type: 'opened'; door: string; camera: string; ms: number; since: number; at: number}
  /** The view's timer ran out. */
  | {type: 'elapsed'; at: number}
  /** Hide, or the camera's sheet opened. */
  | {type: 'dismissed'}
  /** The pairing left the config, or the camera went off the air. */
  | {type: 'gone'};

/**
 * The transition table.
 *
 * | Event       | Any state                                                                                   |
 * | ----------- | ------------------------------------------------------------------------------------------- |
 * | `opened`    | `{door, camera, until: at + ms}` (the newest opening wins); the same state when `at - since >= ms` |
 * | `elapsed`   | rest when a view is shown and `at >= until`; else the same state                            |
 * | `dismissed` | rest                                                                                        |
 * | `gone`      | rest                                                                                        |
 *
 * "The same state" is the same object, so a caller compares with `===`. An opening older than its own duration is a change a
 * reconnection delivered late: it starts nothing.
 */
export function nextDoorView(state: DoorView, event: DoorViewEvent): DoorView {
  switch (event.type) {
    case 'opened':
      return event.at - event.since >= event.ms
        ? state
        : {door: event.door, camera: event.camera, until: event.at + event.ms};
    case 'elapsed':
      return state && event.at >= state.until ? null : state;
    case 'dismissed':
    case 'gone':
      return null;
  }
}

/** One door pairing of the config (`doorCameras`): the door sensor, its camera and how long the view lasts. */
export interface DoorPairing {
  door: string;
  camera: string;
  ms: number;
}

/** One reading of the paired doors: each door's id, on or not. */
export type DoorReading = Readonly<Record<string, boolean>>;

/** The pairings whose door is on in `next` and was off (not absent) in `prev`, in the config's order. */
export function doorOpenings(prev: DoorReading, next: DoorReading, pairings: readonly DoorPairing[]): DoorPairing[] {
  return pairings.filter(pairing => next[pairing.door] === true && prev[pairing.door] === false);
}
