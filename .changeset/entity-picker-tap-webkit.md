---
'ha-home-panel': patch
---

Fixes the entity picker's text box not taking a tap on iPad and iPhone. In Safari the picker's text box (in House settings and wherever an entity is chosen) could not be tapped, because the page took the tap; the picker no longer asks the browser to hand its focus on, and still takes the focus from Add, from its label and from Tab.
