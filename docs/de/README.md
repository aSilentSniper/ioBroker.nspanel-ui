# NSPanel UI: Anleitung auf Deutsch

[English version](../../README.md)

NSPanel UI macht das Sonoff NSPanel (EU-Version) zu einer frei gestaltbaren Bedienoberfläche für ioBroker: Grundriss
mit Kacheln, Raumseiten, Rollos, Thermostat, Energie und Wallbox, Müll, Abfahrten, Musik, Gäste-WLAN, Alarm,
Diagramme, Schaltzeiten, Meldungen und ein Bildschirmschoner mit Wetter. Alles wird im Admin eingestellt, Datenpunkte
sind frei wählbar. Mehrere Panels laufen in einer Instanz. Display-Software, Treiber und Tasmota lassen sich aus dem
Admin aktualisieren. Zu Weihnachten und Silvester schmückt sich das Panel, an Neujahr gibt es ein Feuerwerk
(abschaltbar unter **Anzeige → Jahreszeiten**).

## Einrichtung

### Was du brauchst

- Ein Sonoff NSPanel, **EU-Version** (Querformat, 480 × 320). Die US-Version wird nicht unterstützt.
- ioBroker mit einem MQTT-Broker, z. B. dem Adapter `mqtt` im Modus Server/Broker.
- Für das erste Flashen von Tasmota: einen USB-Seriell-Adapter (3,3 V).

### 1. Tasmota flashen

Panel öffnen und Tasmota für ESP32 (`tasmota32.bin`) mit dem Seriell-Adapter flashen, wie in der
[Tasmota-Anleitung zum NSPanel](https://tasmota.github.io/docs/NSPanel/) beschrieben. Die NSPanel-Vorlage aus der
[Vorlagenliste](https://templates.blakadder.com/sonoff_NSPanel.html) übernehmen.

Den Treiber `nspanel.be` aus der Tasmota-Anleitung **nicht** installieren. Dieser Adapter bringt einen eigenen mit.

### 2. Tasmota mit dem Broker verbinden

In Tasmota unter *Einstellungen → MQTT*: Adresse und Port des Brokers, Benutzer, Passwort und ein **Topic**, das je
Panel eindeutig ist, z. B. `nspanel_flur`.

### 3. Adapter verbinden

Eine Instanz des Adapters anlegen. Unter **Verbindung** den Broker wählen:

- **ioBroker-MQTT-Adapter:** dessen Instanz wählen (z. B. `mqtt.0`). Adresse, Port und Benutzer kommen von dort. Hat
  die Instanz eine Anmeldung, hier zusätzlich ihr Passwort eintragen: ioBroker gibt das Passwort eines Adapters keinem
  anderen heraus.
- **Externer Broker:** URL (z. B. `mqtt://192.168.1.10:1883`), Benutzer und Passwort eintragen.

Dann speichern. Die Checkliste dort zeigt, was noch fehlt.

### 4. Panel eintragen

Unter **Panels** das Tasmota-Topic aus Schritt 2 eintragen. Mehrere Panels: `＋ Panel`, eines je Topic. Die Checkliste
zeigt „Panel … meldet sich“, sobald das Panel erreichbar ist.

### 5. Treiber aufspielen

1. In Tasmota unter *Werkzeuge → Dateisystem verwalten* die Datei `autoexec.be` anlegen (oder ergänzen) mit der Zeile:
   ```
   load("nspanel-ui.be")
   ```
2. Im Adapter unter **Panels** beim *Treiber* auf *Aktualisieren* drücken. Das Panel holt `nspanel-ui.be` vom Adapter
   und startet neu.

Klappt das nicht: [`berry/nspanel-ui.be`](../../berry/nspanel-ui.be) selbst unter *Dateisystem verwalten* hochladen und
Tasmota neu starten.

### 6. Display-Software aufspielen

Unter **Panels** bei der *Display-Software* auf *Aktualisieren* drücken. Das dauert etwa 5 Minuten, das Panel solange
nicht vom Strom trennen. Danach zeigt das Panel seine Startseite.

### 7. Gestalten

Grundriss, Seiten und Anzeige stellst du im Admin ein. Unter **Anzeige** eine PIN setzen: Ohne PIN bleiben
Service-Seite, Schloss und Alarm gesperrt.

### Fehlersuche

| Problem | Prüfen |
| --- | --- |
| Panel meldet sich nicht | Gleiches Topic in Tasmota (Konsole: `Topic`) und im Adapter? Tasmota mit demselben Broker verbunden? |
| Update startet nicht | Port 8099 (Einstellung *Port* unter Verbindung) in der Firewall offen? Unter Docker die *Adresse des ioBroker-Servers* setzen. |
| Panel bleibt auf der Warteseite | Treiber geladen? Tasmota-Konsole: `NspInfo`. |
| Vom Display kommt nichts an | `PIN_RX` und `PIN_TX` oben in `nspanel-ui.be` tauschen. |

