<!-- nav -->
[Overview](README.md) › [Page types](README.md#page-types) › **Shutters and screen** · [Deutsch](../de/Rollos-und-Leinwand.md)
<!-- /nav -->

# Shutters and screen

## Shutters

![Shutter page](../img/en/panel-shutters.png)

At the top are the groups with ▲ ■ ▼ for all shutters of the group, below them every shutter on its own. Four fit on one
page, the button at the top right takes you to the others. Without groups, the top says “All shutters”.

| Field | Meaning |
| --- | --- |
| Position | 0 to 100, shows the position |
| Target position | only if the device has its own datapoint for moving |
| Stop | is set to `true`. Without it there is no stop button |
| Slats | 0 to 100, on the panel by long press |
| Group | filter at the top, at most three, e.g. GF and UF |
| Count the other way round | switch this on if the panel says OPEN although the shutter is closed |

## Screen

This is a projection screen, for example in a home cinema.

![Screen page](../img/en/panel-screen.png)

| Field | Meaning |
| --- | --- |
| Status | `true` = down, or position 0 to 100 (100 = down) |
| UP, STOP, DOWN button | are set to `true`. Without a datapoint of their own, UP and DOWN write the status |
| Room | shown at the top right |
| Scene | big button at the bottom, sets several datapoints at once |

A cinema scene could look like this: screen `true`, light `10`, shutter `0`. Without entries the button is missing.

<!-- next -->
---

← [Energy and wallbox](Energy-and-wallbox.md) · [Overview](README.md) · [Thermostat page](Thermostat-page.md) →
<!-- /next -->
