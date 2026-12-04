// The Now Playing scene's public face: `<hp-now-playing>` (the cover and the words) and `<hp-now-playing-backdrop>` (the cover blurred behind
// them), which the shell's idle screen places while a speaker plays (spec 47).
// Pattern: a feature's barrel (ADR 0011): the scene is no tab, so it exports no descriptor; the shell composes it beside the clock
// and the smart stack in `<hp-idle-screen>` and picks the scene (ADR 0064).
// Must not: draw, hold state, import another feature or the shell, or read an entity.
export {HpNowPlayingBackdrop} from './backdrop.ts';
export {HpNowPlaying} from './now-playing.ts';
