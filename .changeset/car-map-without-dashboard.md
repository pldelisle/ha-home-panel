---
'ha-home-panel': patch
---

The car's map shows when the panel is the first page opened, as on a phone. Home Assistant before 2026.12 gives the panel what it needs to draw its map only once a dashboard was opened, so the Location card said "Map unavailable" until then; the panel now has Home Assistant load the dashboards' part itself.
