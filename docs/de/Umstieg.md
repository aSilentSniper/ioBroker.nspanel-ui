<!-- nav -->
[Übersicht](README.md) › [Erste Schritte](README.md#erste-schritte) › **Umstieg** · [English](../en/Migration.md)
<!-- /nav -->

# Umstieg

## Von nspanel-lovelace-ui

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
   [Schritt 3](Einrichtung.md#3-adapter-verbinden)), und speichern.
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

## Von der Original-Firmware (Sonoff)

- Tasmota ersetzt die Sonoff-Firmware. Das Panel verschwindet aus der **eWeLink-App**, Szenen und Zeitpläne von dort
  gibt es danach nicht mehr. Notiere dir vorher, was du brauchst.
- **Sicherung:** Willst du später zurück können, lies vor dem Flashen den Speicher des ESP32 mit dem Seriell-Adapter
  aus ([esptool](https://docs.espressif.com/projects/esptool/en/latest/esp32/esptool/basic-commands.html)) und hebe die Datei auf:
  ```
  esptool --port COM3 read-flash 0 ALL nspanel-original.bin
  ```
  `COM3` durch deinen Anschluss ersetzen. Die Datei enthält dein WLAN-Passwort, also nicht weitergeben.
- Die Sicherung enthält **nicht** die Oberfläche im Display. Die überschreibt Schritt 6 der Einrichtung, auslesen lässt sie sich nicht.
- Dann weiter mit der [Einrichtung](Einrichtung.md#1-tasmota-flashen) ab Schritt 1.

Im Adapter stellst du unter **Panels** nur zwei Dinge ein: einen **Namen** und das **Panel-Topic** aus Tasmota
(Schritt 2). Danach speichern, dann Treiber und Display-Software aufspielen. Die Liste auf dieser Seite zeigt immer den
nächsten Schritt.

<!-- next -->
---

← [Einrichtung](Einrichtung.md) · [Übersicht](README.md) · [Bedienung am Panel](Bedienung.md) →
<!-- /next -->
