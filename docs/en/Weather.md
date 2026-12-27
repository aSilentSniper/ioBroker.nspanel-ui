<!-- nav -->
[Overview](README.md) › [Design](README.md#design) › **Weather** · [Deutsch](../de/Wetter.md)
<!-- /nav -->

# Weather

Next to the clock, the screensaver shows the current weather and the next days.

![Screensaver with weather](../img/en/panel-detail-saver.png)

## Source

- **pirate-weather:** choose the instance, the datapoints follow by themselves.
- **Own datapoints:** for any other weather adapter.

## Own datapoints

| Field | Meaning |
| --- | --- |
| Temperature | current value |
| Symbol | a name like `clear-day`, `rain`, `cloudy`, `snow`, `fog` or `thunderstorm` |
| Text, feels-like temperature, wind | optional. Unit of the wind: m/s, km/h or mph, always shown in km/h |
| Forecast | up to 5 days with symbol, minimum and maximum. Day 1 = today |

If your adapter only delivers the symbol as a number or a picture, translate it into one of the names with a small script.

<!-- next -->
---

← [Display](Display.md) · [Overview](README.md) · [Notices](Notices.md) →
<!-- /next -->
