<img src="admin/nspanel-ui.png" alt="NSPanel UI Logo" width="128">
# ioBroker.nspanel-ui

[![NPM version](https://img.shields.io/npm/v/iobroker.nspanel-ui.svg)](https://www.npmjs.com/package/iobroker.nspanel-ui)
[![Downloads](https://img.shields.io/npm/dm/iobroker.nspanel-ui.svg)](https://www.npmjs.com/package/iobroker.nspanel-ui)
![Number of Installations](https://iobroker.live/badges/nspanel-ui-installed.svg)
![Current version in stable repository](https://iobroker.live/badges/nspanel-ui-stable.svg)

[![NPM](https://nodei.co/npm/iobroker.nspanel-ui.png?downloads=true)](https://nodei.co/npm/iobroker.nspanel-ui/)

**Tests:** ![Test and Release](https://github.com/aSilentSniper/ioBroker.nspanel-ui/workflows/Test%20and%20Release/badge.svg)

## nspanel-ui adapter for ioBroker

Freely configurable user interface for the Sonoff NSPanel with floor plan, room pages and custom themes

[Deutsche Anleitung: Einrichtung](#einrichtung-deutsch)

## Setup (English)

### What you need

- A Sonoff NSPanel, **EU version** (landscape, 480 × 320). The US version is not supported.
- ioBroker with an MQTT broker, e.g. the `mqtt` adapter in server/broker mode.
- For the first Tasmota flash: a USB serial adapter (3.3 V).

### 1. Flash Tasmota

Open the panel and flash Tasmota for ESP32 (`tasmota32.bin`) with the serial adapter, as described in the
[Tasmota documentation for the NSPanel](https://tasmota.github.io/docs/NSPanel/). Apply the NSPanel template from the
[template list](https://templates.blakadder.com/sonoff_NSPanel.html).

Do **not** install the driver `nspanel.be` from the Tasmota documentation. This adapter brings its own driver.

### 2. Connect Tasmota to the broker

In Tasmota under *Configuration → MQTT*: host and port of your broker, user, password and a **topic** that is
unique per panel, e.g. `nspanel_hall`.

### 3. Connect the adapter

Create an instance of the adapter. Under **Connection** choose the broker:

- **ioBroker MQTT adapter:** choose its instance (e.g. `mqtt.0`). Address, port, user and password come from there.
- **External broker:** enter the URL (e.g. `mqtt://192.168.1.10:1883`), user and password.

Then save. The checklist on that page shows what is still missing.

### 4. Add the panel

Under **Panels** enter the Tasmota topic from step 2. Several panels: `＋ Panel`, one per topic. The checklist shows
“Panel … reports” as soon as the panel is reachable.

### 5. Install the driver

1. In Tasmota under *Tools → Manage File System*, create the file `autoexec.be` (or edit it) with this line:
   ```
   load("nspanel-ui.be")
   ```
2. In the adapter under **Panels**, press *Update* next to *Driver*. The panel fetches `nspanel-ui.be` from the
   adapter and restarts.

If that does not work: upload [`berry/nspanel-ui.be`](berry/nspanel-ui.be) yourself under *Manage File System* and
restart Tasmota.

### 6. Install the display software

Under **Panels**, press *Update* next to *Display software*. This takes about 5 minutes. Do not unplug the panel
meanwhile. Afterwards the panel shows its start page.

### 7. Design it

Floor plan, pages and display settings are set in the admin. Under **Display** set a PIN: without one, the service page,
locks and alarm stay locked.

### Troubleshooting

| Problem | Check |
| --- | --- |
| Panel does not report | Same topic in Tasmota (console: `Topic`) and in the adapter? Tasmota connected to the same broker? |
| Update does not start | Port 8099 (setting *Port* under Connection) open in the firewall? In Docker, set *Address of the ioBroker server*. |
| Panel stays on the waiting screen | Driver loaded? Tasmota console: `NspInfo`. |
| Nothing arrives from the display | Swap `PIN_RX` and `PIN_TX` at the top of `nspanel-ui.be`. |

## Einrichtung (Deutsch)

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

- **ioBroker-MQTT-Adapter:** dessen Instanz wählen (z. B. `mqtt.0`). Adresse, Port, Benutzer und Passwort kommen von dort.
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

Klappt das nicht: [`berry/nspanel-ui.be`](berry/nspanel-ui.be) selbst unter *Dateisystem verwalten* hochladen und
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

## Projektaufbau

| Ordner | Inhalt |
| --- | --- |
| `src/` | Adapter (TypeScript) |
| `admin/src/` | Admin-Oberfläche (React) |
| `docs/protocol.md` | Protokoll zwischen Adapter und Panel |
| `hmi/` | Kompilierte Display-Software `nspanel-ui.tft`. Das Nextion-Projekt liegt nicht im Repository. |
| `berry/` | Tasmota-Berry-Treiber |
| `tools/serial-bridge/` | Brücke Nextion-Simulator ⇄ MQTT, Entwicklung ohne Panel |

## Entwicklung unter Windows

Voraussetzungen: Node.js 22 oder neuer, Git, VS Code.

```powershell
npm install            # Abhängigkeiten (immer auf dem eigenen Rechner installieren)
npm run build          # Adapter und Admin-Oberfläche bauen
npm test               # Unit- und Package-Tests
npm run dev-server setup   # einmalig: lokale Test-Instanz von ioBroker anlegen
npm run dev-server watch   # Test-Instanz starten, Admin unter http://localhost:8082
```

`npm run watch` baut bei jeder Änderung neu. Die Test-Instanz liegt in `.dev-server/` und berührt das echte ioBroker-System nicht.

## Developer manual
This section is intended for the developer. It can be deleted later.

### DISCLAIMER

Please make sure that you consider copyrights and trademarks when you use names or logos of a company and add a disclaimer to your README.
You can check other adapters for examples or ask in the developer community. Using a name or logo of a company without permission may cause legal problems for you.

### Getting started

You are almost done, only a few steps left:
1. Create a new repository on GitHub with the name `ioBroker.nspanel-ui`
1. Initialize the current folder as a new git repository:  
	```bash
	git init -b main
	git add .
	git commit -m "Initial commit"
	```
1. Link your local repository with the one on GitHub:  
	```bash
	git remote add origin https://github.com/aSilentSniper/ioBroker.nspanel-ui
	```

1. Push all files to the GitHub repo:  
	```bash
	git push origin main
	```
1. Add a new secret under https://github.com/aSilentSniper/ioBroker.nspanel-ui/settings/secrets. It must be named `AUTO_MERGE_TOKEN` and contain a personal access token with push access to the repository, e.g. yours. You can create a new token under https://github.com/settings/tokens.

1. Head over to [src/main.ts](src/main.ts) and start programming!

### Best Practices
We've collected some [best practices](https://github.com/ioBroker/ioBroker.repositories#development-and-coding-best-practices) regarding ioBroker development and coding in general. If you're new to ioBroker or Node.js, you should
check them out. If you're already experienced, you should also take a look at them - you might learn something new :)

### State Roles
When creating state objects, it is important to use the correct role for the state. The role defines how the state should be interpreted by visualizations and other adapters. For a list of available roles and their meanings, please refer to the [state roles documentation](https://www.iobroker.net/#en/documentation/dev/stateroles.md).

**Important:** Do not invent your own custom role names. If you need a role that is not part of the official list, please contact the ioBroker developer community for guidance and discussion about adding new roles.

### Scripts in `package.json`
Several npm scripts are predefined for your convenience. You can run them using `npm run <scriptname>`
| Script name | Description |
|-------------|-------------|
| `build` | Compile the TypeScript and React sources. |
| `watch` | Compile the TypeScript and React sources and watch for changes. |
| `build:ts` | Compile the TypeScript sources. |
| `watch:ts` | Compile the TypeScript sources and watch for changes. |
| `build:react` | Compile the React sources. |
| `watch:react` | Compile the React sources and watch for changes. |
| `test:ts` | Executes the tests you defined in `*.test.ts` files. |
| `test:package` | Ensures your `package.json` and `io-package.json` are valid. |
| `test:integration` | Tests the adapter startup with an actual instance of ioBroker. |
| `test` | Performs a minimal test run on package files and your tests. |
| `check` | Performs a type-check on your code (without compiling anything). |
| `coverage` | Generates code coverage using your test files. |
| `lint` | Runs `ESLint` to check your code for formatting errors and potential bugs. |
| `translate` | Translates texts in your adapter to all required languages, see [`@iobroker/adapter-dev`](https://github.com/ioBroker/adapter-dev#manage-translations) for more details. |
| `release` | Creates a new release, see [`@alcalzone/release-script`](https://github.com/AlCalzone/release-script#usage) for more details. |

### Configuring the compilation
The adapter template uses [esbuild](https://esbuild.github.io/) to compile TypeScript and/or React code. You can configure many compilation settings 
either in `tsconfig.json` or by changing options for the build tasks. These options are described in detail in the
[`@iobroker/adapter-dev` documentation](https://github.com/ioBroker/adapter-dev#compile-adapter-files).

### Writing tests
When done right, testing code is invaluable, because it gives you the 
confidence to change your code while knowing exactly if and when 
something breaks. A good read on the topic of test-driven development 
is https://hackernoon.com/introduction-to-test-driven-development-tdd-61a13bc92d92. 
Although writing tests before the code might seem strange at first, but it has very 
clear upsides.

The template provides you with basic tests for the adapter startup and package files.
It is recommended that you add your own tests into the mix.

### Publishing the adapter
Using GitHub Actions, you can enable automatic releases on npm whenever you push a new git tag that matches the form 
`v<major>.<minor>.<patch>`. We **strongly recommend** that you do. The necessary steps are described in `.github/workflows/test-and-release.yml`.

Since you installed the release script, you can create a new
release simply by calling:
```bash
npm run release
```
Additional command line options for the release script are explained in the
[release-script documentation](https://github.com/AlCalzone/release-script#command-line).

To get your adapter released in ioBroker, please refer to the documentation 
of [ioBroker.repositories](https://github.com/ioBroker/ioBroker.repositories#requirements-for-adapter-to-get-added-to-the-latest-repository).

### Test the adapter manually on a local ioBroker installation
In order to install the adapter locally without publishing, the following steps are recommended:
1. Create a GitHub repository for your adapter if you haven't already
1. Push your code to the GitHub repository
1. Use the ioBroker Admin interface or command line to install the adapter from GitHub:
	* **Via Admin UI**: Go to the "Adapters" tab, click on "Custom Install" (GitHub icon), and enter your repository URL:
		```
		https://github.com/aSilentSniper/ioBroker.nspanel-ui
		```
		You can also install from a specific branch by adding `#branchname` at the end:
		```
		https://github.com/aSilentSniper/ioBroker.nspanel-ui#dev
		```
	* **Via Command Line**: Install using the `iob` command:
		```bash
		iob url https://github.com/aSilentSniper/ioBroker.nspanel-ui
		```
		Or from a specific branch:
		```bash
		iob url https://github.com/aSilentSniper/ioBroker.nspanel-ui#dev
		```

For later updates:
1. Push your changes to GitHub
1. Repeat the installation steps above (via Admin UI or `iob url` command) to update the adapter

## Changelog
<!--
	Placeholder for the next version (at the beginning of the line):
	### **WORK IN PROGRESS**
-->

### **WORK IN PROGRESS**
* (Christian Lerch) initial release

## License
MIT License

Copyright (c) 2026 Christian Lerch <christian.lerch@softwareschmiede-lerch.de>

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.