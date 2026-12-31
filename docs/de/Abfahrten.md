<!-- nav -->
[Übersicht](README.md) › [Seitenarten](README.md#seitenarten) › **Abfahrten** · [English](../en/Departures.md)
<!-- /nav -->

# Abfahrten

Die nächsten Verbindungen an deiner Haltestelle, mit Verspätung und Ausfällen.

![Abfahrten](../img/de/panel-departures.png)

`+3` ist die Verspätung in Minuten. Eine ausfallende Fahrt ist durchgestrichen.

## Datenquelle

Adapter wählen, dann die **Haltestelle** aus der Liste. Dort stehen alle, die im Adapter angelegt und eingeschaltet sind.
Gibt es nur eine, ist sie beim Wechsel des Adapters gleich gewählt.

Mit **Von Hand eintragen** geht es auch ohne Liste:

| Quelle | Eintragen |
| --- | --- |
| dbtimetables (Deutsche Bahn) | Nummer der Abfahrtstafel: die Zahl am Ende von `dbtimetables.0.DepartureTimetable0` |
| public-transport (HAFAS, EFA, MOTIS …) | ID der Haltestelle aus `public-transport.0.Stations.<ID>.json` |

Bei public-transport muss die Haltestelle dort „Raw data of all departures“ liefern.

## Anzeige

- **Name der Haltestelle:** bis etwa 24 Zeichen, steht oben rechts. Das Feld wächst mit dem Namen.
- **Zeilen:** 3 oder 4.

<!-- next -->
---

← [Müll](Muell.md) · [Übersicht](README.md) · [Energie und Wallbox](Energie-und-Wallbox.md) →
<!-- /next -->
