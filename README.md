<img src="admin/nspanel-ui.png" alt="NSPanel UI Logo" width="128">
# ioBroker.nspanel-ui

[![NPM version](https://img.shields.io/npm/v/iobroker.nspanel-ui.svg)](https://www.npmjs.com/package/iobroker.nspanel-ui)
[![Downloads](https://img.shields.io/npm/dm/iobroker.nspanel-ui.svg)](https://www.npmjs.com/package/iobroker.nspanel-ui)

[![NPM](https://nodei.co/npm/iobroker.nspanel-ui.png?downloads=true)](https://nodei.co/npm/iobroker.nspanel-ui/)

**Tests:** ![Test and Release](https://github.com/aSilentSniper/ioBroker.nspanel-ui/workflows/Test%20and%20Release/badge.svg)

## nspanel-ui adapter for ioBroker

Freely configurable user interface for the [Sonoff NSPanel](https://help.sonoff.tech/docs/nspanel) (EU version), with its
own display software and Tasmota driver.

**[Guide in the wiki](https://github.com/aSilentSniper/ioBroker.nspanel-ui/wiki/Overview)** · **[Anleitung im Wiki](https://github.com/aSilentSniper/ioBroker.nspanel-ui/wiki/%C3%9Cbersicht)**

| [Floor plan](https://github.com/aSilentSniper/ioBroker.nspanel-ui/wiki/Floor-plan) | [Room page](https://github.com/aSilentSniper/ioBroker.nspanel-ui/wiki/Tiles) | [Energy](https://github.com/aSilentSniper/ioBroker.nspanel-ui/wiki/Energy-and-wallbox) |
| :---: | :---: | :---: |
| [![Floor plan](docs/img/en/panel-plan.png)](https://github.com/aSilentSniper/ioBroker.nspanel-ui/wiki/Floor-plan) | [![Room page](docs/img/en/panel-room.png)](https://github.com/aSilentSniper/ioBroker.nspanel-ui/wiki/Tiles) | [![Energy](docs/img/en/panel-energy-house.png)](https://github.com/aSilentSniper/ioBroker.nspanel-ui/wiki/Energy-and-wallbox) |
| **[Screensaver](https://github.com/aSilentSniper/ioBroker.nspanel-ui/wiki/Display)** | **[Music](https://github.com/aSilentSniper/ioBroker.nspanel-ui/wiki/Music)** | **[Robot vacuum](https://github.com/aSilentSniper/ioBroker.nspanel-ui/wiki/Robot-vacuum)** |
| [![Screensaver](docs/img/en/panel-detail-saver.png)](https://github.com/aSilentSniper/ioBroker.nspanel-ui/wiki/Display) | [![Music](docs/img/en/panel-music.png)](https://github.com/aSilentSniper/ioBroker.nspanel-ui/wiki/Music) | [![Robot vacuum](docs/img/en/panel-robot.png)](https://github.com/aSilentSniper/ioBroker.nspanel-ui/wiki/Robot-vacuum) |

### Features

- **Floor plan** with tiles per room and several floors, values like temperature right on the plan
- **Pages:** room tiles (light, socket, shutter, heating, fan, selection, timer, lock and more), shutters, thermostat,
  energy with solar, storage and wallbox, waste collection, public transport departures, music (Alexa, Spotify), guest Wi-Fi with QR code,
  robot vacuum (with extra support for Valetudo), car (with extra support for BYD), alarm, charts, schedules and a service page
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

You need a Sonoff NSPanel (**EU version**), ioBroker with an MQTT broker, and a USB serial adapter for the first Tasmota
flash. The [setup guide](https://github.com/aSilentSniper/ioBroker.nspanel-ui/wiki/Setup) takes you through it in seven steps.

## Migration

Did the panel run nspanel-lovelace-ui or the original firmware before? Read the [migration guide](https://github.com/aSilentSniper/ioBroker.nspanel-ui/wiki/Migration)
first.

## Documentation

The guide is in the [wiki](https://github.com/aSilentSniper/ioBroker.nspanel-ui/wiki), in English and German, with one page per topic.

| | English | Deutsch |
| --- | --- | --- |
| Everything at a glance | [Overview](https://github.com/aSilentSniper/ioBroker.nspanel-ui/wiki/Overview) | [Übersicht](https://github.com/aSilentSniper/ioBroker.nspanel-ui/wiki/%C3%9Cbersicht) |
| Install the panel | [Setup](https://github.com/aSilentSniper/ioBroker.nspanel-ui/wiki/Setup) | [Einrichtung](https://github.com/aSilentSniper/ioBroker.nspanel-ui/wiki/Einrichtung) |
| Switch from other software | [Migration](https://github.com/aSilentSniper/ioBroker.nspanel-ui/wiki/Migration) | [Umstieg](https://github.com/aSilentSniper/ioBroker.nspanel-ui/wiki/Umstieg) |
| Use the panel | [Using the panel](https://github.com/aSilentSniper/ioBroker.nspanel-ui/wiki/Using-the-panel) | [Bedienung am Panel](https://github.com/aSilentSniper/ioBroker.nspanel-ui/wiki/Bedienung-am-Panel) |
| Design the pages | [Pages](https://github.com/aSilentSniper/ioBroker.nspanel-ui/wiki/Pages) | [Seiten](https://github.com/aSilentSniper/ioBroker.nspanel-ui/wiki/Seiten) |
| Something does not work | [Troubleshooting](https://github.com/aSilentSniper/ioBroker.nspanel-ui/wiki/Troubleshooting) | [Fehlersuche](https://github.com/aSilentSniper/ioBroker.nspanel-ui/wiki/Fehlersuche) |

The wiki is made from [docs/](docs), please suggest changes there.

## Project structure

| Folder | Content |
| --- | --- |
| `src/` | Adapter (TypeScript) |
| `admin/src/` | Admin UI (React) |
| `docs/de/`, `docs/en/` | Guide, also copied into the GitHub wiki by `tools/wiki/` |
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
| [Manrope](https://github.com/googlefonts/manrope) | admin, display software | SIL Open Font License 1.1, [admin/fonts/OFL-Manrope.txt](admin/fonts/OFL-Manrope.txt) |
| [Barlow](https://github.com/jpt/barlow) (Condensed) | admin, display software | SIL Open Font License 1.1, [admin/fonts/OFL-Barlow.txt](admin/fonts/OFL-Barlow.txt) |
| [Material Design Icons](https://pictogrammers.com) (selection) | admin, display software | Apache License 2.0, [admin/fonts/LICENSE-MDI.txt](admin/fonts/LICENSE-MDI.txt) |

## Changelog
<!--
	Placeholder for the next version (at the beginning of the line):
	### **WORK IN PROGRESS**
-->
### **WORK IN PROGRESS**
* (Christian Lerch) New display software, drivers and Tasmota versions are reported as a notification of ioBroker (bell in the admin), once per version
* (Christian Lerch) Dependencies updated

### 0.5.0 (2026-12-31)
* (Christian Lerch) New page "Car": charge, range, charging and up to four values of any car with own datapoints; a BYD with the adapter "byd" is shown from above with doors, tyre pressure and six places for buttons (lock, climate, seats, windows, find and more) or values
* (Christian Lerch) A tile that opens a car page shows charge, bar and range, and an open lock when the car is not locked
* (Christian Lerch) Departures: the stops of the adapter can be chosen from a list, long names of stops fit in the header
* (Christian Lerch) A page of an unknown type is left out; the other pages stay instead of being replaced by the default ones
* (Christian Lerch) PIN keypad: the key under the finger lights up
* (Christian Lerch) The datapoints notify and buzzer are confirmed (ack) once the adapter has taken the command, old unconfirmed ones at the start
* (Christian Lerch) Display software 0.10.0: symbols stand in the middle, PIN keys have round corners, an active relay is green in English too

### 0.4.1 (2026-12-27)
* (Christian Lerch) Guide in English and German with one page per topic and pictures; the links in the admin lead there
* (Christian Lerch) English: texts that were still German on the departures, network, screen and service pages and in the admin are translated
* (Christian Lerch) Shutter tile: the arrows use the datapoint under "Set position" when there is one
* (Christian Lerch) Energy page in the admin, already fixed in 0.4.0: phases got mixed up, a click chose the wrong element, a hint was missing on an empty page

### 0.4.0 (2026-12-25)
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

Copyright (c) 2026-2027 Christian Lerch <christian.lerch@softwareschmiede-lerch.de>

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