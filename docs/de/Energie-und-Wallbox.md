<!-- nav -->
[Übersicht](README.md) › [Seitenarten](README.md#seitenarten) › **Energie und Wallbox** · [English](../en/Energy-and-wallbox.md)
<!-- /nav -->

# Energie und Wallbox

<!-- toc -->
**Auf dieser Seite:** [Vier Darstellungen](#vier-darstellungen) · [Einstellen](#einstellen) · [Wallbox](#wallbox)
<!-- /toc -->

Sonne, Speicher, Netz, Haus und Auto auf einer Seite. Nichts davon ist Pflicht: Was keinen Datenpunkt hat, fehlt am Panel.

## Vier Darstellungen

| Haus | Energiefluss |
| --- | --- |
| ![Gezeichnetes Haus](../img/de/panel-energy-house.png) | ![Energiefluss](../img/de/panel-energy-flow.png) |

| Kacheln mit Tagesverlauf | Netz und Phasen |
| --- | --- |
| ![Kacheln](../img/de/panel-energy-tiles.png) | ![Netz und Phasen](../img/de/panel-energy-grid.png) |

So sieht der Energiefluss nur mit Sonne und Netz aus:

![Energiefluss ohne Speicher und Auto](../img/de/panel-detail-energy-small.png)

## Einstellen

![Energieseite im Admin](../img/de/admin-energy.png)

Rechts die Darstellung wählen, dann in der Vorschau ein Gerät anklicken und darunter seine Datenpunkte eintragen.

| Gerät | Datenpunkte |
| --- | --- |
| Sonne | Leistung der PV-Anlage, heute erzeugt |
| Speicher | Leistung, Ladestand in % |
| Netz | Leistung am Netzanschluss, heute eingespeist |
| Haus | Verbrauch, heute verbraucht |
| Auto | Leistung, heute geladen, oder die Werte einer Wallbox-Seite |

- **Einheit der Leistungen:** W oder kW, für alle Datenpunkte der Seite.
- **Positiver Wert heißt:** Bezug oder Einspeisung, laden oder liefern. Unter dem Feld steht, was der Wert gerade
  bedeutet. So siehst du sofort, ob es stimmt.
- **Verbrauch des Hauses:** Bleibt er leer, wird er aus den anderen Geräten berechnet. Misst dein Zähler das Auto mit,
  schalte **Verbrauch enthält das Auto** ein.
- **Tagesverlauf** (nur „Kacheln mit Tagesverlauf“): Für die Kurve muss die Leistung in `history`, `influxdb` oder `sql` aufgezeichnet werden.
- **Kosten** (nur „Netz und Phasen“): eigener Datenpunkt oder Preis je kWh. Die Schrift am Panel hat kein Euro-Zeichen, deshalb „EUR“.
- **Phasen** (nur „Netz und Phasen“): bis zu drei, mit einstellbarer Leistung für einen vollen Balken.
- **Striche bewegen** (nur „Haus“ und „Energiefluss“): ausschalten, falls das Panel dabei ruckelt.
- **Antippen öffnet:** jedes Gerät kann eine andere Seite öffnen.

## Wallbox

| Mit allen Werten | Nur Leistung, kein Auto |
| --- | --- |
| ![Wallbox beim Laden](../img/de/panel-wallbox.png) | ![Wallbox ohne Auto](../img/de/panel-detail-wallbox.png) |

Die große Kachel zeigt den Zustand: LÄDT, BEREIT, PAUSIERT, FREIGABE FEHLT, FEHLER oder NICHT VERBUNDEN. Pausiert,
Freigabe und Fehler gibt es nur mit einem Ladestatus, der sie meldet.

| Feld | Bedeutung |
| --- | --- |
| Ladeleistung | in W oder kW |
| Ladestatus | Zahl oder Buchstabe. Vorlagen: Weidmüller AC SMART, A bis F (IEC 61851), eigene Werte |
| Auto verbunden, Lädt | true/false, falls es keinen Ladestatus gibt. Ohne „Lädt“ gilt über 100 W als laden |
| Geladene Energie | in kWh, Wh oder mWh |
| Dauer | in Minuten oder Sekunden |
| Laden erlauben | Datenpunkt für den Knopf: true/false oder eine Zahl, 0 stoppt |

<!-- next -->
---

← [Abfahrten](Abfahrten.md) · [Übersicht](README.md) · [Rollos und Leinwand](Rollos-und-Leinwand.md) →
<!-- /next -->
