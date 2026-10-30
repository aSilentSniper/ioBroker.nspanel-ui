# Serial-Bridge: Nextion-Simulator ohne Hardware

Der Debug-Simulator des Nextion Editors zeigt unser HMI am PC an. Diese Bridge verbindet ihn über ein
virtuelles COM-Port-Paar mit MQTT, und zwar mit denselben Topics wie der Berry-Treiber auf dem echten
Panel. Für den Adapter ist der Simulator damit nicht von einem NSPanel zu unterscheiden.

```
Nextion Editor (Debug)  ⇄  COM10 ═══ com0com ═══ COM11  ⇄  bridge.mjs  ⇄  MQTT-Broker  ⇄  Adapter
```

## Einmalige Einrichtung (Windows)

1. **com0com installieren.** Die signierte Version 2.2.2.0 von SourceForge nehmen
   (`com0com-2.2.2.0-x64-fre-signed`); neuere Windows-Versionen laden unsignierte Treiber nicht.
2. **Port-Paar anlegen.** „Setup for com0com“ öffnen, das Paar auf `COM10` und `COM11` umbenennen und
   bei beiden „use Ports class“ anhaken. Manche Programme, auch der Nextion Editor, zeigen nur Ports
   mit einem `COMx`-Namen an.
3. **Nextion Editor installieren** (nextion.tech).
4. **MQTT-Broker bereitstellen.** Am einfachsten der Broker, den dein ioBroker schon nutzt, oder
   Mosquitto auf dem PC.
5. **Bridge installieren:** in diesem Ordner `npm install`.

## Starten

```powershell
cd tools\serial-bridge
node bridge.mjs --list                                   # zeigt die COM-Ports
node bridge.mjs --port COM11 --mqtt mqtt://192.168.1.10:1883 --panel nspanel_dev
```

Optionen: `--user` / `--pass` für den Broker, `--baud` (Standard 115200), `--encoding latin1` für unsere
HMI-Schriften (iso-8859-1), sonst fehlen die Umlaute.

Neben einem echten Panel braucht die Bridge ein eigenes Topic, z. B. `--panel nspanel_sim`, und im Admin
unter **Panels** einen eigenen Eintrag mit diesem Topic.

Dann im Nextion Editor das HMI öffnen, **Debug** klicken, unten links von „Keyboard Input“ auf
**„User MCU Input“** umstellen, `COM10` und 115200 Baud wählen und **Start** drücken.

## Was über MQTT läuft

| Topic | Richtung | Inhalt |
| --- | --- | --- |
| `cmnd/nspanel_dev/NspSend` | an das Display | `{"m":["pg~grid6~…","tile~0~…"]}` oder ein einzelner Text |
| `cmnd/nspanel_dev/Nextion` | an das Display | rohe Nextion-Befehle, einer pro Zeile, z. B. `page 0` |
| `tele/nspanel_dev/RESULT` | vom Display | `{"NspRecv":"btn~p17~1~up"}`, Rückmeldungen als `{"NspRaw":"88"}`, beim Start `{"NspDrv":…}` |
| `tele/nspanel_dev/LWT` | Status | `Online` / `Offline` |

Zum schnellen Testen ohne Adapter reicht der MQTT Explorer: eine Nachricht auf `cmnd/nspanel_dev/Nextion`
mit `page 1` muss im Simulator die Seite wechseln.

## Grenzen

- Kein Temperatursensor, keine Hardware-Tasten, keine Relais.
- Keine IP-Adresse im Admin und kein Update aus dem Admin: Der Simulator lädt die HMI direkt aus dem Editor.
- Der Simulator ist langsamer als das echte Display; Zeitmessungen (z. B. Grundriss-Aufbau) nur am Panel.
- Offen: ob der Simulator den Protocol-Reparse-Modus genauso behandelt wie das TJC-Display. Das prüfen
  wir mit dem ersten Durchstich-HMI.

## Tests

`npm test` prüft Rahmen-Kodierung und den Weg MQTT ⇄ Port mit einem Test-Broker und einem simulierten Port.
