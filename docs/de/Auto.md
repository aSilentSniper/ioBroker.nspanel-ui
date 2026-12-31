<!-- nav -->
[Übersicht](README.md) › [Seitenarten](README.md#seitenarten) › **Auto** · [English](../en/Car.md)
<!-- /nav -->

# Auto

<!-- toc -->
**Auf dieser Seite:** [Jedes Auto](#jedes-auto) · [BYD](#byd) · [BYD-Adapter einrichten](#byd-adapter-einrichten) · [Auto als Kachel](#auto-als-kachel)
<!-- /toc -->

Ladestand, Reichweite und Laden auf einen Blick. Autos von BYD lassen sich auch steuern.

| Jedes Auto | BYD |
| --- | --- |
| ![Auto mit eigenen Datenpunkten](../img/de/panel-car.png) | ![BYD von oben mit Reifendruck und Knöpfen](../img/de/panel-byd.png) |

## Jedes Auto

Ein Klick im Bild wählt aus, was man einstellt, die Felder dazu stehen darunter. Die Art des Autos steht rechts neben dem Bild.

Als Art **Eigene Datenpunkte** wählen. Nur der Akkustand ist nötig, alles andere erscheint, sobald es einen Datenpunkt hat.

| Feld | Bedeutung |
| --- | --- |
| Akkustand | 0 bis 100. Bis 15 % ist das Auto rot |
| Auto lädt | `true`, oder eigene Werte wie `charging` |
| Kabel steckt | `true` oder eine Zahl über 0 |
| Zeit bis voll | in Minuten oder Stunden |
| Schloss | `true` = verriegelt |
| Werte unter dem Auto | bis zu vier, z. B. Kilometer oder Innentemperatur, auf Wunsch rot bei `true` oder `false` |

## BYD

Als Art **BYD (Adapter „byd“)** wählen und das gefundene Auto anklicken. Fahrgestellnummer und Kennzeichen erscheinen nie am Panel.

| Tür offen | Anderes Modell | Klima |
| --- | --- | --- |
| ![Offene Tür in Rot](../img/de/panel-detail-car-bydopen.png) | ![Neutraler BYD in Blau](../img/de/panel-detail-car-neutral.png) | ![Temperatur und Dauer der Klimaanlage](../img/de/panel-detail-car-running.png) |

- **Bild:** Der Sealion 7 hat ein eigenes, alle anderen Modelle zeigen einen neutralen BYD. Die Wagenfarbe ist wählbar. Das Bild braucht die Display-Software (TFT) ab 0.10.0.
- **Reifendruck:** unter 2,3 bar wird er gelb.
- **Sechs Plätze:** Jeder zeigt einen Knopf (Schloss, Klima, Sitze, Akku vorwärmen, Fenster schließen, Suchen, Blinken, neu laden), einen Wert (innen, außen, Verbrauch) oder nichts. Akku vorwärmen kann nicht jedes Modell, der Sealion 7 nach heutigem Stand nicht. Die Außentemperatur meldet das Auto nur zeitweise, sonst steht dort „--“.
- **Schloss:** Zuschließen geht sofort, Aufschließen erst beim zweiten Tipp innerhalb von 4 Sekunden oder mit der [PIN](Anzeige.md#pin).
- **„sendet“:** Befehle laufen über die BYD-Cloud, das Auto antwortet nach einigen Sekunden. So lange nimmt die Seite keinen weiteren Befehl an.
- **Klima:** schaltet ein und aus, der Adapter gibt 21 °C und 10 Minuten vor. Die Ansicht mit Temperatur und Dauer erscheint erst, wenn der Adapter dafür die Datenpunkte `climateTemperature` und `climateDuration` hat.

## BYD-Adapter einrichten

Den Adapter gibt es unter [TA2k/ioBroker.byd](https://github.com/TA2k/ioBroker.byd). Stand Dezember 2026:

1. **Zweites BYD-Konto anlegen.** Ein Konto kann nur an einer Stelle angemeldet sein, sonst wirft der Adapter die App auf dem Handy hinaus. In der BYD-App das Auto für eine zweite E-Mail-Adresse freigeben.
2. Mit dem zweiten Konto in der App anmelden, Passwort und eine **eigene Steuer-PIN** setzen. Danach wieder mit dem ersten Konto anmelden.
3. Im Adapter das zweite Konto, die Steuer-PIN und das Land eintragen.
4. Abfrage nicht zu oft: Jede Abfrage kann das Auto wecken und kostet etwas Akku.

## Auto als Kachel

Eine [Kachel](Kacheln.md) der Art „Seite“, die eine Auto-Seite öffnet, zeigt Ladestand, Balken und Reichweite.
Ist das Auto nicht verriegelt, erscheint ein rotes, offenes Schloss.
Beim Laden ist sie in der Akzentfarbe.

![Zwei Auto-Kacheln](../img/de/panel-car-tiles.png)

<!-- next -->
---

← [Saugroboter](Saugroboter.md) · [Übersicht](README.md) · [Alarm-Seite](Alarm-Seite.md) →
<!-- /next -->
