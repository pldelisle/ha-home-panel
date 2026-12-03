---
'ha-home-panel': patch
---

Weather shows the forecast first. The page is the figure, the next twelve hours as columns (with a toggle for the temperature, the chance of rain or snow and the wind, and the sunrise or sunset where it falls), the next ten days as range bars, the Radar, and a card for each reading: UV index, Feels like, Averages, Air quality, Wind with its compass, Precipitation, the Moon, Visibility, Humidity and Pressure, each only when the house has it. A forecast that Home Assistant refused when the panel started is asked for again, so the hours and the days no longer stay empty, and the Radar waits for its card to load instead of saying it didn't. The tiles' names are no longer cut off at the foot.
