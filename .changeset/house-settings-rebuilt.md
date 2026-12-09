---
'ha-home-panel': minor
---

House settings is rebuilt as a settings app: a list of sections with icons, pages of grouped rows, and the sensors as a page per subject (a list, then the page with Back on a phone). A change is saved as you make it: there is no Save button, no Import step and no question when you go to another section. A house whose options are in configuration.yaml is edited directly, and its first change saves all of them in Home Assistant. Every control now shows the value in force: a switch that is on by default is drawn on, a menu is on its option, a box shows its default, and a sensor the panel finds by itself is named. Where the options are kept, Copy as YAML and Return to YAML are under Advanced.

Fixed on the way: unchecking the first person under People left the wrong box checked, and Escape in a sensor's box emptied it.
