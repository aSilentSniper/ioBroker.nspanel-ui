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
| Adapter → Panel | `cmnd/<panel>/NspSend` | `{"m":["pg~fp~HAUS~~p2","fp~hdr~…"]}` |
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

- **Treiber → Display:** `pg~fp~HAUS~~p2` + `FF FF FF`. Das HMI läuft im Protocol-Reparse-Modus (`recmod=1`), liest den Puffer `u[]` bis zum Ende-Marker, wertet die Nachricht aus und löscht sie mit `udelete`.
- **Display → Treiber:** Das HMI sendet `prints "btn~p17~3~tap",0` und danach `printh ff ff ff`.
- **Warum das sicher ist:** UTF-8-Text enthält nie das Byte `0xFF`, also kann der Ende-Marker nicht mitten in einer Nachricht vorkommen.
- **Eigene Rückmeldungen des Displays** (z. B. `88 FF FF FF` nach dem Start, Fehlercodes) enden ebenfalls mit `FF FF FF`. Der Treiber leitet alles, was kein lesbarer Text ist, als `{"NspRaw":"88"}` weiter, damit man es beim Debuggen sieht.
- **Rohe Nextion-Befehle** (z. B. `page 0`, `recmod=1`, `dim=80`) schickt der Adapter über `cmnd/<panel>/Nextion`. Der Treiber hängt den Ende-Marker an.
- **Zeichensatz:** Die HMI-Schriften sind ISO-8859-1 (Latin-1). Der Treiber wandelt jeden Text vor dem Senden von UTF-8 nach Latin-1 um (ä, ö, ü, ß, ° usw.); Zeichen außerhalb von Latin-1 (z. B. ✓, €) werden zu `?`.

## Verbindungsaufbau

1. Panel startet und zeigt die fest eingebaute Startseite „Warte auf Adapter“.
2. Panel sendet `hello~<tftVersion>~<protoVersion>~<modell>~480~320`.
3. Adapter prüft die Versionen. Passt es nicht, schickt er `upd~<tftVersion>` und bietet das Update im Admin an.
4. Adapter sendet `theme~…`, dann `time~<HH:MM>~<Datum>` und die Startseite.
5. Ab jetzt sendet der Adapter alle 30 s `time~…` (zugleich Heartbeat).
6. Kommt 60 s lang nichts an (der Adapter sendet alle 30 s die Uhrzeit), zeigt das Panel „Adapter nicht erreichbar“ und sendet alle 5 s `hello`. Sobald der Adapter wieder da ist und die Seite schickt, verschwindet die Meldung.

Startet nur der Adapter neu, fragt er alle Panels mit `ping` an; ein Panel antwortet mit `hello`.

## Zuverlässigkeit

- Adapter: Nachrichten gehen gebündelt mit mindestens 100 ms Abstand raus, höchstens 900 Byte je MQTT-Nachricht. Der ioBroker-Broker liest beim Weiterleiten den aktuellen Wert eines Datenpunkts und würde von zwei schnellen Nachrichten die erste verlieren.
- Treiber: Die nächste Nachricht geht erst nach der Quittung `k` des Displays raus.
- Panel: `bad~<befehl>` meldet eine unbekannte, also unterwegs beschädigte Nachricht. Der Adapter zeichnet die Seite neu und schreibt eine Warnung ins Log. Ausnahme ist `connect`, damit fragt der Treiber das Modell ab.

## Theme und Farben

`theme~<akzent>~<aufAkzent>`: Akzentfarbe und die Farbe von Text und Symbolen darauf, beide als RGB565, z. B. `theme~64325~4226`. Die Akzentfarbe ist im Admin wählbar, `aufAkzent` berechnet der Adapter aus der Helligkeit (dunkel auf hellen, hell auf dunklen Farben). Die übrigen Farben stehen fest im HMI (`Program.s` des Nextion-Projekts):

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
| `grid4` | 4 Kacheln, 2 × 2, mit Bedienknöpfen | Rollos |
| `big` | 1 Hero-Kachel + 2–3 Infokacheln + Aktionsknopf | Energie, Wallbox, Netzwerk |
| `list4` | 4 Zeilen | Abfahrten, Raum-Liste |
| `media` | feste Bedienelemente | Musik |
| `fp` | Zeichenfläche 448 × 244 | Grundriss |
| `saver` | Uhr, Wetter, 5 Vorhersagen | Screensaver |
| `pin` | Ziffernblock | PIN-Sperre |

### Seite und Kacheln

- `pg~<vorlage>~<titel>~<info rechts>~<seiteId>`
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

### Jahreszeiten (Display-Software 0.8.0, Treiber 0.1.8)

- `cmnd/<panel>/NspSeason <nummer>`: Der Adapter nennt dem Treiber den Anlass (0 keiner, 1 Weihnachten, 2 Silvester), bei jeder Verbindung, bei einem neuen Treiber und wenn er wechselt. Der Treiber speichert ihn in Tasmota (`persist`), denn das Display hat weder Uhr noch EEPROM.
- `sea~<nummer>` (Treiber → Display): kommt 1 s und 4 s nach dem Start des Treibers und nach jedem `hello`, also auch ohne WLAN. Nur ab Display-Software 0.8.0, deren Version merkt sich der Treiber dafür. Steht das normale Boot-Bild, fällt der Hut aufs Haus.
- `pg~fw~~~p3`, danach `fw~<jahr>~<text>`: Feuerwerk. Das Display animiert es selbst, bis die nächste Seite (`pg`) kommt. Ein Tipp kommt als `xy~p3~…`.
- `snw~1`: Lichterkette im Schoner (seit Display-Software 0.9.0). Kommt nach `pg~saver` und vor `time`.
- `snw~2`, danach `time`: Schneepause, eine Winterszene mit großer Uhr füllt das ganze Bild. Kommt bei gezeigtem Schoner, der Adapter beendet sie mit einem neuen `pg~saver`. Den Schneefall animiert das Display selbst, bis die nächste Seite (`pg`) kommt.
- Countdown und Grüße stehen in ungeraden Minuten im Feld `<langes Datum>` von `time`.

### Grundriss

Mehrere Etagen, jeweils eine Zeichenfläche (448 × 244 ab x 16, y 64). Der Adapter sendet immer nur die Räume der gezeigten Etage.

- `fp~hdr~<titel>~<etagen, mit | getrennt>~<aktive>` Kopfzeile: Titel und Etagen-Reiter (bis 3), die Reiter stehen rechtsbündig vor dem Menü-Knopf.
- `fp~clr` leert die Zeichenfläche.
- `fp~r~<x>~<y>~<b>~<h>~<füllung>~<rand>~<name>~<temperatur>~<licht>~<fenster>~` zeichnet ein Rechteck eines Raums. Name, Temperatur und die Punkte stehen nur beim ersten Rechteck, das der Adapter für einen Raum schickt. Das ist das Rechteck mit dem meisten Platz (`roomLabel`), nicht zwingend das zuerst gezeichnete. Licht an = dunkle Füllung und Rand in der Akzentfarbe, Fenster offen = blauer Punkt. Feld 14 = `1`: Raum ohne Funktion, gedämpfte Schrift. Die Temperatur fehlt bei kleinen Räumen (unter 72 × 64).
- `fp~b~<x>~<y>~<b>~<h>~<füllung>` Streifen, der die Naht zwischen zwei Rechtecken eines Raums verdeckt (L-Form).
- `fp~done` schließt ab.

Berührungen auf der ganzen Seite kommen als `xy~p2~<x>~<y>` relativ zur Zeichenfläche. Die Kopfzeile liegt darüber, ihre y-Werte sind also negativ: Antippen eines Reiters wechselt die Etage, Antippen des Titels (links) wechselt die Seite.


### PIN-geschützte Seiten

Die PIN liegt nur als Hash im Adapter. Die Ziffern laufen im Klartext über MQTT: Schutz vor Kindern und Gästen, nicht vor Mitlesern im Netzwerk.

1. Geschützte Seite angetippt → Adapter schickt `pg~pin~SERVICE~~p40`.
2. HMI sammelt bis zu 8 Ziffern und sendet bei OK `pin~p40~<ziffern>`.
3. Richtig → eigentliche Seite, entsperrt bis „Sperren“ oder 120 s Inaktivität.
4. Falsch → `ntf~PIN falsch~warn~3`; nach 3 Fehlversuchen 5 Minuten Sperre.

Ohne PIN in den Einstellungen bleibt alles Geschützte gesperrt: Das Tastenfeld zeigt „Keine PIN gesetzt“ und nimmt nichts an.

## Zeichenbefehl

Seiten, die der Adapter selbst zeichnet (Details, Meldungen, Thermostat, Alarm, Diagramm, Zeitplan), kommen ohne eigene Befehle aus. Der Kopf ist `rm~hdr`, darunter folgen Formen. x ist Entwurf-x, das HMI zieht 10 ab.

| Nachricht | Bedeutung |
|---|---|
| `dr~f~x~y~b~h~farbe` | Rechteck |
| `dr~b~x~y~b~h~farbe~radius` | Rechteck mit runden Ecken |
| `dr~l~x1~y1~x2~y2~farbe` | Linie |
| `dr~t~x~y~b~h~farbe~grund~schrift~ausrichtung~text` | Text, Ausrichtung 0 links, 1 Mitte, 2 rechts |
| `dr~p~x~y~bild~0~0` | Bild aus der Display-Software, erst ab 0.10.0. Autos ab Nummer 44: Sealion 7 (44 bis 48), andere BYD (49 bis 53), jeweils Silber, Weiß, Schwarz, Blau, Grau für „keine Daten“ |

Farben sind RGB565-Zahlen. Symbole sind Text in Schrift 8, die Buchstaben stehen in `src/lib/symbols.ts`. Touch bleibt `xy~`: Der Adapter merkt sich zu jeder Seite, welche Fläche was tut (`Canvas.hit`). Eine Änderung zeichnet nur den Teil neu, in dem sie liegt (`Canvas.part`).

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

## Raumseite

Seite `pg~fp~<NAME>~~p4`, danach `rm`-Nachrichten. Tippen kommt als `xy~p4~x~y` (relativ zu 16/64, wie beim Grundriss); den Treffer bestimmt der Adapter.

- `rm~hdr~<TITEL>~<chip>`: löscht den Bildschirm, zeichnet Zurück-Pfeil, Titel und Chip (Temperatur und Feuchte, leer = kein Chip).
- `rm~t~<slot>~<aktiv>~<label>~<gross>~<unter>~<farbrolle>~<knoepfe>~<groesse>`: Kachel 0–5 (3 × 2, je 144 × 116 px, Abstand 8). `aktiv` 1 = Akzentfarbe, `farbrolle` = `text|accent|ok|warn` (Farbe der großen Zeile), `knoepfe` 0 = keine, 1 = Pfeile hoch/runter, 2 = − / +, `groesse` `L` = barlow48, `S` = barlow32.
- Kachelarten: `light` (Lampen, Tippen schaltet alle), `shutter` (Pfeile setzen 100 / 0), `heating` (− / + in 0,5 °C), `music` und `screen` (Tippen schaltet um), `window` (nur Anzeige), `button` (Tippen schreibt immer denselben Wert).

## Menü und Listenseite

Das Menü benutzt die Kachelnachrichten der Raumseite (`rm~hdr`, `rm~t`), Kachel = Seite, `farbrolle=warn` hebt hervor.

Listenseite (Müllabfuhr), Kopf wie `rm~hdr`:

| Nachricht | Felder |
|---|---|
| `ls~c~farbe~oben~titel~unter~knopf~gross` | große Karte links (x 16, y 64, 196 × 240), Knopf unten (Tippfläche x 24..204, y 240..300), `gross` = 1: große Schrift für den Titel |
| `ls~r~x~y~breite~farbe~name~datum~wann~gross` | eine Zeile (breite × 54) bei x/y mit Farbstreifen |
| `ls~e~text` | leere Liste |

Rollo-Seite: Kopfzeile wie die Raumseite (`rm~hdr~<titel>~<seite>`), `<seite>` = „1 / 2“ nur bei mehreren Seiten, Tippen darauf blättert.

Abfahrten: `ab~w~<y>~<zeit>~<fällt aus>` ersetzt nur die Minuten einer Zeile, die Karte bleibt stehen. Den Strich durch das Ziel einer ausfallenden Fahrt zeichnet der Adapter mit `dr~f` direkt nach `ab~r`.

- `rl~bar~<filter, mit | getrennt>~<aktiv>`: Leiste y 64..122 mit Filtern und den Knöpfen alle hoch, stopp, runter.
- `rl~t~<platz>~<name>~<text>~<farbe>~<fährt>~<stopp>`: Kachel 0..3 (216 × 83). `farbe` 0 Text, 1 Info, 2 gedämpft, 3 Akzent; `fährt` 0 nein, 1 hoch, 2 runter; `stopp` 1 = Stopp-Datenpunkt vorhanden, dann wird der Runter-Knopf beim Fahren zum Stopp-Knopf. `rl~t~<platz>~` leert den Platz.

Leinwand-Seite: Kopfzeile wie die Raumseite (`rm~hdr~<titel>~<raum>`).

- `sc~st~<beschriftung>~<wert>`: Statuskarte links.
- `sc~b~<nummer>~<da>`: Knopf 0 HOCH, 1 STOPP, 2 RUNTER, `da` 0 leert den Platz.
- `sc~k~<titel>~<text>`: großer Szenen-Knopf unten, `sc~k~` leert den Platz.

Netzwerk-Seite: Kopfzeile `rm~hdr~<titel>~`.

- `nw~s~<breite>~<text>~<seit>~<zustand>`: Balken oben, `zustand` 0 offline, 1 online, 2 unbekannt.
- `nw~c~<breite>~<platz>~<beschriftung>~<wert>~<einheit>`: Karte Download (0) oder Upload (1).
- `nw~d~<breite>~<beschriftung>~<wert>`: Zeile unten.
- `nw~k~<titel>~<netz>~<hinweis>`: dunkle Karte des Gast-WLANs, Tippen zeigt den QR-Code.
- `nw~z~<netz>~<text>~<hinweis>`: helles Feld für den großen QR-Code.
- `nw~r~<x>~<y>~<punkt>~<anzahl>~<bits>`: eine Zeile des QR-Codes. x, y und anzahl dreistellig, damit die Bits ab Zeichen 19 stehen (von 0 gezählt).

Musik-Seite: Kopfzeile `rm~hdr~<titel>~<chip>`, mit Favoriten ist der Chip „FAVORITEN“.

- `mu~t~<titel>~<interpret · album>~<schrift>`: obere Zeilen. Lange Titel bekommen die kleinere Schrift.
- `mu~p~<prozent>~<position>~<länge>`: Fortschritt.
- `mu~b~<spielt>`: Knöpfe zurück, Play oder Pause, weiter.
- `mu~s~<namen, mit | getrennt>~<aktiv>~<lautstärke>`: Player und Lautstärke.

PIN-Tastenfeld und Service-Seite: Kopfzeile `rm~hdr~<titel>~<chip>`, bei Service ist der Chip „SPERREN“.

- `pn~k`: Schloss, Text und Tastenfeld. `pn~s~<ziffern>~<hinweis>`: Punkte und Hinweis.
- `sv~c~<platz>~<titel>~<wert>~<text>~<stil>`: Kachel, Stil 1 = gelb.
- `sv~i~<platz>~<titel>~<z1>~<z2>~<z3>~<z4>`: Info, `sv~r~<platz>~<titel>~<n1>~<s1>~<n2>~<s2>`: Relais, `sv~k~<platz>~<titel>~<text>~<aktiv>`: Neustart.
- Panel an Adapter: `dn~0` meldet den Druck, für das lange Drücken zählt die Zeit bis zum `xy` des Loslassens.

`fp~hdr` zeichnet zusätzlich den Menü-Knopf (x 420..464, y 16..48); Tippen bei x ≥ 408 im Kopf öffnet das Menü.

## Abfahrtstafel

Kopf wie `rm~hdr` (Titel ABFAHRTEN, Chip „ab Haltestelle“). Vor den Zeilen kommt `fp~clr`.

| Nachricht | Felder |
|---|---|
| `ab~r~y~farbe~linie~ziel~unter~verspaetung~wann~faelltaus` | eine Zeile (448 × 54) bei y; Linien-Schild in `farbe` (RGB565), `verspaetung` z. B. `+3` oder leer, `faelltaus` 0/1 |
| `ab~e~text` | keine Abfahrten |

Quellen: `dbtimetables.N.DepartureTimetableB.JSON` (Felder `line`, `destination`, `category`, `plannedTime`, `actualTime`, `delayMinutes`, `platform`, `cancelled`) und `public-transport.N.Stations.<ID>.json` (hafas-client: `line.name`, `line.product`, `direction`, `plannedWhen`, `when`, `delay` in Sekunden, `platform`, `cancelled`).
