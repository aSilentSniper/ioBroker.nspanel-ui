<!-- nav -->
[Übersicht](README.md) › [Gestalten](README.md#gestalten) › **Wetter** · [English](../en/Weather.md)
<!-- /nav -->

# Wetter

Der Bildschirmschoner zeigt neben der Uhr das Wetter von jetzt und den nächsten Tagen.

![Bildschirmschoner mit Wetter](../img/de/panel-detail-saver.png)

## Quelle

- **pirate-weather:** Instanz wählen, die Datenpunkte ergeben sich von selbst.
- **Eigene Datenpunkte:** für jeden anderen Wetter-Adapter.

## Eigene Datenpunkte

| Feld | Bedeutung |
| --- | --- |
| Temperatur | aktueller Wert |
| Symbol | Name wie `clear-day`, `rain`, `cloudy`, `snow`, `fog` oder `thunderstorm` |
| Text, gefühlte Temperatur, Wind | freiwillig. Einheit des Winds: m/s, km/h oder mph, angezeigt wird immer km/h |
| Vorhersage | bis zu 5 Tage mit Symbol, Minimum und Maximum. Tag 1 = heute |

Liefert dein Adapter das Symbol nur als Zahl oder Bild, übersetze es mit einem kleinen Skript in einen der Namen.

<!-- next -->
---

← [Anzeige](Anzeige.md) · [Übersicht](README.md) · [Meldungen](Meldungen.md) →
<!-- /next -->
