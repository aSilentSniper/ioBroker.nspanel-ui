<!-- nav -->
[Übersicht](README.md) › [Technik](README.md#technik) › **Updates und Sicherung** · [English](../en/Updates-and-backup.md)
<!-- /nav -->

# Updates und Sicherung

## Updates

Im Admin unter **Panels → Status und Update** steht, was installiert ist und ob es etwas Neues gibt. Steht ein Update an,
zeigt der Kopf des Admins das auch, und ioBroker meldet es einmal über die Glocke. Nach dem Update verschwindet die
Meldung von selbst.

| Teil | Dauer | Woher |
| --- | --- | --- |
| Display-Software | etwa 5 Minuten | vom Adapter |
| Treiber | unter 1 Minute, das Panel startet neu | vom Adapter |
| Tasmota | 1 bis 2 Minuten | von `ota.tasmota.com`, das Panel braucht dafür Internet |

**Das Panel währenddessen nicht vom Strom trennen.** Bricht das WLAN ab, geht das Update der Display-Software danach
weiter.

Nach einem Update des Adapters lohnt ein Blick auf diese Seite: Neue Funktionen brauchen manchmal auch die neue
Display-Software oder den neuen Treiber.

### Netzwerk

Das Panel holt die Dateien über HTTP vom Adapter, voreingestellt auf Port 8099. Der Port muss in der Firewall offen sein.
Unter Docker zusätzlich in **Verbindung** die *Adresse des ioBroker-Servers* eintragen und den Port freigeben.

## Sicherung

Unter **Import / Export** speicherst du Panels, Grundriss, Seiten, Anzeige, Meldungen und Wetter als Datei.

- **Nicht enthalten** sind Verbindung, Passwörter und PIN.
- Beim Import wird die Datei erst geprüft und dann nachgefragt. Er ersetzt die Bereiche, die in der Datei stehen.
- Wirksam wird der Import erst mit **Speichern**.

<!-- next -->
---

← [Datenpunkte](Datenpunkte.md) · [Übersicht](README.md) · [Fehlersuche](Fehlersuche.md) →
<!-- /next -->
