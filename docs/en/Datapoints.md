<!-- nav -->
[Overview](README.md) › [Technology](README.md#technology) › **Datapoints** · [Deutsch](../de/Datenpunkte.md)
<!-- /nav -->

# Datapoints

All datapoints are under `nspanel-ui.0`. `<id>` is the ID of the panel, e.g. `panel1`.

## For writing

| Datapoint | Meaning |
| --- | --- |
| `panels.<id>.notify` | [notice](Notices.md#from-scripts) as text or JSON |
| `panels.<id>.buzzer` | number of beeps |
| `panels.<id>.relay1`, `relay2` | switch the relays |

## For reading

| Datapoint | Meaning |
| --- | --- |
| `info.connection` | broker connected |
| `panels.<id>.button1`, `button2` | last gesture of the [button](Buttons-and-relays.md) |
| `panels.<id>.schedules` | [switching times](Schedule.md) changed on the panel |
| `panels.<id>.info.online` | panel reachable |
| `panels.<id>.info.ip` | IP address |
| `panels.<id>.info.rssi` | Wi-Fi signal in dBm |
| `panels.<id>.info.temperature` | temperature at the panel, corrected |
| `panels.<id>.info.driver` | version of the driver |
| `panels.<id>.info.tft` | version of the display software |
| `panels.<id>.info.tasmota` | version of Tasmota |
| `panels.<id>.info.model` | model of the display |
| `panels.<id>.info.flash` | progress of an update |

<!-- next -->
---

← [Buttons and relays](Buttons-and-relays.md) · [Overview](README.md) · [Updates and backup](Updates-and-backup.md) →
<!-- /next -->
