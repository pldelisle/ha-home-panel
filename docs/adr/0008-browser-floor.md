# 0008: Browser floor: Safari and iOS 26 and current Chrome, Edge, Firefox (the es2025 target)

Status: accepted (2026-11-08); the consequence about what CI checks amended (2026-12-07) by [0066](0066-ci-runs-webkit-beside-chromium.md): CI also runs WebKit

## Context

The first build target was `es2020`, chosen to match the iPad Safari versions a wall tablet is likely to run, and the stylesheet was to be minified for Safari 15, which needs an inventory of vendor prefixes. The programme spec's browser decision was Chromium-class browsers and Safari on iOS and iPadOS. While minifying the stylesheet (#69) the owner decided that older Safari versions do not matter. The same floor was then applied to the JavaScript target (#103).

## Decision

The browser floor is Safari 26 and iOS 26, and current Chrome, Edge and Firefox. `build.target` is `es2025`, which Vite 8.3.6 maps to Chrome 136, Edge 136, Safari 26.0, iOS 26.0 and Firefox 138. It states the floor once, as a language level, instead of a browser list to keep in step; `esnext` is not used because a later Vite could emit syntax Safari 26 lacks. `build.cssTarget` names Safari 26, iOS 26 and Chrome, Edge and Firefox 140, so Lightning CSS drops the vendor prefixes those browsers do not need. The README's "Browser support" paragraph states the floor, and the release note says that this is a minor release for modern browsers only.

## Consequences

- The stylesheet is minified without a prefix inventory, and the class-field helper chunk is gone from the output.
- Browsers older than the floor are not supported, including an older iPad Safari that an unattended wall tablet may still run. Nothing in the build tries to run there.
- The floor is wider than what CI checks: Playwright runs Chromium. WebKit was run against the behaviour suites by hand for #69, and no Firefox run is recorded. The Liquid Glass lens stays Chromium-only as before.
  **Amended (2026-12-07, spec 39, [0066](0066-ci-runs-webkit-beside-chromium.md)):** since spec 39, CI also runs the behaviour suites and the tabs' screenshots in Playwright's WebKit, in the `webkit` job beside `test` and `visual`. That build shares WebKit's layout, style and script engines with Safari, not Apple's compositor, so it does not draw `backdrop-filter` (#1006). No Firefox run is recorded. The Liquid Glass lens stays Chromium-only, and a real iPad is still checked by hand before a release that changes glass. Since 2026-12-08 (#585) the `test` check waits for the `webkit` job's behaviour suites; its screenshots stay a warning, as the Chromium ones do.
- "Current" Chrome, Edge and Firefox is a moving target, and raising the `es2025` target again needs a reason.
- Source CSS and JavaScript may use ES2025 features and modern CSS without keeping fallbacks or a prefix inventory for older browsers.

## Read

`docs/specs/06-vite-build.md`, "As built (#69)" and "As built (#103)".
