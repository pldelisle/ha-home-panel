// The panel's own version, read once from the build's constant, for the shell's two uses of it: the settings popup's version line and the version the welcome sheet is closed at.
// Pattern: a named constant over the build-time define (Vite's `define`), so the bundle carries the version once whoever asks for it.
// Must not: hold anything but the version, or be read from anywhere but the shell.
export const PANEL_VERSION: string = __VERSION__;
