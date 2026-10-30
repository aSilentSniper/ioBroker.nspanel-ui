# Berry-Treiber für Tasmota

`nspanel-ui.be` reicht Nachrichten zwischen MQTT und der seriellen Schnittstelle des Displays durch.

| Richtung | Topic | Inhalt |
| --- | --- | --- |
| Adapter → Panel | `cmnd/<panel>/NspSend` | `{"m":["pg~fp~HAUS~~p2", …]}` |
| Panel → Adapter | `tele/<panel>/RESULT` | `{"NspRecv":"xy~p2~100~50"}` |
| Roh-Befehl | `cmnd/<panel>/Nextion` | `page 0` |
| Status | `tele/<panel>/RESULT` | `{"NspDrv":{"ver","model","tft"}}` |
| Debug | `tele/<panel>/RESULT` | `{"NspRaw":"88"}` |

Zusatzbefehle in der Tasmota-Konsole: `NspInfo` (Status, Warteschlange), `NspGap <ms>` (Abstand zwischen zwei Nachrichten, Standard 25).

Pins (NSPanel EU): RX = GPIO17, TX = GPIO16, 115200 Baud. Stehen oben in der Datei; wenn nichts ankommt, RX und TX vertauschen.

Einrichtung: siehe `hmi/ANLEITUNG-Hardware.md`.
