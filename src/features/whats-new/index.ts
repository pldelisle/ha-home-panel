// What's new's chunk: importing this module defines <hp-whats-new> and hands over the releases the build wrote; `WHATS_NEW_SHEET` names the sheet.
// Pattern: plug-in (Fowler, PoEAA, Plugin) without a descriptor, loaded lazily as the Morning brief's index is: the shell imports this module dynamically the first time the sheet is about to show (after an update, or from
// Settings), which makes the folder, with the changelog's data, a chunk of its own that a house between two updates never fetches (spec 42, Install 16; ADR 0041).
// Must not: draw or hold state, import another feature or the shell, or be imported statically by anything: a static import would put the feature and the changelog in the entry.
import './whats-new-sheet.ts'; // defines <hp-whats-new>

export {WHATS_NEW_SHEET} from './sheets.ts';
export {RELEASES} from './releases.ts';
