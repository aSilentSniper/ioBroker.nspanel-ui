<!-- nav -->
[Übersicht](README.md) › [Erste Schritte](README.md#erste-schritte) › **Einrichtung** · [English](../en/Setup.md)
<!-- /nav -->

# Einrichtung

<!-- toc -->
**Auf dieser Seite:** [Was du brauchst](#was-du-brauchst) · [1. Tasmota flashen](#1-tasmota-flashen) · [2. Tasmota mit dem Broker verbinden](#2-tasmota-mit-dem-broker-verbinden) · [3. Adapter verbinden](#3-adapter-verbinden) · [4. Panel eintragen](#4-panel-eintragen) · [5. Treiber aufspielen](#5-treiber-aufspielen) · [6. Display-Software aufspielen](#6-display-software-aufspielen) · [7. Gestalten](#7-gestalten)
<!-- /toc -->

Lief auf dem Panel schon etwas anderes? Dann zuerst [Umstieg](Umstieg.md) lesen.

## Was du brauchst

- Ein Sonoff NSPanel, **EU-Version** (Querformat, 480 × 320). Die US-Version wird nicht unterstützt.
- ioBroker mit einem MQTT-Broker, z. B. dem Adapter `mqtt` im Modus Server/Broker.
- Für das erste Flashen von Tasmota: einen USB-Seriell-Adapter (3,3 V).

## 1. Tasmota flashen

Panel öffnen und Tasmota für ESP32 (`tasmota32.bin`) mit dem Seriell-Adapter flashen, wie in der
[Tasmota-Anleitung zum NSPanel](https://templates.blakadder.com/sonoff_NSPanel.html) beschrieben. Die NSPanel-Vorlage von
dort übernehmen.

Den Treiber `nspanel.be` aus dieser Anleitung **nicht** installieren. Dieser Adapter bringt einen eigenen mit.

## 2. Tasmota mit dem Broker verbinden

In Tasmota unter *Einstellungen → MQTT*: Adresse und Port des Brokers, Benutzer, Passwort und ein **Topic**, das je
Panel eindeutig ist, z. B. `nspanel_flur`. Das **Full Topic** muss `%prefix%/%topic%/` lauten (Standard von Tasmota).

## 3. Adapter verbinden

Eine Instanz des Adapters anlegen. Unter **Verbindung** den Broker wählen:

- **ioBroker-MQTT-Adapter:** dessen Instanz wählen (z. B. `mqtt.0`). Adresse, Port und Benutzer kommen von dort. Hat
  die Instanz eine Anmeldung, hier zusätzlich ihr Passwort eintragen: ioBroker gibt das Passwort eines Adapters keinem
  anderen heraus.
- **Externer Broker:** URL (z. B. `mqtt://192.168.1.10:1883`), Benutzer und Passwort eintragen.

Dann speichern. Die Checkliste dort zeigt, was noch fehlt.

![Verbindung im Admin](../img/de/admin-connection.png)

## 4. Panel eintragen

Unter **Panels** das Tasmota-Topic aus Schritt 2 eintragen. Mehrere Panels: `＋ Panel`, eines je Topic. Die Checkliste
zeigt „Panel … meldet sich“, sobald das Panel erreichbar ist.

## 5. Treiber aufspielen

1. In Tasmota unter *Werkzeuge → Dateisystem verwalten* die Datei `autoexec.be` anlegen (oder ergänzen) mit der Zeile:
   ```
   load("nspanel-ui.be")
   ```
2. Im Adapter unter **Panels** beim *Treiber* auf *Aktualisieren* drücken. Das Panel holt `nspanel-ui.be` vom Adapter
   und startet neu.

Klappt das nicht: [`berry/nspanel-ui.be`](../../berry/nspanel-ui.be) selbst unter *Dateisystem verwalten* hochladen und
Tasmota neu starten.

## 6. Display-Software aufspielen

Unter **Panels** bei der *Display-Software* auf *Aktualisieren* drücken. Das dauert etwa 5 Minuten, das Panel solange
nicht vom Strom trennen. Danach zeigt das Panel seine Startseite.

## 7. Gestalten

1. [Grundriss](Grundriss.md) zeichnen: eine Kachel je Raum.
2. [Kacheln](Kacheln.md) auf die Raumseiten legen.
3. [Seiten](Seiten.md) wie Müll, Energie oder Musik hinzufügen.
4. Unter [Anzeige](Anzeige.md) eine PIN setzen: Ohne PIN bleiben Service-Seite, Schloss und Alarm gesperrt.

Klappt etwas nicht, hilft die [Fehlersuche](Fehlersuche.md).

<!-- next -->
---

[Übersicht](README.md) · [Umstieg](Umstieg.md) →
<!-- /next -->
