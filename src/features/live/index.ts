// The live feature's elements for the shell's header: importing this module defines <hp-peak-chip>, <hp-live-pill>, <hp-status-popup> and <hp-home-sentence>; `STATUS_SHEET` names the popup.
// Pattern: plug-in (Fowler, PoEAA, Plugin) without a descriptor: the header is the shell's frame, not a pane, so the shell places the elements itself.
// Must not: draw or hold state, or import another feature.
import './peak-chip.ts'; // defines <hp-peak-chip>
import './live-pill.ts'; // defines <hp-live-pill>
import './status-popup.ts'; // defines <hp-status-popup>
import './home-sentence.ts'; // defines <hp-home-sentence>, which the greeting places (spec 33)

export {LiveActivitiesEvent} from './live-pill.ts';
export {STATUS_SHEET} from './sheets.ts';
// the Home sentence's parts as tiles: the shell reads them and hands them to the smart stack on a tablet under glass (ADR 0076)
export {LiveReading} from './reading.ts';
export {INITIAL_LIVE_STATE} from './done.ts';
export type {HomeTile} from './tiles.ts';
