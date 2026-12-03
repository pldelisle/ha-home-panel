---
'ha-home-panel': patch
---

On a phone, the header sits just under the status bar again. Home Assistant 2026.12 now keeps a panel clear of the status bar itself, and the panel was adding the same space a second time, which left an empty band at the top. The panel now adds only what Home Assistant leaves, so an older Home Assistant looks as before. The Ask button now sits beside the gear on the greeting's row instead of on a row of its own under the menu.
