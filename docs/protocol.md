# NSPanel UI – Protokoll-Spezifikation

Entwurf v0.1 · Stand 27.10.2026 · Arbeitskopie der Spezifikation aus dem gemeinsamen Dokument. Änderungen am Protokoll bitte hier im Repo pflegen.

## Ziel und Prinzipien

Das Panel bekommt ein einziges, generisches TFT mit wenigen Seitenvorlagen; alles, was ein Nutzer anpasst, kommt zur Laufzeit vom Adapter. Wer den Adapter installiert, flasht das TFT einmal und konfiguriert danach nur noch in der Admin-Oberfläche.

- **Panel = dumme Anzeige:** Das HMI zeichnet, was es bekommt, und meldet Berührungen. Logik, Zustände und Datenpunkte leben ausschließlich im Adapter.
- **Wenige Vorlagen, viele Inhalte:** Kachel-Grid, Liste, Großkacheln, Grundriss, Media, Screensaver, Popups. Neue Gerätetypen brauchen eine neue Kachel-Variante im Adapter, kein neues TFT.
- **Text statt Binär:** Lesbare Nachrichten, damit Fehler im MQTT-Explorer sofort sichtbar sind.
- **Versioniert von Anfang an:** Protokoll und TFT tragen Versionen, damit Updates für fremde Nutzer sauber laufen.

**Annahmen:** Firmware ist Tasmota mit einem eigenen Berry-Treiber, Transport ist MQTT, Zielhardware ist das Sonoff NSPanel EU (480 × 320, Querformat).

## Architektur

```mermaid
flowchart LR
    Admin[Admin-Oberfläche<br/>Editor, JSON, Import] -->|Konfiguration| Adapter
    Adapter[ioBroker-Adapter<br/>Logik, Seiten, Events, Grundriss-Treffer] <-->|MQTT| Broker[MQTT-Broker]
    Broker <-->|MQTT| ESP[ESP32 · Tasmota<br/>Berry-Treiber, TFT-Update]
    ESP <-->|UART| Display[Display · TFT<br/>7 Seitenvorlagen]
```

Der Adapter ist die einzige Stelle, die Datenpunkte kennt; MQTT und Berry-Treiber transportieren nur Text, das Display kennt nur Vorlagen und Slots.

## Transport und Nachrichtenformat

Jede Nachricht ist eine Textzeile `befehl~feld1~feld2~…`, eingepackt in MQTT-JSON.

| Richtung | MQTT-Topic | Payload |
| --- | --- | --- |
| Adapter → Panel | `cmnd/<panel>/NspSend` | `{"m":["pg~grid6~WOHNZIMMER~21,5°~p17","tile~0~…"]}` |
| Panel → Adapter | `tele/<panel>/RESULT` | `{"NspRecv":"btn~p17~3~tap"}` |
| Treiber-Status | `tele/<panel>/RESULT` | `{"NspDrv":{"ver":"0.1.0","tft":"0.1.0"}}` |
| Roher Nextion-Befehl | `cmnd/<panel>/Nextion` | `page 0` |
| Erreichbarkeit | `tele/<panel>/LWT` | `Online` / `Offline` |

- **Trennzeichen:** `~` zwischen Feldern, `|` zwischen Listeneinträgen innerhalb eines Feldes.
- **Escaping:** Der Adapter ersetzt `~` und `|` in Nutzertexten durch `-`.
- **Mehrere Nachrichten pro MQTT-Paket:** `m` ist eine Liste, der Treiber sendet sie nacheinander.
- **Länge:** Eine Einzelnachricht bleibt unter 512 Bytes (im Prototyp zu messen).
- **Zeichensatz:** UTF-8 im Adapter, Umwandlung in den Zeichensatz der TFT-Schriften.
- **Farben:** RGB565 als Dezimalzahl; der Adapter rechnet aus Hex um.

## UART-Rahmen (Treiber ↔ Display)

Auf der seriellen Leitung (115200 Baud, 8N1) ist jede Nachricht der reine Text, gefolgt von drei Bytes `0xFF 0xFF 0xFF`. Das ist dasselbe Ende wie bei normalen Nextion-Befehlen, deshalb kann der Treiber beides über einen Weg schicken.

- **Treiber → Display:** `pg~grid6~WOHNZIMMER~21,5°~p17` + `FF FF FF`. Das HMI läuft im Protocol-Reparse-Modus (`recmod=1`), liest den Puffer `u[]` bis zum Ende-Marker, wertet die Nachricht aus und löscht sie mit `udelete`.
- **Display → Treiber:** Das HMI sendet `prints "btn~p17~3~tap",0` und danach `printh ff ff ff`.
- **Warum das sicher ist:** UTF-8-Text enthält nie das Byte `0xFF`, also kann der Ende-Marker nicht mitten in einer Nachricht vorkommen.
- **Eigene Rückmeldungen des Displays** (z. B. `88 FF FF FF` nach dem Start, Fehlercodes) enden ebenfalls mit `FF FF FF`. Der Treiber leitet alles, was kein lesbarer Text ist, als `{"NspRaw":"88"}` weiter, damit man es beim Debuggen sieht.
- **Rohe Nextion-Befehle** (z. B. `page 0`, `recmod=1`, `dim=80`) schickt der Adapter über `cmnd/<panel>/Nextion`. Der Treiber hängt den Ende-Marker an.
- **Zeichensatz:** Die Schriften im HMI werden mit UTF-8-Kodierung erzeugt; falls das auf dem TJC-Display nicht klappt, stellt der Treiber auf ISO-8859-1 um (offener Punkt).

## Verbindungsaufbau

1. Panel startet und zeigt die fest eingebaute Startseite „Warte auf Adapter“.
2. Panel sendet `hello~<tftVersion>~<protoVersion>~<modell>~480~320`.
3. Adapter prüft die Versionen. Passt es nicht, schickt er `upd~<tftVersion>` und bietet das Update im Admin an.
4. Adapter sendet `theme~…`, dann `time~<HH:MM>~<Datum>` und die Startseite.
5. Ab jetzt sendet der Adapter alle 30 s `time~…` (zugleich Heartbeat).
6. Kommt 120 s lang nichts an, zeigt das Panel „Adapter offline“ und sendet alle 30 s erneut `hello`.

Startet nur der Adapter neu, fragt er alle Panels mit `ping` an; ein Panel antwortet mit `hello`.

## Theme und Farben

`theme~bg=2178|tile=6372|tileAlt=8518|text=63390|muted=42359|accent=64325|ok=13867|warn=65185|info=24159`

| Rolle | Verwendung | Standard (Hex) |
| --- | --- | --- |
| `bg` | Seitenhintergrund | #0F1115 |
| `tile` | Kachel, inaktiv | #1A1D23 |
| `tileAlt` | Knöpfe in Kacheln | #262A32 |
| `text` | Haupttext | #F2F3F5 |
| `muted` | Beschriftungen | #A7ADB8 |
| `accent` | aktiv, Hauptaktion | #FF6B2C |
| `ok` / `warn` / `info` | Status | #34C759 / #FFD60A / #5AC8FA |

Runde Ecken, Schriftart und Abstände stecken im TFT und sind zur Laufzeit nicht änderbar.

## Seitenvorlagen und Befehle (Adapter → Panel)

| Vorlage | Slots | Verwendung |
| --- | --- | --- |
| `grid6` | 6 Kacheln, 3 × 2 | Raum-Detail, Raum-Grid |
| `grid4` | 4 Kacheln, 2 × 2, mit Bedienknöpfen | Rollos |
| `big` | 1 Hero-Kachel + 2–3 Infokacheln + Aktionsknopf | Energie, Wallbox, Netzwerk |
| `list4` | 4 Zeilen | Abfahrten, Raum-Liste |
| `media` | feste Bedienelemente | Musik |
| `fp` | Zeichenfläche 448 × 244 | Grundriss |
| `saver` | Uhr, Wetter, 5 Vorhersagen | Screensaver |
| `pin` | Ziffernblock | PIN-Sperre |

### Seite und Kacheln

- `pg~<vorlage>~<titel>~<info rechts>~<seiteId>`
- `tile~<slot>~<art>~<farbrolle>~<icon>~<label>~<wert>~<unterzeile>` – Arten: `toggle`, `value`, `shutter`, `stepper`, `scene`, `nav`, `qr`
- `upd~<slot>~wert=22°|farbe=accent`
- `row~<i>~<art>~…`, z. B. `row~0~dep~RE 5~51333~Hauptbahnhof~Gleis 2 · 17:05~6 min~+3~0`

### Spezialbefehle

- `media~<titel>~<interpret>~<pos s>~<dauer s>~<play|pause>~<lautstärke>~<geräte>~<aktives Gerät>`
- `pop~slider~<id>~<titel>~<min>~<max>~<wert>~<einheit>`, `pop~confirm~<id>~<text>`
- `ntf~<text>~<farbrolle>~<sekunden>`
- `dim~<prozent>` setzt die Helligkeit (0-100), `sys~restart` (führt der Berry-Treiber aus)

### Screensaver

Der Adapter schickt `pg~saver~~~p3`, danach `time` und die Wetterdaten. `time` zeichnet das HMI nur, solange der Screensaver aktiv ist, deshalb muss es nach dem `pg` kommen.

- `wx~<symbol>~<temperatur>~<text>~<gefühlt>~<wind>` Wetter jetzt (gefühlt und Wind sind leer, wenn kein Datenpunkt da ist).
- `time~<HH:MM>~<kurzes Datum>~<langes Datum>` Uhr; der Screensaver zeigt das lange Datum (MITTWOCH 28.10.).
- `fc~<spalte>~<tag>~<symbol>~<max° / min°>` ein Vorhersagetag (Spalte 0 bis 4, Spalte 0 = heute).
- Symbol-Nummer = Bild-ID im HMI: 0 Sonne, 1 Mond, 2 teils bewölkt, 3 Wolke, 4 Nebel, 5 Regen, 6 Schnee, 7 Gewitter. Kleine Symbole folgen ab Bild-ID 8, dunkle (für die orange Kachel „Heute“) ab 16, jeweils in gleicher Reihenfolge.
- Das Wetter kommt aus frei wählbaren Datenpunkten (Admin), der Adapter ordnet Icon-Namen (`clear-day`, `light-rain`, …) den Symbolen zu.
- Jede Berührung (der ganzseitige Hotspot sendet `xy~p3~…`, auch `wake` wird verstanden) beendet den Screensaver; der Adapter zeigt den Grundriss und stellt die Helligkeit zurück.

### Grundriss

Mehrere Etagen, jeweils eine Zeichenfläche (448 × 244 ab x 16, y 64). Der Adapter sendet immer nur die Räume der gezeigten Etage.

- `fp~hdr~<titel>~<etagen, mit | getrennt>~<aktive>` Kopfzeile: Titel, Etagen-Reiter (bis 3) und Legende.
- `fp~clr` leert die Zeichenfläche.
- `fp~r~<x>~<y>~<b>~<h>~<füllung>~<rand>~<name>~<temperatur>~<licht>~<fenster>~` zeichnet ein Rechteck eines Raums. Name, Temperatur und die Punkte stehen nur beim ersten Rechteck eines Raums. Licht an = braune Füllung, oranger Rand und oranger Punkt, Fenster offen = blauer Punkt. Die Temperatur fehlt bei kleinen Räumen (unter 72 × 64).
- `fp~b~<x>~<y>~<b>~<h>~<füllung>` Streifen, der die Naht zwischen zwei Rechtecken eines Raums verdeckt (L-Form).
- `fp~done` schließt ab.

Berührungen auf der ganzen Seite kommen als `xy~p2~<x>~<y>` relativ zur Zeichenfläche. Die Kopfzeile liegt darüber, ihre y-Werte sind also negativ: Antippen eines Reiters wechselt die Etage, Antippen des Titels (links) wechselt die Seite.

Kacheln der Kachel-Seite: ein ungenutzter Platz wird mit `tile~<slot>~off~tile~0~~~` unsichtbar gemacht.

### PIN-geschützte Seiten

Die PIN liegt nur als Hash im Adapter. Die Ziffern laufen im Klartext über MQTT: Schutz vor Kindern und Gästen, nicht vor Mitlesern im Netzwerk.

1. Geschützte Seite angetippt → Adapter schickt `pg~pin~SERVICE~~p40`.
2. HMI sammelt bis zu 8 Ziffern und sendet bei OK `pin~p40~<ziffern>`.
3. Richtig → eigentliche Seite, entsperrt bis „Sperren“ oder 120 s Inaktivität.
4. Falsch → `ntf~PIN falsch~warn~3`; nach 3 Fehlversuchen 5 Minuten Sperre.

## Events (Panel → Adapter)

| Event | Wann |
| --- | --- |
| `btn~<seiteId>~<slot>~<aktion>` | Kachel oder Knopf in einer Kachel |
| `row~<seiteId>~<i>~<aktion>` | Listenzeile |
| `xy~<seiteId>~<x>~<y>` | Tipp auf die Grundriss-Fläche |
| `sld~<id>~<wert>` | Slider losgelassen |
| `ok~<id>~<ja/nein>` | Rückfrage beantwortet |
| `pin~<seiteId>~<ziffern>` | PIN bestätigt |
| `nav~<back/prev/next/home>` | Navigation |
| `media~<prev/play/next/vol+/vol-/dev>~<wert>` | Media-Seite |
| `wake` | Screensaver berührt (in der Praxis kommt `xy~p3~x~y`) |
| `hello~…` | Start |

Aktionen: `tap`, `long` (ab 600 ms), `up`, `stop`, `down`, `minus`, `plus`.

## Versionierung

- Protokoll `major.minor`: neue Befehle/Felder am Ende → `minor`; geänderte Bedeutung → `major` + TFT-Update.
- TFT-Version steht im `hello`, Treiber-Version im `NspDrv`.

## Lizenzen

Kein Code und keine HMI-Datei aus joBr99/nspanel-lovelace-ui (GPL-3.0) übernehmen (Clean Room). Material Design Icons: Apache 2.0, Lizenztext beilegen, keine Marken-Icons. Schriften: Lizenz vor Release bestätigen.
