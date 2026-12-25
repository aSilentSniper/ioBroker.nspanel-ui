# NSPanel UI: Anleitung auf Deutsch

[English version](../../README.md)

NSPanel UI macht das Sonoff NSPanel (EU-Version) zu einer frei gestaltbaren Bedienoberfläche für ioBroker: Grundriss
mit Kacheln, Raumseiten, Rollos, Thermostat, Energie mit PV, Speicher und Wallbox, Müll, Abfahrten, Musik, Gäste-WLAN, Alarm,
Diagramme, Schaltzeiten, Meldungen und ein Bildschirmschoner mit Wetter. Alles wird im Admin eingestellt, Datenpunkte
sind frei wählbar. Mehrere Panels laufen in einer Instanz. Display-Software, Treiber und Tasmota lassen sich aus dem
Admin aktualisieren. Zu Weihnachten und Silvester schmückt sich das Panel, an Neujahr gibt es ein Feuerwerk
(abschaltbar unter **Anzeige → Jahreszeiten**).

## Einrichtung

Lief auf dem Panel schon etwas anderes? Dann zuerst [Umstieg](#umstieg) lesen.

### Was du brauchst

- Ein Sonoff NSPanel, **EU-Version** (Querformat, 480 × 320). Die US-Version wird nicht unterstützt.
- ioBroker mit einem MQTT-Broker, z. B. dem Adapter `mqtt` im Modus Server/Broker.
- Für das erste Flashen von Tasmota: einen USB-Seriell-Adapter (3,3 V).

### 1. Tasmota flashen

Panel öffnen und Tasmota für ESP32 (`tasmota32.bin`) mit dem Seriell-Adapter flashen, wie in der
[Tasmota-Anleitung zum NSPanel](https://templates.blakadder.com/sonoff_NSPanel.html) beschrieben. Die NSPanel-Vorlage von
dort übernehmen.

Den Treiber `nspanel.be` aus dieser Anleitung **nicht** installieren. Dieser Adapter bringt einen eigenen mit.

### 2. Tasmota mit dem Broker verbinden

In Tasmota unter *Einstellungen → MQTT*: Adresse und Port des Brokers, Benutzer, Passwort und ein **Topic**, das je
Panel eindeutig ist, z. B. `nspanel_flur`. Das **Full Topic** muss `%prefix%/%topic%/` lauten (Standard von Tasmota).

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

## Umstieg

### Von nspanel-lovelace-ui

Tasmota ist schon auf dem Panel, es muss nichts gelötet oder seriell geflasht werden. Seiten und Einstellungen lassen
sich **nicht** übernehmen, du legst sie im Admin neu an.

1. **Altes ausschalten:** In ioBroker das Skript `NsPanelTs` dieses Panels stoppen, beim Adapter
   `nspanel-lovelace-ui` das Panel dort herausnehmen oder die Instanz stoppen. Sonst senden beide an dasselbe Panel.
   Das Skript erst löschen, wenn alles läuft.
2. **Tasmota zurückstellen:** Die Anleitungen von nspanel-lovelace-ui ändern das Full Topic auf
   `SmartHome/%topic%/%prefix%/`. Damit meldet sich das Panel hier nie. In der Tasmota-Konsole eingeben:
   ```
   Backlog Rule2 0; FullTopic %prefix%/%topic%/
   ```
   `Rule2 0` schaltet die alte Regel für die beiden Tasten ab. Hast du dort eine eigene Regel, lass diesen Teil weg.
3. **Alten Treiber ersetzen:** Unter *Werkzeuge → Dateisystem verwalten* die Datei `autoexec.be` öffnen, den **ganzen**
   Inhalt löschen (das ist der alte Treiber) und nur diese Zeile speichern:
   ```
   load("nspanel-ui.be")
   ```
   Gibt es eine Datei `autoexec.bec`, diese löschen.
4. **Im Adapter unter Verbindung:** Den Broker wählen, mit dem Tasmota schon verbunden ist (siehe
   [Schritt 3](#3-adapter-verbinden)), und speichern.
5. **Im Adapter unter Panels:**
   - **Name:** frei wählbar, z. B. `Flur`.
   - **Panel-Topic:** genau das Topic aus Tasmota (Konsole: `Topic`), z. B. `NSPanel_1`. Nur dieses Wort, ohne
     `mqtt.0`, `SmartHome`, `cmnd` oder `tele`.
   - Alles andere kann vorerst so bleiben. **Speichern.**
   - Unter *Status und Update* steht nach etwa einer Minute *online*.
6. **Treiber:** Dort beim *Treiber* auf den Knopf drücken. Das Panel startet neu, danach steht dort die Version.
7. **Display-Software:** Auf den Knopf drücken und etwa 5 Minuten warten, das Panel nicht vom Strom trennen. Sie
   überschreibt die alte Oberfläche.

**Zurück zu nspanel-lovelace-ui:** Dieses Panel im Adapter löschen oder die Instanz stoppen, dann Treiber, Full Topic und
Display-Software nach der [Anleitung von nspanel-lovelace-ui](https://github.com/joBr99/nspanel-lovelace-ui) wieder einrichten.

### Von der Original-Firmware (Sonoff)

- Tasmota ersetzt die Sonoff-Firmware. Das Panel verschwindet aus der **eWeLink-App**, Szenen und Zeitpläne von dort
  gibt es danach nicht mehr. Notiere dir vorher, was du brauchst.
- **Sicherung:** Willst du später zurück können, lies vor dem Flashen den Speicher des ESP32 mit dem Seriell-Adapter
  aus ([esptool](https://docs.espressif.com/projects/esptool/en/latest/esp32/esptool/basic-commands.html)) und hebe die Datei auf:
  ```
  esptool --port COM3 read-flash 0 ALL nspanel-original.bin
  ```
  `COM3` durch deinen Anschluss ersetzen. Die Datei enthält dein WLAN-Passwort, also nicht weitergeben.
- Die Sicherung enthält **nicht** die Oberfläche im Display. Die überschreibt Schritt 6, auslesen lässt sie sich nicht.
- Dann weiter mit der [Einrichtung](#1-tasmota-flashen) ab Schritt 1.

Im Adapter stellst du unter **Panels** nur zwei Dinge ein: einen **Namen** und das **Panel-Topic** aus Tasmota
(Schritt 2). Danach speichern, dann Treiber und Display-Software aufspielen. Die Liste auf dieser Seite zeigt immer den
nächsten Schritt.

## Fehlersuche

| Problem | Prüfen |
| --- | --- |
| Panel meldet sich nicht | Gleiches Topic in Tasmota (Konsole: `Topic`) und im Adapter? Full Topic (Konsole: `FullTopic`) auf `%prefix%/%topic%/`? Tasmota mit demselben Broker verbunden? |
| Update startet nicht | Port 8099 (Einstellung *Port* unter Verbindung) in der Firewall offen? Unter Docker die *Adresse des ioBroker-Servers* setzen. |
| Panel bleibt auf der Warteseite | Treiber geladen? Tasmota-Konsole: `NspInfo`. |
| Vom Display kommt nichts an | `PIN_RX` und `PIN_TX` oben in `nspanel-ui.be` tauschen. |

