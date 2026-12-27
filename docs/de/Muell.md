<!-- nav -->
[Übersicht](README.md) › [Seitenarten](README.md#seitenarten) › **Müll** · [English](../en/Trash.md)
<!-- /nav -->

# Müll

Die Seite zeigt die nächsten Abholungen und erinnert am Vorabend.

![Erinnerung am Vorabend](../img/de/panel-trash-tomorrow.png)

## Voraussetzung

Der Adapter [trashschedule](https://github.com/klein0r/ioBroker.trashschedule) mit eingerichtetem Kalender. Namen und
Farben der Tonnen kommen von dort.

## Einstellen

| Feld | Bedeutung |
| --- | --- |
| Instanz von trashschedule | z. B. `trashschedule.0` |
| Tonnen | nur diese zeigen, leer = alle. Namen wie in trashschedule |
| Zeilen in der Liste | 3 oder 4 |
| Große Karte | hebt eine Abholung heute oder morgen hervor |
| Knopf „Rausgestellt“ | beendet die Erinnerung, bis die Tonne geleert ist |
| Erinnerung ab | Uhrzeit am Vortag, voreingestellt 18 Uhr |
| „bis … raus“ | Uhrzeit auf der Karte, voreingestellt 6:00 |

Mit **Bei Ereignis automatisch öffnen** erscheint die Seite von selbst, sobald eine Abholung ansteht. Nachts bleibt das
Panel dunkel.

Steht nichts an, zeigt die Seite nur die Liste:

![Liste der nächsten Abholungen](../img/de/panel-trash.png)

<!-- next -->
---

← [Meldungen](Meldungen.md) · [Übersicht](README.md) · [Abfahrten](Abfahrten.md) →
<!-- /next -->
