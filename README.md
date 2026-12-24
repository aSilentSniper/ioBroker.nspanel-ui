<img src="admin/nspanel-ui.png" alt="NSPanel UI Logo" width="128">
# ioBroker.nspanel-ui

[![NPM version](https://img.shields.io/npm/v/iobroker.nspanel-ui.svg)](https://www.npmjs.com/package/iobroker.nspanel-ui)
[![Downloads](https://img.shields.io/npm/dm/iobroker.nspanel-ui.svg)](https://www.npmjs.com/package/iobroker.nspanel-ui)
![Number of Installations](https://iobroker.live/badges/nspanel-ui-installed.svg)
![Current version in stable repository](https://iobroker.live/badges/nspanel-ui-stable.svg)

[![NPM](https://nodei.co/npm/iobroker.nspanel-ui.png?downloads=true)](https://nodei.co/npm/iobroker.nspanel-ui/)

**Tests:** ![Test and Release](https://github.com/aSilentSniper/ioBroker.nspanel-ui/workflows/Test%20and%20Release/badge.svg)

## nspanel-ui adapter for ioBroker

Freely configurable user interface for the [Sonoff NSPanel](https://help.sonoff.tech/docs/nspanel) (EU version), with its
own display software and Tasmota driver.

[Deutsche Anleitung](docs/de/README.md)

### Features

- **Floor plan** with tiles per room and several floors, values like temperature right on the plan
- **Pages:** room tiles (light, socket, shutter, heating, fan, selection, timer, lock and more), shutters, thermostat,
  energy and wallbox, waste collection, public transport departures, music (Alexa, Spotify), guest Wi-Fi with QR code,
  alarm, charts, schedules and a service page
- **Notices** from any datapoint, with rules
- **Screensaver** with clock and weather, night mode, accent color of your choice
- **Seasons:** boot animation and screensaver decorated for Christmas and New Year, fireworks at midnight (can be
  switched off)
- **Several panels** in one instance, each with its own or shared floor plan, pages and display settings
- **Hardware buttons and relays** usable separately, coupled to any datapoint
- **Updates from the admin:** display software, driver and Tasmota
- **PIN** for locks, alarm and the service page
- **Backup** of the settings as a file
- Admin and panel in English and German
- Every datapoint is chosen in the admin, nothing is fixed to certain devices

## Setup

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

- **ioBroker MQTT adapter:** choose its instance (e.g. `mqtt.0`). Address, port and user come from there. If the
  instance asks for a login, enter its password here too: ioBroker never hands the password of one adapter to another.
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


## Project structure

| Folder | Content |
| --- | --- |
| `src/` | Adapter (TypeScript) |
| `admin/src/` | Admin UI (React) |
| `docs/protocol.md` | Protocol between adapter and panel (German) |
| `hmi/` | Display software: Nextion project `nspanel-ui.HMI`, its code as text (`hmi/src/`), fonts, symbols and the compiled `nspanel-ui.tft` |
| `berry/` | Tasmota Berry driver |
| `tools/serial-bridge/` | Bridge Nextion simulator ⇄ MQTT, for development without a panel |

## Development

Requirements: Node.js 22 or newer, Git.

```bash
npm run build              # build adapter and admin UI
npm test                   # unit and package tests
npm run dev-server setup   # once: local test instance of ioBroker
npm run dev-server watch   # start it, admin at http://localhost:8082
```

The dev-server always has demo datapoints and a demo floor plan. Real installations never get demo data.

## Disclaimer

Sonoff and NSPanel are trademarks of Shenzhen Sonoff Technologies Co., Ltd. This project is not affiliated with or
endorsed by Sonoff or ITEAD. Tasmota is an independent open source project.

## Third-party components

| Component | Used in | License |
| --- | --- | --- |
| [Manrope](https://github.com/sharanda/manrope) | admin, display software | SIL Open Font License 1.1, [admin/fonts/OFL-Manrope.txt](admin/fonts/OFL-Manrope.txt) |
| [Barlow](https://github.com/jpt/barlow) (Condensed) | admin, display software | SIL Open Font License 1.1, [admin/fonts/OFL-Barlow.txt](admin/fonts/OFL-Barlow.txt) |
| [Material Design Icons](https://pictogrammers.com) (selection) | admin, display software | Apache License 2.0, [admin/fonts/LICENSE-MDI.txt](admin/fonts/LICENSE-MDI.txt) |

## Changelog
<!--
	Placeholder for the next version (at the beginning of the line):
	### **WORK IN PROGRESS**
-->

### **WORK IN PROGRESS**
* (Christian Lerch) Initial release
* (Christian Lerch) Floor plan with room tiles and several floors, own pages (room tiles, shutters, thermostat, energy and wallbox, waste collection, departures, music, guest Wi-Fi, alarm, charts, schedules, service)
* (Christian Lerch) Notices with rules, screensaver with clock and weather, night mode, accent color
* (Christian Lerch) Several panels per instance, hardware buttons and relays usable separately
* (Christian Lerch) Updates of display software (resumes after Wi-Fi drops), driver and Tasmota from the admin
* (Christian Lerch) Touch measurement and correction per panel
* (Christian Lerch) The service page needs a PIN
* (Christian Lerch) Seasons: decorated boot animation and screensaver at Christmas and New Year, fireworks at midnight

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