---
'ha-home-panel': patch
---

Groundwork for the device tiles: the panel now knows which of the house's locks, covers, switches, fans, vacuums, alarms, batteries, leak sensors, calendars and to-do lists it will show, and leaves out what another part of the panel already shows. The config accepts `devices: {hide, show}`. Nothing visible changes.
