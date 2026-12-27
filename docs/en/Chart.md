<!-- nav -->
[Overview](README.md) › [Page types](README.md#page-types) › **Chart** · [Deutsch](../de/Diagramm.md)
<!-- /nav -->

# Chart

The history of a datapoint as bars or a line.

| Bars | Line |
| --- | --- |
| ![Chart with bars](../img/en/panel-chart.png) | ![Chart with a line](../img/en/panel-detail-line.png) |

Bars start at 0 and suit amounts such as kWh. A line shows small changes more clearly, for example temperatures.

## Data

**With history:** record the datapoint in `history`, `influxdb` or `sql` and choose it here with the matching instance,
e.g. `history.0`. On the panel you switch between 24 hours, 7 days and 30 days.

**With JSON:** a datapoint with finished values, for example from a script. It takes precedence over the history,
and there are no time ranges to choose.

```json
[["08h", 1.2], ["09h", 1.8], ["10h", 2.4]]
```

A plain list of numbers works too: `[1.2, 1.8, 2.4]`.

<!-- next -->
---

← [Alarm page](Alarm-page.md) · [Overview](README.md) · [Schedule](Schedule.md) →
<!-- /next -->
