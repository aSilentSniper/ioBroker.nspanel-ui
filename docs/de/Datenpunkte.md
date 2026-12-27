<!-- nav -->
[Übersicht](README.md) › [Technik](README.md#technik) › **Datenpunkte** · [English](../en/Datapoints.md)
<!-- /nav -->

# Datenpunkte

Alle Datenpunkte liegen unter `nspanel-ui.0`. `<id>` ist die ID des Panels, z. B. `panel1`.

## Zum Schreiben

| Datenpunkt | Bedeutung |
| --- | --- |
| `panels.<id>.notify` | [Meldung](Meldungen.md#aus-skripten) als Text oder JSON |
| `panels.<id>.buzzer` | Anzahl Pieptöne |
| `panels.<id>.relay1`, `relay2` | Relais schalten |

## Zum Lesen

| Datenpunkt | Bedeutung |
| --- | --- |
| `info.connection` | Broker verbunden |
| `panels.<id>.button1`, `button2` | letzte Geste der [Taste](Tasten-und-Relais.md) |
| `panels.<id>.schedules` | am Panel geänderte [Schaltzeiten](Zeitplan.md) |
| `panels.<id>.info.online` | Panel erreichbar |
| `panels.<id>.info.ip` | IP-Adresse |
| `panels.<id>.info.rssi` | WLAN-Signal in dBm |
| `panels.<id>.info.temperature` | Temperatur am Panel, mit Korrektur |
| `panels.<id>.info.driver` | Version des Treibers |
| `panels.<id>.info.tft` | Version der Display-Software |
| `panels.<id>.info.tasmota` | Version von Tasmota |
| `panels.<id>.info.model` | Modell des Displays |
| `panels.<id>.info.flash` | Fortschritt eines Updates |

<!-- next -->
---

← [Tasten und Relais](Tasten-und-Relais.md) · [Übersicht](README.md) · [Updates und Sicherung](Updates-und-Sicherung.md) →
<!-- /next -->
