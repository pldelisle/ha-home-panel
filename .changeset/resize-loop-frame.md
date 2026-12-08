---
'ha-home-panel': patch
---

The panel no longer measures and resizes in the same frame. The edit bar, the side dock, the header's chips and the charts now tell the page their size a frame later, so on an iPad or an iPhone the browser stops raising a "ResizeObserver loop" error on most screens.
