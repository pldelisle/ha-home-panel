---
'ha-home-panel': minor
---

Automations says why a run did not run. When an automation was triggered and stopped at a condition, the flow card says which check failed and what it saw, in plain words: "didn't run because Heating away was on", "Water heater temperature was 52.4°, not below 45°", "it was 6:30 am, before 7:00 am", "nobody was home". A run skipped because the automation was already running, one that failed at a step (with Home Assistant's error), and one stopped by a step after some actions ran each say so too. The Today card lists what did not run today under its dots, the latest first, each row a button that opens that run; it also shows the runs an automation should have made at a clock time this morning and did not, because it was switched off or only switched on later, as a dashed dot on the line. The reasons are read from the traces Home Assistant keeps, only for today's runs that need one and only while the Automations tab is open.
