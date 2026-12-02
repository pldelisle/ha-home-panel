---
'ha-home-panel': patch
---

More groundwork for the coming Review tab: it can read the month's weather and its normal from Environment Canada (the nearest station that has them, or the one you set with `climate_station`), and only for a house outside Canada from Open-Meteo, which receives the location rounded to about 10 km (`review: {open_meteo: false}` turns that off). Nothing changes on screen yet.
