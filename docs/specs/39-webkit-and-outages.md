# Spec 39: WebKit and outages. The behaviour suites run in WebKit beside Chromium with a small screenshot set of its own, and one sweep reads every tab of the healthy house and of five outage houses for garbage

Parent: idea 84 of [ideas-what-apple-would-do.md](../ideas-what-apple-would-do.md), without its pull-request comments.
Issue: #557. Recipe: the harness, the two test houses and the fake `hass` (specs 01 and 02, ADR 0004, ADR 0005).
Depends on: nothing open.
Blocks: nothing; specs 30 to 38 gain from it as they land.
Ships as: seven pull requests, the tickets #579 to #585, in that order.

## v3 amendments (2026-12-06): read these before any WebKit ticket

The spec below was written on 2026-11-21, before the v3 redesign and before CI moved to shards and the Mac runners. Its decisions stand: the behaviour suites in both engines, a small WebKit screenshot set, a quarantine that cannot rot, outages as transforms of the full test house and one sweep. This is the one idea of the ten picked on 2026-11-20 that is not built; the other nine shipped in 3.3.0. Where the text below disagrees with this section, this section wins. Ticket #579 copies this section into the spec file with the rest.

1. **Twelve subjects, a dock, dashboards.** The panel has twelve subjects (Review and Devices joined) in an icon-only dock. Every pane but Home is a dashboard: a header bar (`<hp-header-bar>`) over a page grid (`<hp-page-grid>`, items with `role="listitem"`) inside `#pane-<key> > hp-dashboard-pane`. The selectors `#chips` and "the pane header" below are gone. `eachShownTab` in `test/e2e/fixtures.ts` still walks the tabs a house shows.
2. **CI's jobs today:** `lint`, `unit`, `e2e` (sharded on GitHub's runners), `route`, `e2e (mac)`, `test` (the one check a merge waits on), `integration`, `hacs`, `visual` and `visual (mac)`. The `webkit` job is one more, on GitHub's arm64 runner in the Playwright container; it is not routed to the Macs and is not required until the gate (#585).
3. **Numbers.** 459 Chromium baselines (not 245), 70 shots in the tabs matrix (not about 62), about 130 behaviour spec files. Tickets must count, not copy these.
4. **Screenshots are exact and at rest.** The `visual` project launches Chromium with `--disable-partial-raster`, no shot has a tolerance, and each shot waits on `settled(house)` (`test/e2e/visual/settle.ts`). The WebKit set follows the same rule: a shot that does not hold an exact match is left out with an issue, never given a tolerance.
5. **Issues cited below that are now closed:** #520 (sheet entrance), #333 and #325 (chart `NaN`), #119 and #201 (French gaps). A finding there gets a new issue. #439 is still open.
6. **A third seam exists** since ADR 0056 (a real Home Assistant, nightly). It does not replace the outages, which stay transforms of the test house in the harness.
7. **Screens added since** (the welcome sheet, What's new, the Morning brief, the tour, House settings) are outside the sweep, which reads the tabs only. A later ticket may widen it.
8. **Order is unchanged:** #579, #580, #581, #582, #583, #584, #585.

---

## Parent

Idea 84 of `docs/ideas-what-apple-would-do.md` ("Screenshot review in WebKit and real outages"), without its last part: nobody comments on a pull request here, the checks are CI jobs. It depends on nothing open: the harness, the two test houses, the fake `hass` and the baselines exist (specs 01 and 02, ADR 0004, ADR 0005). It blocks nothing, and specs 30 to 38 gain from it as they land: each new pane is swept and run in WebKit with no work of its own. Two new ADRs: "CI runs WebKit beside Chromium, with a small screenshot set of its own" and "An outage is a transform of a test house, and one sweep reads every tab". It amends one consequence of ADR 0008 ("the floor is wider than what CI checks"). To be committed as `docs/specs/39-webkit-and-outages.md` by a docs-only PR and sliced with `/mattpocock-skills:to-tickets`.

The key words MUST, MUST NOT, SHOULD, SHOULD NOT and MAY are to be read as in RFC 2119.

## Problem Statement

**The household.** The panel lives on an iPad on the wall and on two iPhones. All three draw it with WebKit. Every test the panel has runs in Chromium. A fault that only WebKit shows (a filter it drops, a flex item it sizes differently, an overlay that swallows every tap) reaches the wall first and the maintainer second. The other evenings that go wrong are the ones where something is down: a group of bulbs unreachable, the energy provider's cloud offline, the heat pump's cloud not answering, Home Assistant still starting. On those evenings a tile has shown "NaN°", a card has drawn as an empty box, and a French screen has shown an English word.

**The maintainer.** ADR 0008 says it plainly: the browser floor is wider than what CI checks, and WebKit was run by hand once. The behaviour suites know one healthy house and one nearly empty one; "unavailable" is tested where somebody thought of it, tile by tile. There is no test that says "whatever is down, no pane shows garbage", so each new feature has to remember to write its own.

**The owner.** The visual job already flakes by a few pixels in Chromium (#485, #521, #553, with #505 as the planned cure). A second engine must not double that trouble, and must not double the number of baselines somebody re-records after every visual change.

## Solution

Two additions to CI, and no change to what ships.

1. **The behaviour suites run in WebKit.** The same tests, on the same tablet and phone screens, run a second time in the WebKit build that ships in the pinned Playwright image, in a CI job beside the Chromium one. A test that needs a Chromium-only protocol says so where it is written. A test that fails in WebKit on the day the job is switched on is not fixed in passing: it becomes a bug issue and an entry in the **quarantine**, a short list in which every line names its issue. The list is built so it cannot rot: an entry whose test passes again fails the build until the entry is deleted. The work is done when the list is empty.
2. **A small screenshot set in WebKit.** The one-screenshot-per-tab matrix (every tab, tablet and phone, light and dark, English and French, plus the bare house) is recorded a second time in WebKit, in its own folder, by the same container and the same rule as the Chromium baselines. The states, the sheets, Material and the room views keep one engine. The Chromium baselines do not move.
3. **Outage houses.** An **outage** is a named transform of the full test house: "the kitchen's lights are unavailable", "the energy challenge provider is offline", "the heat pump's cloud is down", "the recorder is down", "Home Assistant is starting". The harness applies one from the URL and the fake `hass` applies the same one in a unit test, so a model test and a browser test see the same broken house.
4. **The sweep.** One generic test opens every tab of the healthy house and of each outage house, in English and in French, on both screens and in both engines, reads every visible text, and fails on **garbage**: `NaN`, `undefined`, `null`, `[object Object]`, `Infinity`, a message key shown raw, a card that is a visible box with nothing in it and, in French, a text that is exactly an English catalog entry whose French differs. What it finds on its first run becomes bug issues and entries in the sweep's own known-findings list, with the same cannot-rot rule.

The sweep asserts what must never be on screen. What a pane should say during an outage ("Unavailable", a hidden card) stays the business of that feature's own tests.

## User Stories

1. As a household member, I want a tap that works in Chrome to work on the wall iPad, so that a release never blocks the tablet.
2. As a household member, I want no tile to read "NaN" or "undefined" on an evening when a device is unreachable, so that the panel stays believable when the house is not.
3. As a household member, I want no empty box where a card should be when an integration is offline, so that I can tell "nothing to show" from "broken".
4. As a household member, I want the panel to stay usable while Home Assistant restarts, so that every tab opens and none is a wall of dashes with stray words.
5. As a French-speaking user, I want no English word on a French screen, on any tab, so that the panel reads as one language.
6. As a French-speaking user, I want that to hold during an outage too, so that the rarely seen states are as French as the common ones.
7. As a French-speaking user, I want the names I gave my rooms left alone by that check, so that a room called by an English word is not reported as a fault.
8. As a phone user, I want the same checks on the phone's screen, so that the bottom bar and the sheets are held to the same standard as the tablet.
9. As the owner, I want every pull request run in the iPad's engine before I merge it, so that I learn about a WebKit fault from CI and not from the wall.
10. As the owner, I want the WebKit run to be a separate job beside the Chromium one, so that it adds no minutes to the wait and its failure is named for what it is.
11. As the owner, I want a small, fixed set of WebKit screenshots, so that a layout that breaks only in WebKit is seen without doubling the baselines.
12. As the owner, I want the Chromium baselines untouched by this work, so that the contract of ADR 0004 is the same before and after.
13. As the owner, I want every quarantined test to carry an issue number, so that "skipped in WebKit" is never an anonymous state.
14. As the owner, I want the build to fail when a quarantined test passes again, so that the quarantine shrinks by itself and never hides a fixed test.
15. As the owner, I want a single place to read how many tests are quarantined, so that I know how far the panel is from "WebKit is checked".
16. As the owner, I want a WebKit screenshot that cannot hold an exact match left out with an issue, and no tolerance added, so that the second engine imports no flake.
17. As the owner, I want the outage houses to be made-up data like the test houses, so that nothing of my house is in the repository.
18. As the owner, I want the outages I have lived through (bulbs down, the challenge provider offline, the heat pump's cloud down) to be the first ones written, so that the next such evening has been rehearsed.
19. As a maintainer, I want an outage written once and used by the browser tests and the unit tests alike, so that the two seams of ADR 0005 see the same house.
20. As a maintainer, I want an outage to be a pure function from a house to a house, so that I can compose two and test one without a browser.
21. As a maintainer, I want to add an outage by adding one entry to a registry, so that the sweep covers it with no new test.
22. As a maintainer, I want a new tab or a new feature swept without editing the sweep, so that specs 30 to 38 get the check for free.
23. As a maintainer, I want the sweep's rules as pure functions over the texts it read, so that each rule has its own unit test and a new rule is one function.
24. As a maintainer, I want the French rule to take its English words from the catalogs, so that there is no word list to keep.
25. As a maintainer, I want a finding reported with its outage, tab, language, rule, text and the element it sits in, so that I can file it without rerunning.
26. As a maintainer, I want the sweep to list every finding of a run before failing, so that one run shows the whole picture.
27. As a maintainer, I want known findings listed with their issue and the build to fail when a listed finding is gone, so that the list cannot rot.
28. As a maintainer, I want a Chromium-only test marked by one helper with its reason, so that a search finds every such test.
29. As a maintainer, I want the WebKit projects named after the Chromium ones, so that a command line reads the same in both engines.
30. As a maintainer, I want the WebKit baselines in their own folder and never recorded outside the container, so that the rule of ADR 0004 covers both engines.
31. As a maintainer, I want the WebKit screenshot set proven stable by repeated runs before its job step exists, so that it starts green and stays so.
32. As a maintainer, I want CI's WebKit job to upload its report and traces on failure, so that I debug from the artifact.
33. As a maintainer, I want ADR 0008's consequence corrected when the job is on, so that the record says what CI checks today.
34. As a contributor, I want one command for the WebKit behaviour run and one for the WebKit screenshots, so that I do not read the Playwright config to run them.
35. As a contributor on a Mac, I want to run the WebKit behaviour suites locally after one install command, so that I can reproduce a CI failure.
36. As a contributor, I want the contributing guide to say that a WebKit failure found while enabling the job is filed and quarantined, not fixed in the same pull request, so that the enabling change stays reviewable.
37. As a contributor, I want the image-tag test to know the new job, so that a Playwright bump still moves every copy of the tag.
38. As an adopter, I want the panel tested in the engine of the iPad I will hang on my wall, so that the README's browser floor is something CI stands behind.
39. As an adopter, I want my house's bad evenings covered by default (an integration I have, offline), so that the panel degrades the way the README says: a missing thing hides or says so.
40. As an agent working a later ticket, I want a failing sweep to tell me which rule and which text, so that I fix the feature and do not weaken the sweep.

## Implementation Decisions

### The decisions this spec records (two new ADRs)

**CI runs WebKit beside Chromium, with a small screenshot set of its own.** The behaviour suites run in both engines; the screenshots run in WebKit for the tabs matrix only. The consequences the ADR states:

- The engine is Playwright's WebKit build for Linux, in the pinned image. It shares WebKit's layout, style and script engines with Safari; it does not share Apple's compositor, fonts stack or the iPad's GPU. It catches what WebKit computes differently, and it does not certify Liquid Glass on a real iPad. A device check before a release that changes glass stays the owner's.
- Two engines' baselines would double what is re-recorded after every visual change (245 files today). The tabs matrix is the row with the widest reach per file, so it is the one recorded twice. The rejected alternatives: no WebKit screenshots at all (a pane that overflows only in WebKit passes every behaviour test), and the whole matrix twice (the cost above, and the sheets and glass states are where Chromium already flakes).
- The Chromium projects keep their names, their baselines and their folder. WebKit's are additions.
- The price: about the Chromium test job's duration again on every pull request, in parallel, on the same free runners (ADR 0009).

**An outage is a transform of a test house, and one sweep reads every tab.** The consequences:

- An outage is data plus a pure function, so both seams of ADR 0005 use it. The harness gains no behaviour beyond applying it.
- One generic test replaces a per-feature duty to remember the bad evening. Its rules are negative (what must never show), so a new feature needs no entry anywhere.
- The price: a negative rule cannot say what should show. A feature that draws a wrong but well-formed value passes the sweep; its own tests are still owed.
- Rejected: one screenshot per outage per tab (ten tabs, five outages, two themes, two screens: 200 more baselines for states whose fault is a word, not a pixel), and a crawler that also clicks everything (unbounded, and the sheets' states belong to their features' tests).

### The WebKit projects

- Two projects mirror the behaviour projects, one per screen, with the same viewport, locale, time zone and reduced motion, and WebKit as the browser. A third mirrors the visual project for the tabs matrix only, with a snapshot path of its own. Pattern: a test matrix by configuration, not by code (Meszaros, _xUnit Test Patterns_: the same Testcase Class run against two Fixtures); no spec file is copied.
- A test that cannot run outside Chromium calls one helper that skips it with a reason (the glass lens's test and the two that reach Chromium's DevTools protocol for `prefers-reduced-transparency`). The helper is the only way to say "Chromium only"; an inline engine check is a review finding.
- The fixture's page-error rule applies unchanged: an error WebKit logs fails the test.

### The quarantine

- One module holds the list. An entry is the engine, the spec file, the test's full title, a kind and an issue number. Pattern: quarantine of non-deterministic and known-failing tests (Fowler, _Eradicating Non-Determinism in Tests_), kept in one registry so it is countable.
- Two kinds, because they need opposite handling. `fails`: the test is run and expected to fail, so a pass is a build failure that tells the maintainer to delete the entry. `flaky`: the test is not run. A `flaky` entry is allowed only with an issue that names the suspected cause.
- The fixture applies the list automatically from the test's project and title; a spec file contains no engine conditional for quarantine.
- A unit test reads the list: every entry has an issue number, no entry names a spec file or a title that no longer exists, and no entry is for Chromium. The Chromium suites are not quarantinable by this mechanism.
- The same registry holds the tabs whose WebKit screenshot is left out for instability.
- Enabling is separate from fixing: the pull request that switches the job on changes no file under the source folder. Each failure it finds is filed with the `bug` and `needs-triage` labels and the engine in its title.

### CI

- One new job, beside the existing test and visual jobs and after lint, in the same pinned image: it builds, runs the two WebKit behaviour projects, then runs the WebKit screenshot project whether or not the first step failed, and uploads the report and traces on failure.
- It runs on pull requests and on pushes to the main branch, as the others do. Whether it is a required check is the owner's branch-protection setting, taken once the quarantine holds no `flaky` entry.
- The unit test that pins the Playwright image tag across the workflow and the scripts counts the new job's reference.

### The WebKit screenshot set

- Same exact-match rule as ADR 0004 (no threshold, no stray pixels), same recording rule: only inside the pinned image, by a dedicated script, never on a developer's machine.
- Before the CI step exists, the set is run repeatedly with no retries and CI's worker count. A tab whose shot does not hold is left out through the registry with an issue; no tolerance is introduced.
- The known Chromium flakes are not this spec's to cure and do not block it. #505 (partial raster) is a Chromium launch flag and re-records Chromium's baselines only; the two can land in either order. #485 and #521 are pixels of Chromium's raster in CI; the WebKit set holds neither Material nor the room views. #553 and #520 are settling waits in a visual and a behaviour test: if WebKit shows the same symptom on the same test, the quarantine entry cites that issue instead of opening a new one.

### The outages

- An outage is `{name, house, config, recorder}`: a pure function from a test house to a test house, a patch of the panel's config (an outage of a thing the full house does not configure by default, such as the heat pump, turns it on), and whether the recorder answers. Pattern: Test Data Builder with a named variation (Freeman and Pryce, _Growing Object-Oriented Software_; Fowler, ObjectMother), in a registry (Fowler, _Registry_) that the sweep iterates.
- The first five: the kitchen's light groups and their members unavailable; the energy challenge provider's entities present and unavailable; the heat pump configured and unavailable; the recorder answering every statistics request with an error; every entity unavailable but the sun, as while Home Assistant starts.
- "Unavailable" is Home Assistant's own state word with the attributes an unavailable entity keeps (its friendly name, no measurement). An outage never deletes an entity: a missing entity is the bare test house's subject.
- The harness applies an outage named in the URL before it hands over the first `hass`; the fake `hass` takes the same name when it reads a house. The house fixture's options gain the name. Neither grows other behaviour.

### The sweep

- A collector, run in the page, walks the open pane and the header through every shadow root and returns the visible texts, each with the tag of its nearest custom element, and the visible card boxes with what they contain. Pattern: Humble Object (Meszaros): the collector does no judging.
- The rules are pure functions from the collected data to findings, in a list the sweep runs in order. Pattern: Specification (Evans and Fowler), one rule per kind of garbage, each named in its finding:
  - `not-a-value`: a text containing `NaN`, `undefined`, `null`, `Infinity` or `[object Object]` as a word.
  - `raw-key`: a text that is a message key of the catalog.
  - `empty-card`: a visible card at least 40 px in both directions with no visible text and no drawing (svg, canvas, image or video).
  - `english-in-french`, in French only: a text that equals, whole and trimmed, an English catalog entry without parameters whose French entry differs. Display names are values, not catalog entries, so the French run gives the areas French names.
- A finding is `{scenario, tab, language, rule, text, element}`. The sweep collects every finding of a run, subtracts the known findings and fails with the remainder as a table. A known finding that did not occur also fails the run.
- The sweep runs for the healthy full house and each outage, in English and French, in the four behaviour projects. It opens tabs through the shared helper that every-tab tests already use, so a tab the screen does not offer is skipped the same way.
- An allow-list exists for a text that a rule reports wrongly, with a reason per entry; it starts empty.

## Testing Decisions

- A good test here asserts what a person would see or what CI would report, never how the config or the collector is built.
- **The outages**, at the pure-function seam: each outage applied to the full test house leaves the entity count unchanged, marks exactly its own entities, and leaves the input house untouched; two outages compose. Prior art: the houses' own unit tests.
- **The rules**, at the pure-function seam: each rule over literal collected data, one case that must be reported and one near-miss that must not (a word such as "Nano" is not `NaN`; a card holding only a chart is not empty; a French word that equals its English is not English).
- **The quarantine**, at the pure-function seam: the list's shape and its references to existing tests, as above.
- **The sweep and the WebKit run** are themselves the tests at the `hass` seam. Their proof is a mutation check made once by hand in the pull request and described there: a `NaN` forced into one tile makes the sweep fail naming the tile, and a quarantined test made to pass fails the build.
- **The image-tag test** is updated in the same pull request as the job.
- No existing test is deleted, and no Chromium baseline is updated by any ticket of this spec.

## Out of Scope

- Anything that comments on a pull request, and pixel diffs posted anywhere: CI's artifacts are the report.
- Fixing what WebKit or the sweep finds. Each finding is its own issue, outside this spec's tickets.
- Curing #505, #485, #521, #553 or #520.
- Firefox, a real iPad or iPhone, a cloud device farm, and Safari on macOS in CI.
- WebKit screenshots of the states, the sheets, Material, the room views and the Ask sheet.
- Screenshots of outages.
- Sweeping sheets, popups and the idle clock.
- An outage of the connection itself (the WebSocket closing), which is the shell's reconnect behaviour and needs its own spec.
- Any change to what ships: no file under the source folder changes, and no changeset is written.

## Further Notes

- Order of work: the documents, then the WebKit behaviour projects with the quarantine, then the CI job, then the outages with the sweep's first rule, then the remaining rules and French, then the WebKit screenshot set, then the gate that closes the spec when both lists are empty.
- The open chart issues (#333 and #325, `NaN` in a chart's transform) and the French gaps (#119, #201, #439) are the kind of thing the sweep is expected to find again. A finding that matches an open issue cites it and opens no new one.
- Once spec 28's network tab and specs 30 to 38 land, an outage per new integration is one registry entry. The sweep of sheets is the natural next rule set.
- The idea's "three outage scenarios" named real products of one house. The outages here are named for what is down, in the made-up house's own words.
