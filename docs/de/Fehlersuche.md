<!-- nav -->
[Übersicht](README.md) › [Technik](README.md#technik) › **Fehlersuche** · [English](../en/Troubleshooting.md)
<!-- /nav -->

# Fehlersuche

<!-- toc -->
**Auf dieser Seite:** [Verbindung](#verbindung) · [Updates](#updates) · [Bedienung](#bedienung) · [Hilfe](#hilfe)
<!-- /toc -->

Zuerst im Admin unter **Verbindung** und **Panels** schauen: Die Listen dort zeigen, welcher Schritt noch fehlt.

## Verbindung

| Problem | Prüfen |
| --- | --- |
| Panel meldet sich nicht | Gleiches Topic in Tasmota (Konsole: `Topic`) und im Adapter? Full Topic (Konsole: `FullTopic`) auf `%prefix%/%topic%/`? Tasmota mit demselben Broker verbunden? |
| Broker getrennt | Läuft die Instanz des MQTT-Adapters? Hat sie eine Anmeldung, muss ihr Passwort auch hier stehen. |
| Panel bleibt auf der Warteseite | Treiber geladen? Tasmota-Konsole: `NspInfo`. |
| Vom Display kommt nichts an | `PIN_RX` und `PIN_TX` oben in `nspanel-ui.be` tauschen. |

## Updates

| Problem | Prüfen |
| --- | --- |
| Update startet nicht | Port 8099 (Einstellung *Port* unter Verbindung) in der Firewall offen? Unter Docker die *Adresse des ioBroker-Servers* setzen. |
| Update von Tasmota schlägt fehl | Hat das Panel Internet? |

## Bedienung

| Problem | Prüfen |
| --- | --- |
| Änderungen erscheinen nicht | Im Admin gespeichert? |
| Tipps landen daneben | [Touch messen](Mehrere-Panels.md#touch-messen) |
| Service-Seite, Schloss oder Alarm bleiben gesperrt | Unter Anzeige eine [PIN](Anzeige.md#pin) setzen. |
| Kachel ist abgedunkelt | Sie hat noch keine Funktion, siehe [Grundriss](Grundriss.md#was-ein-tipp-macht). |
| Ein Knopf oder Wert fehlt | Sein Datenpunkt ist nicht eingetragen. |
| Rollo zeigt OFFEN, ist aber zu | [Umgekehrt zählen](Rollos-und-Leinwand.md#rollos) einschalten. |
| Temperatur am Panel zu hoch | Temperatur-Korrektur unter [Panels](Mehrere-Panels.md#einstellungen-je-panel) |
| Energieseite ruckelt | *Striche bewegen* ausschalten. |

## Hilfe

Kommst du nicht weiter, öffne ein [Issue auf GitHub](https://github.com/aSilentSniper/ioBroker.nspanel-ui/issues). Gut zu
wissen sind die Versionen von Adapter, Treiber, Display-Software und Tasmota sowie das Protokoll der Instanz. Entferne
vorher Passwörter daraus.

<!-- next -->
---

← [Updates und Sicherung](Updates-und-Sicherung.md) · [Übersicht](README.md)
<!-- /next -->
