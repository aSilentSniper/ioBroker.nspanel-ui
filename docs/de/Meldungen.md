<!-- nav -->
[Übersicht](README.md) › [Gestalten](README.md#gestalten) › **Meldungen** · [English](../en/Notices.md)
<!-- /nav -->

# Meldungen

<!-- toc -->
**Auf dieser Seite:** [Mit Regeln](#mit-regeln) · [Stufen](#stufen) · [Aus Skripten](#aus-skripten)
<!-- /toc -->

Eine Meldung legt sich über das Panel, bis jemand OK tippt.

![Meldung am Panel](../img/de/panel-detail-notice.png)

Warten mehrere, steht oben rechts ihre Anzahl. Die wichtigste kommt zuerst.

## Mit Regeln

Im Admin unter **Anzeige → Meldungen** auf **＋ Regel** drücken. Datenpunkt wählen, Bedingung festlegen, Titel (bis 18
Zeichen) und Text (bis 120 Zeichen) eingeben.

| Bedingung | Beispiel |
| --- | --- |
| wird true, wird false | Fenster offen |
| steigt über, fällt unter | Gefrierschrank über -15 |
| wird gleich | Waschmaschine meldet `fertig` |

Eine Regel meldet sich einmal, wenn die Bedingung eintritt. Erst wenn sie zwischendurch nicht mehr zutraf, meldet sie sich
wieder. Ist sie beim Start des Adapters schon erfüllt, meldet sie nichts.

## Stufen

| Stufe | Verhalten |
| --- | --- |
| Hinweis | normale Meldung |
| Warnung | mit gelbem Streifen, kommt vor Hinweisen |
| Alarm | rot, kommt zuerst und erscheint auch nachts |

![Meldung der Stufe Alarm](../img/de/panel-detail-notice-alarm.png)

## Aus Skripten

Text oder JSON in den Datenpunkt `notify` des Panels schreiben:

```js
setState('nspanel-ui.0.panels.panel1.notify', 'Essen ist fertig');

setState('nspanel-ui.0.panels.panel1.notify', JSON.stringify({
    title: 'Klingel',
    text: 'Jemand steht vor der Tür.',
    level: 'warn',
    beep: 2,
    timeout: 60,
}));
```

| Feld | Werte |
| --- | --- |
| `title` | Überschrift |
| `text` | Text |
| `level` | `info`, `warn` oder `alarm` |
| `beep` | Pieptöne, 0 bis 9 |
| `timeout` | Sekunden, bis sie von selbst verschwindet. 0 oder weggelassen = sie bleibt |

Nur piepen, ohne Meldung:

```js
setState('nspanel-ui.0.panels.panel1.buzzer', 3);
```

`panel1` durch die ID deines Panels ersetzen. Sie steht im Objektbaum unter `nspanel-ui.0.panels`.

<!-- next -->
---

← [Wetter](Wetter.md) · [Übersicht](README.md) · [Müll](Muell.md) →
<!-- /next -->
