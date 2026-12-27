<!-- nav -->
[Übersicht](README.md) › [Seitenarten](README.md#seitenarten) › **Alarm-Seite** · [English](../en/Alarm-page.md)
<!-- /nav -->

# Alarm-Seite

| Unscharf | Alarm ausgelöst |
| --- | --- |
| ![Alarm-Seite](../img/de/panel-alarm.png) | ![Ausgelöster Alarm](../img/de/panel-detail-alarm.png) |

Die Seite hat immer vier Betriebsarten: unscharf, anwesend, nacht und abwesend. Oben ist sie grün bei unscharf, gelb bei
scharf und rot bei Alarm.

| Feld | Bedeutung |
| --- | --- |
| Betriebsart | Datenpunkt der Alarmanlage, wird gelesen und geschrieben |
| Werte im Datenpunkt | welcher Wert zu welcher Betriebsart gehört. Voreingestellt `off`, `home`, `night`, `away` |
| Alarm ausgelöst | `true` öffnet die Seite und piept, auch nachts |
| Scharfschalten nur mit PIN | freiwillig |

Unscharf schalten verlangt immer die [PIN](Anzeige.md#pin). Ohne gesetzte PIN geht es am Panel nicht.

Die Seite bedient eine vorhandene Alarmanlage oder ein Skript. Sie überwacht selbst nichts und ersetzt keine Alarmanlage.

<!-- next -->
---

← [Saugroboter](Saugroboter.md) · [Übersicht](README.md) · [Diagramm](Diagramm.md) →
<!-- /next -->
