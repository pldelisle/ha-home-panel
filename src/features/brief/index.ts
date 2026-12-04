// The Morning brief's element: importing this module defines <hp-brief-sheet>; `BRIEF_SHEET` names the sheet.
// Pattern: plug-in (Fowler, PoEAA, Plugin) without a descriptor, loaded lazily, as the Ask feature's index is: the shell places the sheet itself and imports this module dynamically the first
// time the brief opens (a touch wake that is due, or the smart stack's card), which makes the folder a chunk of its own (spec 34; ADR 0041).
// Must not: draw or hold state, import another feature or the shell, or be imported statically by anything: a static import would put the feature in the entry.
import './brief-sheet.ts'; // defines <hp-brief-sheet>

export {BRIEF_SHEET} from './sheets.ts';
