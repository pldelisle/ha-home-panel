// The panel's version, the one place the build's `__VERSION__` constant is read in the shell: the header hands it to the settings popup's foot, and What's new compares it with the release a person last saw.
// Pattern: a named constant over a build-time define (Vite, `define`), so the built file carries the version string once (test/unit/dist.test.mjs holds it to that).
// Must not: hold anything but the version, or import anything.

/** The version in package.json, injected by the build. */
export const PANEL_VERSION: string = __VERSION__;
