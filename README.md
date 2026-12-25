<img src="admin/nspanel-ui.png" alt="NSPanel UI Logo" width="128">
# ioBroker.nspanel-ui

[![NPM version](https://img.shields.io/npm/v/iobroker.nspanel-ui.svg)](https://www.npmjs.com/package/iobroker.nspanel-ui)
[![Downloads](https://img.shields.io/npm/dm/iobroker.nspanel-ui.svg)](https://www.npmjs.com/package/iobroker.nspanel-ui)

[![NPM](https://nodei.co/npm/iobroker.nspanel-ui.png?downloads=true)](https://nodei.co/npm/iobroker.nspanel-ui/)

**Tests:** ![Test and Release](https://github.com/aSilentSniper/ioBroker.nspanel-ui/workflows/Test%20and%20Release/badge.svg)

## nspanel-ui adapter for ioBroker

Freely configurable user interface for the [Sonoff NSPanel](https://help.sonoff.tech/docs/nspanel) (EU version), with its
own display software and Tasmota driver.

[Deutsche Anleitung](docs/de/README.md)

### Features

- **Floor plan** with tiles per room and several floors, values like temperature right on the plan
- **Pages:** room tiles (light, socket, shutter, heating, fan, selection, timer, lock and more), shutters, thermostat,
  energy with solar, storage and wallbox, waste collection, public transport departures, music (Alexa, Spotify), guest Wi-Fi with QR code,
  robot vacuum (with extra support for Valetudo), alarm, charts, schedules and a service page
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

Did the panel run something else before? Then read [Migration](#migration) first.

### What you need

- A Sonoff NSPanel, **EU version** (landscape, 480 × 320). The US version is not supported.
- ioBroker with an MQTT broker, e.g. the `mqtt` adapter in server/broker mode.
- For the first Tasmota flash: a USB serial adapter (3.3 V).

### 1. Flash Tasmota

Open the panel and flash Tasmota for ESP32 (`tasmota32.bin`) with the serial adapter, as described in the
[Tasmota guide for the NSPanel](https://templates.blakadder.com/sonoff_NSPanel.html). Apply the NSPanel template from
there.

Do **not** install the driver `nspanel.be` from that guide. This adapter brings its own driver.

### 2. Connect Tasmota to the broker

In Tasmota under *Configuration → MQTT*: host and port of your broker, user, password and a **topic** that is
unique per panel, e.g. `nspanel_hall`. The **full topic** must be `%prefix%/%topic%/` (the default of Tasmota).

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

## Migration

### From nspanel-lovelace-ui

Tasmota is already on the panel, so there is no soldering and no serial flashing. Pages and settings can **not** be
taken over, you create them again in the admin.

1. **Turn off the old one:** In ioBroker stop the script `NsPanelTs` of this panel; with the adapter
   `nspanel-lovelace-ui` remove the panel there or stop the instance. Otherwise both send to the same panel. Delete the
   script only when everything works.
2. **Reset Tasmota:** The guides of nspanel-lovelace-ui change the full topic to `SmartHome/%topic%/%prefix%/`. With
   that, the panel never reports here. Enter in the Tasmota console:
   ```
   Backlog Rule2 0; FullTopic %prefix%/%topic%/
   ```
   `Rule2 0` turns off the old rule for the two buttons. If you have a rule of your own there, leave that part out.
3. **Replace the old driver:** Under *Tools → Manage File System* open the file `autoexec.be`, delete its **whole**
   content (that is the old driver) and save only this line:
   ```
   load("nspanel-ui.be")
   ```
   If there is a file `autoexec.bec`, delete it.
4. **In the adapter under Connection:** Choose the broker Tasmota is already connected to (see
   [step 3](#3-connect-the-adapter)) and save.
5. **In the adapter under Panels:**
   - **Name:** any name, e.g. `Hall`.
   - **Panel topic:** exactly the topic from Tasmota (console: `Topic`), e.g. `NSPanel_1`. Only this word, without
     `mqtt.0`, `SmartHome`, `cmnd` or `tele`.
   - Everything else can stay as it is for now. **Save.**
   - After about a minute, *Status and update* shows *online*.
6. **Driver:** Press the button next to *Driver* there. The panel restarts, then the version is shown.
7. **Display software:** Press the button and wait about 5 minutes, do not unplug the panel. It overwrites the old
   interface.

**Back to nspanel-lovelace-ui:** Delete this panel in the adapter or stop the instance, then set up driver, full topic
and display software again with the [guide of nspanel-lovelace-ui](https://github.com/joBr99/nspanel-lovelace-ui).

### From the original firmware (Sonoff)

- Tasmota replaces the Sonoff firmware. The panel disappears from the **eWeLink app**, along with its scenes and
  schedules. Write down what you need beforehand.
- **Backup:** If you may want to go back, read the memory of the ESP32 with the serial adapter before flashing (with
  [esptool](https://docs.espressif.com/projects/esptool/en/latest/esp32/esptool/basic-commands.html)) and keep the file:
  ```
  esptool --port COM3 read-flash 0 ALL nspanel-original.bin
  ```
  Replace `COM3` with your port. The file contains your Wi-Fi password, so do not pass it on.
- The backup does **not** contain the interface in the display. Step 6 overwrites it, and it cannot be read out.
- Then continue with the [setup](#1-flash-tasmota) from step 1.

In the adapter you set only two things under **Panels**: a **name** and the **panel topic** from Tasmota (step 2). Then
save, and install driver and display software. The list on that page always shows the next step.

## Troubleshooting

| Problem | Check |
| --- | --- |
| Panel does not report | Same topic in Tasmota (console: `Topic`) and in the adapter? Full topic (console: `FullTopic`) set to `%prefix%/%topic%/`? Tasmota connected to the same broker? |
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
* (Christian Lerch) Energy page: sun, storage, grid, house and car on one page, as a drawn house, as an energy flow or as tiles with the course of the day; existing pages keep their look
* (Christian Lerch) Energy page: a tap on a device opens a page, the car takes its values from the wallbox page, signs can be reversed, powers in W or kW
* (Christian Lerch) Energy page in the admin: the looks as pictures, devices, phases and costs are chosen in the preview, which can also show the page exactly as on the panel
* (Christian Lerch) Night mode: on request the first tap only lights up the screensaver, the second one opens the start page

### 0.3.0 (2026-12-25)
* (Christian Lerch) Room pages and tile pages take up to 24 tiles on 4 pages, turned by swiping or with the button at the top right
* (Christian Lerch) Wallbox page: the charging state can be a number or a letter, with a preset for the Weidmüller AC SMART; energy in Wh and mWh
* (Christian Lerch) A floor can show a tile page instead of the floor plan
* (Christian Lerch) New tile "Page": opens a page and shows its symbol and status, in the accent color when it reports something, red for an alarm
* (Christian Lerch) Floor plan: tiles from a height of 56 px show the temperature
* (Christian Lerch) Floor plan editor: a click beside the plan clears the selection
* (Christian Lerch) Tiles: a long title or text gets a smaller font instead of being cut off, measured with the real letter widths of the display
* (Christian Lerch) Admin: all previews show live values, and text in the size of the panel
* (Christian Lerch) Panel: no small dots left over from buttons of the page before, and a page is no longer drawn twice when a value changes meanwhile
* (Christian Lerch) Network page: values without a datapoint are left out; with only the guest network set up, the QR code is shown large right away
* (Christian Lerch) Shutter page: every shutter has its own stop button all the time, and says OPEN or CLOSED instead of a bare percentage
* (Christian Lerch) Menu: the tiles look like the page tiles, with arrow or lock, two lines of status and red for an alarm
* (Christian Lerch) Pages in the admin: pages that are not in the menu have their own list, with the symbols of the panel
* (Christian Lerch) New page "Robot vacuum": rooms, status, battery and buttons of any robot with own datapoints; for Valetudo only the folder is chosen, rooms, suction, water, mode and wear parts come from the robot
* (Christian Lerch) Tiles of the kind "Button" offer the rooms and buttons of the robot vacuum

### 0.2.0 (2026-12-25)
* (Christian Lerch) The panels page shows the next step until driver and display software are installed
* (Christian Lerch) Floor plan: low tiles show the temperature in a smaller font, the editor shows the real values
* (Christian Lerch) Tiles: datapoints of lights, sockets and windows can be typed in; an empty place asks for the kind of tile
* (Christian Lerch) Music page: favorites start stations and playlists, e.g. TuneIn, a voice command or a Spotify playlist on an Echo, also in random order, each with a symbol
* (Christian Lerch) Music page: title and buttons also work for music that Spotify started on an Echo
* (Christian Lerch) Editor: tiles that open a page have a button to edit this page
* (Christian Lerch) Screensaver in winter: lights, and now and then a winter scene with falling snow that fills the screen (needs display software 0.9.0)
* (Christian Lerch) Music page on the panel: symbols of previous and next were swapped (needs display software 0.9.0)
* (Christian Lerch) New tile "Button" for scenes and push buttons: a tap writes true for a moment, then false again, or an own value
* (Christian Lerch) Editor: an empty place reacts to a click anywhere, not only on its text
* (Christian Lerch) After saving the settings the panel shows the screensaver instead of the start page, unless the screensaver is off
* (Christian Lerch) New panels start with a touch correction of -36 px in x
* (Christian Lerch) Guide: migration from nspanel-lovelace-ui and from the original firmware

### 0.1.0 (2026-12-24)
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