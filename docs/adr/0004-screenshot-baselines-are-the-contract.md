# 0004: Screenshot baselines are the characterization tests and the contract of the rewrite

Status: accepted (2026-11-07)

## Context

The migration promises that structural changes alter no pixel, but the end-to-end tests only checked that panes appear and that calls leave, not what the panel shows. A reflowed line, a moved CSS rule or a rewritten feature could shift a tile by four pixels and nobody would know until someone looked at the tablet. The logic inside the old class had no tests either, so nothing pinned today's behaviour before it moved (Feathers's characterization tests).

## Decision

Record a reference screenshot of every tab and of the main open states, and compare against them on every pull request. The matrix is viewport (tablet, phone) by theme (light, dark) by language (English, French) by house (full, bare), plus the idle clock, the light sheet, the live-activity popup, the settings popup and Status checks: 81 images. They are recorded and compared on one platform only, Linux arm64 inside the pinned Playwright image, with a fixed clock, reduced motion and no network fonts. The comparison is exact (`threshold: 0`, `maxDiffPixels: 0`). A structural pull request must not update a baseline; a deliberate visual change updates the baseline in the same pull request and states which screens changed and why. The baselines are the contract for phases 0 to 3.

## Consequences

- Any visual drift fails the run with expected, actual and diff images attached, so a restructure is checkable by machine.
- Stability, not tolerance, is the discipline: a flake is fixed in what the panel shows between tasks, never with a wait, a retry or a looser threshold.
- Baseline PNGs are committed without LFS. A viewport image is 115 to 440 KB (about 20 MB for the tab images), so every full re-record adds that much to the history.
- Baselines depend on one platform and one Chromium build. Bumping Playwright or Chromium re-records everything, and a baseline must not be recorded on a bare host or an x86 machine.
- Anything that changes how pixels are drawn (a font, a charting library version, a stylesheet minifier) can re-record baselines; see 0006.
- The visual project launches Chromium with `--disable-partial-raster` (2026-12-02, #505). With partial raster, a tile repainted only in part kept stale pixels from an earlier frame, and a Material shot failed by one or two pixels about one run in thirty; without it, the same scenario passed forty runs in forty. The flag changes how pixels are drawn, so every baseline is re-recorded under it (with the 3.0.0 re-record), and the Material shots are back to an exact match.
- The visual project also launches Chromium with `--disable-low-end-device-mode` (2026-12-04). Chromium turns low-end device mode on by itself on a machine with 2 GB of memory or less, and its compositor then rasterizes a layer of its own (the Automations flow's `.augraph`) differently. The French Material rail baseline, recorded in a 2 GB Colima VM, differed from the 16 GB CI runner by 4155 pixels of the flow's text and outlines in every run, while each machine drew the same image every time. With the flag, the 2 GB VM and the 16 GB one draw byte-identical pixels, so a baseline no longer depends on the memory of the machine that records it. No other baseline changed.
- The visual project also launches Chromium with `--disable-threaded-animation` (2026-12-08, #1087). A Material sheet fades in (`fadein`, opacity) on the compositor's thread, and at times the fade's last tick, 98 or 99% opaque, stayed on screen after the animation had finished and the page read opacity 1: the page behind showed faintly through the sheet and the scrim was a level lighter, by 1 or 2 levels over half of the image, and Playwright's two captures agreed, so the shot failed. CI saw it once, on `material-sheet-tablet-light-en`; locally it came in about one run in six of each sheet shot and of the phone's button-group overflow shot, on `main` as on the branch, and neither waiting longer nor finishing the animations early stopped it. With the flag, animations run on the main thread and their end is what is painted: forty runs in forty drew the good image, and the 494 shots of the visual project were byte-identical with and without it except the one that had caught a stale fade. No baseline changed.
- The tabs matrix is also recorded in WebKit, in a second folder (`test/e2e/__screenshots__/webkit/`), by the same image and the same exact match: see 0066.
- Baselines pin the look, not the behaviour; behaviour is tested through the seams of 0005.

## Read

`docs/specs/02-screenshot-baselines.md`.
