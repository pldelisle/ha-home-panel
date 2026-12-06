# 0066: CI runs WebKit beside Chromium, with a small screenshot set of its own

Status: accepted (2026-12-06)

## Context

The panel lives on an iPad on the wall and on two iPhones, and all three draw it with WebKit. Every test the panel has runs in Chromium. ADR 0008 says it plainly: the browser floor is wider than what CI checks, and WebKit was run by hand once. A fault that only WebKit shows (a filter it drops, a flex item it sizes differently, an overlay that swallows every tap) reaches the wall first and the maintainer second.

The screenshots are the other half of the question. There are 459 Chromium baselines today (ADR 0004), recorded only in the pinned arm64 Playwright image, and the visual job already flakes by a few pixels in Chromium. A second engine must not double that trouble, and must not double the number of baselines somebody re-records after every visual change.

Two other ways were weighed: no WebKit screenshots at all, and the whole matrix recorded twice.

## Decision

The behaviour suites run in both engines. Two WebKit projects mirror the tablet and phone projects (the same viewport, locale, time zone and reduced motion, with WebKit as the browser), and a third mirrors the visual project for the tabs matrix only, with a snapshot path of its own. No spec file is copied: the same test classes run against two configurations. A test that cannot run outside Chromium calls one helper that skips it with a reason; an inline engine check is a review finding.

The tabs matrix (every tab, tablet and phone, light and dark, English and French, plus the bare house) is recorded a second time in WebKit, in its own folder, by the same container and the same exact-match rule as the Chromium baselines. The states, the sheets, Material and the room views keep one engine. The Chromium projects keep their names, their baselines and their folder.

A test that fails in WebKit on the day the job is switched on is not fixed in passing. It becomes a bug issue and an entry in the quarantine, one module in which every entry is the engine, the spec file, the test's full title, a kind and an issue number. There are two kinds, because they need opposite handling: `fails` (the test is run and expected to fail, so a pass fails the build until the entry is deleted) and `flaky` (the test is not run, and the issue names the suspected cause). The fixture applies the list from the test's project and title; a unit test checks the list's shape and its references. The Chromium suites cannot be quarantined by it. The same registry holds the tabs whose WebKit screenshot is left out for instability, and no tolerance is ever added.

Pattern: a test matrix by configuration (Meszaros, _xUnit Test Patterns_: the same Testcase Class against two Fixtures) and the quarantine of non-deterministic tests (Fowler, _Eradicating Non-Determinism in Tests_), kept in one registry so it is countable.

## Consequences

- Playwright's Linux WebKit is not Safari on an iPad. It shares WebKit's layout, style and script engines with Safari; it does not share Apple's compositor, its fonts stack or the iPad's GPU. It catches what WebKit computes differently and does not certify Liquid Glass. A device check before a release that changes glass stays the owner's.
- Two engines' baselines would double what is re-recorded after every visual change (459 files today). The tabs matrix is the row with the widest reach per file, so it is the one recorded twice, and the Chromium baselines do not move.
- The quarantine shrinks by itself: a fixed test fails the build until its entry is deleted. The work is done when the list is empty, and its length is the one number that says how far the panel is from "WebKit is checked".
- The price: about the Chromium test job's duration again on every pull request, in parallel, on the same free runners (ADR 0009), and a second set of screenshots to keep stable.
- The price: enabling the job and fixing what it finds are separate pull requests, so a known WebKit fault stays in the quarantine for a while.

Rejected:

- **No WebKit screenshots at all**: a pane that overflows only in WebKit passes every behaviour test.
- **The whole matrix recorded twice**: the cost above, and the sheets and the glass states are where Chromium already flakes.

## Read

[Spec 39](../specs/39-webkit-and-outages.md), "The decisions this spec records"; ADR 0004 (baselines are the contract); ADR 0008 (the browser floor, whose consequence is amended when the job is on); ADR 0009 (GitHub-hosted runners).
