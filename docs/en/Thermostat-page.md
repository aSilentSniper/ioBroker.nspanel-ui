<!-- nav -->
[Overview](README.md) › [Page types](README.md#page-types) › **Thermostat page** · [Deutsch](../de/Thermostat-Seite.md)
<!-- /nav -->

# Thermostat page

Up to 8 heating circuits on one page, with current and target temperature and mode.

![Thermostat page](../img/en/panel-climate.png)

With several heating circuits, the button at the top right switches between them. Without modes there is no
row at the bottom.

| Field | Meaning |
| --- | --- |
| Current temperature | measured value |
| Target temperature | is read and written |
| Target from, Target up to, Step | 5 to 30 in steps of 0.5 by default |
| Humidity | optional |
| Heating now | `true`, or a valve above 0 |
| Mode | datapoint with up to 4 modes, e.g. auto, comfort, eco, off |

For every mode you enter the **value in the datapoint** that belongs to it. You find these values in the object tree at
the datapoint of your thermostat.

Tip: a heating [tile](Tiles.md) can open this page with a long press.

<!-- next -->
---

← [Shutters and screen](Shutters-and-screen.md) · [Overview](README.md) · [Music](Music.md) →
<!-- /next -->
