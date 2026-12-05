# What's new

What's new ([spec 42](../../../docs/specs/42-install-and-settings.md), Install 16): after an update, once for each person, a sheet of the changelog's own sentences for the releases they have not seen, and a "What's new" row in Settings that opens the running release's at any time. Like the Morning brief it has no tab and no `FeatureDescriptor`: the shell decides when it is due and opens its sheet through the sheet host, and imports this folder's `index.ts` the first time, so the folder, with the changelog's data, is a lazy chunk of its own that a house between two updates never fetches.

## The folder

```
src/core/
  whats-new.ts             newsFor(seen, current, releases): the releases newer than the one seen, newest first, at most three; releaseFor(current, releases): the running one; compareVersions
  system-data.ts           parseUserData keeps seen_version, the person's last seen release, when it is a version
scripts/
  changelog-section.mjs    gains changelogReleases(text, count) and sectionLines(body): the release notes' own parsing, read as {version, lines}
  lib/changelog-releases.mjs  the Vite plugin: virtual:changelog-releases is the last five releases as data (vite.config.ts)
src/shell/
  first-run.ts             quietScreen(...) and firstRunDue(due, quiet, shown): which first-run sheet is due on a quiet screen, in the order Welcome, What's new, Tour
  whats-new.ts             WhatsNewController: the person's seen_version, the first visit's record, and what closing the sheet writes
src/features/whats-new/
  README.md
  sheets.ts                WHATS_NEW_SHEET, the sheet's id: the shell imports this file alone
  releases.ts              RELEASES, the build's data behind a typed door
  whats-new-sheet.ts       <hp-whats-new>: the kit's <hp-sheet> with each release's version and lines (lang="en") and Done
  index.ts                 the chunk's entry: defines <hp-whats-new> and hands over RELEASES
```

## The rules

- A person with no `seen_version` in their user data is on a first visit: the running version is recorded and nothing shows. Someone whose version is older than the running one has news: `newsFor` gives the releases after theirs, newest first, at most three.
- It shows on Home, on a quiet screen (no sheet, popup, dialog, edit mode or idle screen), once for each visit, and before the Tour when both are due. Closing it, however it was closed, writes `seen_version`.
- The chunk is fetched only when the sheet is about to show.
