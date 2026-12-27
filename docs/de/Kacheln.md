<!-- nav -->
[Übersicht](README.md) › [Gestalten](README.md#gestalten) › **Kacheln** · [English](../en/Tiles.md)
<!-- /nav -->

# Kacheln

<!-- toc -->
**Auf dieser Seite:** [Kachel anlegen](#kachel-anlegen) · [Die Arten](#die-arten) · [Besonderheiten](#besonderheiten) · [Licht](#licht) · [Rollo](#rollo) · [Taster](#taster) · [Ventilator](#ventilator) · [Auswahl](#auswahl) · [Timer](#timer) · [Schloss](#schloss) · [Wert](#wert)
<!-- /toc -->

Kacheln gibt es auf Raumseiten und auf Kachelseiten: sechs je Seite, bis zu 4 Seiten, also 24.

![Raumseite mit sechs Kacheln](../img/de/panel-room.png)

## Kachel anlegen

![Raumseite im Admin](../img/de/admin-room.png)

1. Raumseite (im [Grundriss](Grundriss.md)) oder Kachelseite (unter [Seiten](Seiten.md)) öffnen.
2. Leeren Platz anklicken und die Art wählen.
3. Datenpunkt wählen. Titel, zweite Zeile und Symbol sind freiwillig.
4. Speichern.

**＋ Seite** legt eine weitere Seite mit sechs Plätzen an. Leere Seiten erscheinen am Panel nicht.

## Die Arten

| Art | Datenpunkt | Tippen | Lang drücken |
| --- | --- | --- | --- |
| Licht | true/false, auch mehrere Lampen | schaltet alle | Helligkeit, Farbtemperatur, Farbe |
| Steckdose | true/false, auf Wunsch Leistung in Watt | schaltet alle | |
| Rollo | Position 0 bis 100 (100 = offen) | ▲ öffnet, ▼ schließt | Position, Stopp, Lamellen |
| Heizung | Solltemperatur | − und + in Schritten von 0,5° | Thermostat-Seite |
| Musik | Wiedergabe true/false | Pause/Play oder Musik-Seite | |
| Leinwand | true = unten | umschalten oder Leinwand-Seite | |
| Fenster | Fensterkontakte, `true` = offen | nur Anzeige | |
| Wert | beliebiger Datenpunkt | nur Anzeige | |
| Schalter | beliebiger true/false-Datenpunkt | schaltet um | |
| Taster | Szene, Taster, eigener Wert | löst aus | |
| Ventilator | true/false, Stufe | schaltet | bis zu 5 Stufen |
| Auswahl | Datenpunkt mit festen Werten | öffnet die Auswahl | |
| Timer | keiner nötig | öffnet den Timer | |
| Schloss | `true` = abgeschlossen | öffnet die Steuerung | |
| Seite | keiner, zeigt den Status der Seite | öffnet die Seite | |

![Kachelseite mit Ventilator, Auswahl, Timer und Schloss](../img/de/panel-tiles.png)

## Besonderheiten

### Licht

Für die Details zusätzlich die Datenpunkte für Helligkeit, Farbtemperatur oder Farbe eintragen. Zählt deine Lampe die
Helligkeit bis 254, trage das bei **Helligkeit: Wert für 100 %** ein. Farbe geht als Farbton 0 bis 360 oder als
`#rrggbb`.

### Rollo

Hat dein Rollo zum Fahren einen eigenen Datenpunkt, gehört er in **Position setzen**. Stopp und Lamellen erscheinen
nur mit Datenpunkt.

![Details eines Rollos](../img/de/panel-detail-shutter.png)

### Taster

Ein Tipp schreibt kurz `true`, dann wieder `false`. Mit **Geschriebener Wert** wird stattdessen dieser Wert geschrieben
und bleibt stehen, z. B. eine Zahl oder ein Text. Hast du eine [Saugroboter-Seite](Saugroboter.md), kannst du ihre
Räume und Knöpfe hier direkt auswählen.

### Ventilator

Bis zu 5 Stufen. **Stufe zählt** legt fest, ob der Datenpunkt die Stufen zählt (1, 2, 3) oder Prozent erwartet.

![Stufen eines Ventilators](../img/de/panel-detail-fan.png)

### Auswahl

Bis zu 8 Einträge, einer je Zeile: `wert=Text`, zum Beispiel `1=Fernseher`. Bleibt das Feld leer, nimmt die Kachel die
Werte aus dem Datenpunkt.

![Auswahl einer Quelle](../img/de/panel-detail-select.png)

### Timer

Startwert 1 bis 999 Minuten. Am Ende piept das Panel und zeigt eine Meldung. Ein Datenpunkt wird dann auf `true`
gesetzt, wenn du einen einträgst.

![Laufender Timer](../img/de/panel-detail-timer.png)

### Schloss

Abschließen geht immer, aufschließen verlangt die [PIN](Anzeige.md#pin). Mit einem Türöffner-Datenpunkt gibt es den Knopf
TÜR ÖFFNEN.

![Steuerung eines Schlosses](../img/de/panel-detail-lock.png)

### Wert

Einheit und 0 bis 3 Nachkommastellen einstellbar. Aus W wird ab 1000 automatisch kW.

<!-- next -->
---

← [Grundriss](Grundriss.md) · [Übersicht](README.md) · [Seiten](Seiten.md) →
<!-- /next -->
