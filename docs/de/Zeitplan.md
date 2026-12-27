<!-- nav -->
[Übersicht](README.md) › [Seitenarten](README.md#seitenarten) › **Zeitplan** · [English](../en/Schedule.md)
<!-- /nav -->

# Zeitplan

Schaltzeiten, die der Adapter selbst ausführt.

![Zeitplan](../img/de/panel-schedule.png)

Eine Schaltzeit setzt zur Uhrzeit an den gewählten Tagen einen Datenpunkt auf einen Wert, zum Beispiel die Kaffeemaschine
um 6:30 auf `true`.

## Am Panel ändern

Der Schalter rechts schaltet eine Zeit an oder aus. Ein Tipp auf die Zeile öffnet sie: Uhrzeit in Schritten von 1 Stunde
oder 15 Minuten, dazu die Tage. Ab fünf Schaltzeiten blättert der Knopf oben rechts.

![Schaltzeit am Panel ändern](../img/de/panel-detail-schedule.png)

Was am Panel geändert wurde, hat Vorrang vor den Werten im Admin. Die Änderungen stehen in
`panels.<id>.schedules`. Wer dort `{}` schreibt und den Adapter neu startet, hat wieder die Werte aus dem Admin.

Die Schaltzeiten laufen nur, solange der Adapter läuft.

<!-- next -->
---

← [Diagramm](Diagramm.md) · [Übersicht](README.md) · [Service-Seite](Service-Seite.md) →
<!-- /next -->
