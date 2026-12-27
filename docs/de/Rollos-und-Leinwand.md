<!-- nav -->
[Übersicht](README.md) › [Seitenarten](README.md#seitenarten) › **Rollos und Leinwand** · [English](../en/Shutters-and-screen.md)
<!-- /nav -->

# Rollos und Leinwand

## Rollos

![Rollo-Seite](../img/de/panel-shutters.png)

Oben die Gruppen mit ▲ ■ ▼ für alle Rollos der Gruppe, darunter jedes Rollo einzeln. Vier passen auf eine Seite, weitere
erreichst du mit dem Knopf oben rechts. Ohne Gruppen steht oben „Alle Rollos“.

| Feld | Bedeutung |
| --- | --- |
| Position | 0 bis 100, zeigt den Stand |
| Sollposition | nur, wenn das Gerät zum Fahren einen eigenen Datenpunkt hat |
| Stopp | wird auf `true` gesetzt. Ohne ihn gibt es keinen Stopp-Knopf |
| Lamellen | 0 bis 100, am Panel durch langes Drücken |
| Gruppe | Filter oben, höchstens drei, z. B. EG und OG |
| Umgekehrt zählen | einschalten, wenn das Panel OFFEN zeigt, obwohl das Rollo zu ist |

## Leinwand

![Leinwand-Seite](../img/de/panel-screen.png)

| Feld | Bedeutung |
| --- | --- |
| Status | `true` = unten, oder Position 0 bis 100 (100 = unten) |
| Knopf HOCH, STOPP, RUNTER | werden auf `true` gesetzt. Ohne eigenen Datenpunkt schreiben HOCH und RUNTER den Status |
| Raum | steht oben rechts |
| Szene | großer Knopf unten, setzt mehrere Datenpunkte auf einmal |

Eine Kino-Szene könnte so aussehen: Leinwand `true`, Licht `10`, Rollo `0`. Ohne Einträge fehlt der Knopf.

<!-- next -->
---

← [Energie und Wallbox](Energie-und-Wallbox.md) · [Übersicht](README.md) · [Thermostat-Seite](Thermostat-Seite.md) →
<!-- /next -->
