// SelectDetail: what the Climate detail says upward when one of its tiles leads to a room (`select`): the room's key, `hp` or `house`.
// Pattern: a typed event detail (Lit docs, Events), kept apart from the elements that send and hear it so neither imports the other.
// Must not: hold anything but the type, or be imported by the shell.
import type {ClimateSelection} from './model.ts';

/** What a tile of the detail says when a tap chooses a room: its id, `house`, `hp` or a room's key. */
export interface SelectDetail {
  sel: ClimateSelection;
}
