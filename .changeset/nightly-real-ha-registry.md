---
'ha-home-panel': patch
---

Nothing you see changes. The nightly check that loads the panel in a real Home Assistant now starts it with its made-up test house (it had been starting an empty one), so it runs to the end instead of stopping at its setup.
