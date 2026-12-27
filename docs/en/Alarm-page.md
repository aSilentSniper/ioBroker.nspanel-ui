<!-- nav -->
[Overview](README.md) › [Page types](README.md#page-types) › **Alarm page** · [Deutsch](../de/Alarm-Seite.md)
<!-- /nav -->

# Alarm page

| Disarmed | Alarm triggered |
| --- | --- |
| ![Alarm page](../img/en/panel-alarm.png) | ![Triggered alarm](../img/en/panel-detail-alarm.png) |

The page always has four modes: disarmed, home, night and away. The top is green when disarmed, yellow when armed and red
during an alarm.

| Field | Meaning |
| --- | --- |
| Mode | datapoint of the alarm system, is read and written |
| Values in the datapoint | which value belongs to which mode. `off`, `home`, `night`, `away` by default |
| Alarm triggered | `true` opens the page and beeps, also at night |
| Arming only with PIN | optional |

Disarming always asks for the [PIN](Display.md#pin). Without a PIN it does not work on the panel.

The page operates an existing alarm system or a script. It does not monitor anything itself and does not replace an alarm
system.

<!-- next -->
---

← [Robot vacuum](Robot-vacuum.md) · [Overview](README.md) · [Chart](Chart.md) →
<!-- /next -->
