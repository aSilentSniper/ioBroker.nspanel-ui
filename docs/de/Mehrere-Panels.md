<!-- nav -->
[Übersicht](README.md) › [Technik](README.md#technik) › **Mehrere Panels** · [English](../en/Several-panels.md)
<!-- /nav -->

# Mehrere Panels

<!-- toc -->
**Auf dieser Seite:** [Panel hinzufügen](#panel-hinzufügen) · [Gemeinsam oder eigen](#gemeinsam-oder-eigen) · [Einstellungen je Panel](#einstellungen-je-panel) · [Touch messen](#touch-messen)
<!-- /toc -->

Eine Instanz steuert beliebig viele Panels, alle über denselben Broker.

![Panels im Admin](../img/de/admin-panels.png)

## Panel hinzufügen

- **＋ Panel** legt ein leeres an, **＋ Kopie** übernimmt die Einstellungen eines vorhandenen.
- Jedes Panel braucht in Tasmota ein eigenes Topic.
- Treiber und Display-Software spielst du je Panel auf, siehe [Einrichtung](Einrichtung.md#5-treiber-aufspielen).

## Gemeinsam oder eigen

Grundriss, Seiten, Anzeige und Wetter gelten zuerst für alle Panels. Oben in jedem Bereich schaltest du von **Gemeinsam**
auf **Nur für „…“** um, dann bekommt dieses Panel dort eigene Einstellungen. Zurück auf Gemeinsam verwirft sie.

PIN, Sprache und Jahreszeiten gelten immer für alle.

## Einstellungen je Panel

| Feld | Bedeutung |
| --- | --- |
| Name | frei wählbar |
| Panel-Topic | das Topic aus Tasmota |
| Startseite | Grundriss, Menü oder eine Seite |
| Temperatur-Korrektur | der Fühler sitzt hinter dem Display und misst zu viel, z. B. `-2` |
| Touch-Ausgleich X und Y | falls Tipps daneben landen |

## Touch messen

Trifft das Panel nicht dort, wo du tippst: Unter *Status und Update* auf **Touch messen** drücken und am Panel fünf Kreuze
antippen. Danach zeigt es den Ausgleich, den du hier einträgst.

<!-- next -->
---

← [Service-Seite](Service-Seite.md) · [Übersicht](README.md) · [Tasten und Relais](Tasten-und-Relais.md) →
<!-- /next -->
