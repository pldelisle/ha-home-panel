---
'ha-home-panel': patch
---

Automations says why a run didn't run more truthfully. When a check wanted a state to last for a while (nobody home for 15 minutes, say) and it hadn't yet, the flow card now says so ("the house had not yet been empty for 15 min") instead of saying the run didn't happen because the state was the very one it wanted. When an "any of" check failed, the card now says "none of its 2 checks passed" and names them, even when one of them was a group of checks, instead of naming a single check inside it. A check on which trigger started the run now reads "it was not started by the “home” trigger", with its quotes once and not twice. The number of steps a run is counted as having taken now matches the flow's "4 steps ran"; nothing visible changes there. Everything is in French too.
