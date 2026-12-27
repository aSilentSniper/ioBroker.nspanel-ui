<!-- nav -->
[Übersicht](README.md) › [Seitenarten](README.md#seitenarten) › **Saugroboter** · [English](../en/Robot-vacuum.md)
<!-- /nav -->

# Saugroboter

<!-- toc -->
**Auf dieser Seite:** [Valetudo](#valetudo) · [Jeder andere Roboter](#jeder-andere-roboter) · [Räume als Kacheln](#räume-als-kacheln)
<!-- /toc -->

Räume antippen, Reinigung starten, Zustand sehen.

Die Seite sieht je nach Roboter anders aus: Valetudo hat einen eigenen Aufbau, und was dein Roboter nicht meldet, fehlt.
Acht Räume passen auf eine Seite, danach blättert das Panel.

## Valetudo

| Räume und Reinigung | Pflege |
| --- | --- |
| ![Valetudo: Räume, Modus, Saugkraft, Wasser](../img/de/panel-robot.png) | ![Valetudo: Pflege](../img/de/panel-detail-robot-care.png) |

1. In Valetudo MQTT einschalten, dazu die Kartendaten für MQTT.
2. In der Seite als Art **Valetudo (über MQTT)** wählen.
3. Den gefundenen Roboter anklicken oder irgendeinen seiner Datenpunkte wählen.

Räume, Saugkraft, Wasser, Modus und Pflege kommen dann von selbst. Neue Räume erscheinen automatisch.
Meldet dein Roboter etwas davon nicht, zum Beispiel Wasser, fehlt dieser Knopf.

## Jeder andere Roboter

| Mit Status, Akku und Knöpfen | Nur ein Taster je Raum |
| --- | --- |
| ![Roboter mit Status](../img/de/panel-detail-robot-own.png) | ![Roboter ohne Status](../img/de/panel-detail-robot-simple.png) |

Als Art **Eigene Datenpunkte** wählen. Ein Tipp auf einen Raum startet ihn sofort.

| Feld | Bedeutung |
| --- | --- |
| Räume | je Raum ein Datenpunkt, der die Reinigung startet. Ohne eigenen Wert wird kurz `true` geschrieben |
| Status | Wörter werden erkannt, dazu die Zahlen von Xiaomi und Roborock. Sonst eigene Werte |
| Akku, aktueller Raum, Fehlertext | freiwillig |
| Pause, Weiter, Stop, Zur Station | jeder Knopf erscheint nur mit Datenpunkt |

Ohne Status zeigt die Seite den zuletzt gestarteten Raum.

## Räume als Kacheln

Kacheln der Art „Taster“ bieten die Räume und Knöpfe des Roboters zur Auswahl an. **＋ Kachelseite mit Tastern** legt
alle auf einmal an.

<!-- next -->
---

← [Netzwerk](Netzwerk.md) · [Übersicht](README.md) · [Alarm-Seite](Alarm-Seite.md) →
<!-- /next -->
