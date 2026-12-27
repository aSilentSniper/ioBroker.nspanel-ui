<!-- nav -->
[Übersicht](README.md) › [Gestalten](README.md#gestalten) › **Anzeige** · [English](../en/Display.md)
<!-- /nav -->

# Anzeige

<!-- toc -->
**Auf dieser Seite:** [Akzentfarbe und Sprache](#akzentfarbe-und-sprache) · [Wenn niemand das Panel benutzt](#wenn-niemand-das-panel-benutzt) · [Nachtabschaltung](#nachtabschaltung) · [PIN](#pin) · [Jahreszeiten](#jahreszeiten)
<!-- /toc -->

![Anzeige im Admin](../img/de/admin-display.png)

## Akzentfarbe und Sprache

Die Akzentfarbe gilt für aktive Kacheln und Markierungen. Der Admin warnt, wenn sie am Panel schwer lesbar ist. Die
Sprache am Panel folgt ioBroker oder steht fest auf Deutsch oder Englisch.

## Wenn niemand das Panel benutzt

| Einstellung | Voreingestellt | Bedeutung |
| --- | --- | --- |
| Bildschirmschoner nach | 60 s | zeigt Uhr und [Wetter](Wetter.md), 0 = nie |
| Zurück zur Startseite nach | 0 | geht von einer Unterseite zur Startseite, 0 = nie |
| Helligkeit in Benutzung | 100 % | |
| Helligkeit im Schoner | 8 % | 0 = Display aus |

Die Rückkehr zur Startseite wirkt nur, wenn sie früher kommt als der Schoner.

## Nachtabschaltung

Zwischen zwei Uhrzeiten (voreingestellt 23:00 bis 06:00) ist das Display aus. Tasten und Relais laufen weiter.

- **Antippen weckt für:** so lange bleibt es an, 0 = es bleibt dunkel.
- **Ganz leicht an lassen:** zeigt den Schoner sehr schwach, statt auszugehen.
- **Erster Tipp macht nur hell:** erst der zweite Tipp öffnet die Startseite. So schaltet im Dunkeln niemand aus
  Versehen etwas.

Nachts erscheinen nur Meldungen der Stufe Alarm.

## PIN

Vier Ziffern, gültig für alle Panels. Sie schützt die Service-Seite, Seiten mit „PIN verlangen“, das Schloss und den
Alarm. **Ohne PIN bleibt all das gesperrt.**

## Jahreszeiten

| Lichterkette | Schneepause |
| :---: | :---: |
| ![Schoner mit Lichterkette](../img/de/panel-detail-saver-winter.png) | ![Schneepause mit großer Uhr](../img/de/panel-detail-snow.png) |

Boot-Animation und Schoner schmücken sich von selbst: Weihnachten vom 1.12. bis 6.1., Silvester am 31.12. und 1.1. Dazu
gehören Lichterkette, Schnee und an Neujahr ab Mitternacht ein Feuerwerk, bis jemand das Panel antippt.

Du kannst alles abschalten, einen Anlass fest wählen oder nur einzelne Teile benutzen. Mit
**Feuerwerk am Panel ansehen** probierst du es aus.

<!-- next -->
---

← [Seiten](Seiten.md) · [Übersicht](README.md) · [Wetter](Wetter.md) →
<!-- /next -->
