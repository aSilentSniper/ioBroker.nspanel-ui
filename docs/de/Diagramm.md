<!-- nav -->
[Übersicht](README.md) › [Seitenarten](README.md#seitenarten) › **Diagramm** · [English](../en/Chart.md)
<!-- /nav -->

# Diagramm

Der Verlauf eines Datenpunkts als Säulen oder Linie.

| Säulen | Linie |
| --- | --- |
| ![Diagramm mit Säulen](../img/de/panel-chart.png) | ![Diagramm mit Linie](../img/de/panel-detail-line.png) |

Säulen beginnen bei 0 und passen zu Mengen wie kWh. Eine Linie zeigt kleine Änderungen deutlicher, etwa bei Temperaturen.

## Daten

**Mit Verlauf:** Den Datenpunkt in `history`, `influxdb` oder `sql` aufzeichnen und hier mit der passenden Instanz
wählen, z. B. `history.0`. Am Panel wechselst du zwischen 24 Stunden, 7 Tagen und 30 Tagen.

**Mit JSON:** Ein Datenpunkt mit fertigen Werten, etwa aus einem Skript. Er hat Vorrang vor dem Verlauf. Die
Zeiträume entfallen dann.

```json
[["08h", 1.2], ["09h", 1.8], ["10h", 2.4]]
```

Auch eine einfache Liste von Zahlen geht: `[1.2, 1.8, 2.4]`.

<!-- next -->
---

← [Alarm-Seite](Alarm-Seite.md) · [Übersicht](README.md) · [Zeitplan](Zeitplan.md) →
<!-- /next -->
