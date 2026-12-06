---
'ha-home-panel': patch
---

The Weather Conditions sheet no longer goes blank just after midnight. For the first half hour of a new day, Temperature, Chance of precipitation and Wind said "No data for this day" for today, because the hour the clock was in had its reading dated half past, which counted as still to come. That hour's reading now counts as soon as the hour begins, so today's charts are there from 12:00 am. Its words are unchanged, in French too.
