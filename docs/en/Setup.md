<!-- nav -->
[Overview](README.md) › [First steps](README.md#first-steps) › **Setup** · [Deutsch](../de/Einrichtung.md)
<!-- /nav -->

# Setup

<!-- toc -->
**On this page:** [What you need](#what-you-need) · [1. Flash Tasmota](#1-flash-tasmota) · [2. Connect Tasmota to the broker](#2-connect-tasmota-to-the-broker) · [3. Connect the adapter](#3-connect-the-adapter) · [4. Add the panel](#4-add-the-panel) · [5. Install the driver](#5-install-the-driver) · [6. Install the display software](#6-install-the-display-software) · [7. Design it](#7-design-it)
<!-- /toc -->

Did the panel run something else before? Then read [Migration](Migration.md) first.

## What you need

- A Sonoff NSPanel, **EU version** (landscape, 480 × 320). The US version is not supported.
- ioBroker with an MQTT broker, e.g. the `mqtt` adapter in server/broker mode.
- For the first Tasmota flash: a USB serial adapter (3.3 V).

## 1. Flash Tasmota

Open the panel and flash Tasmota for ESP32 (`tasmota32.bin`) with the serial adapter, as described in the
[Tasmota guide for the NSPanel](https://templates.blakadder.com/sonoff_NSPanel.html). Apply the NSPanel template from
there.

Do **not** install the driver `nspanel.be` from that guide. This adapter brings its own driver.

## 2. Connect Tasmota to the broker

In Tasmota under *Configuration → MQTT*: host and port of your broker, user, password and a **topic** that is
unique per panel, e.g. `nspanel_hall`. The **full topic** must be `%prefix%/%topic%/` (the default of Tasmota).

## 3. Connect the adapter

Create an instance of the adapter. Under **Connection** choose the broker:

- **ioBroker MQTT adapter:** choose its instance (e.g. `mqtt.0`). Address, port and user come from there. If the
  instance asks for a login, enter its password here too: ioBroker never hands the password of one adapter to another.
- **External broker:** enter the URL (e.g. `mqtt://192.168.1.10:1883`), user and password.

Then save. The checklist on that page shows what is still missing.

![Connection in the admin](../img/en/admin-connection.png)

## 4. Add the panel

Under **Panels** enter the Tasmota topic from step 2. Several panels: `＋ Panel`, one per topic. The checklist shows
“Panel … reports” as soon as the panel is reachable.

## 5. Install the driver

1. In Tasmota under *Tools → Manage File System*, create the file `autoexec.be` (or edit it) with this line:
   ```
   load("nspanel-ui.be")
   ```
2. In the adapter under **Panels**, press *Update* next to *Driver*. The panel fetches `nspanel-ui.be` from the
   adapter and restarts.

If that does not work: upload [`berry/nspanel-ui.be`](../../berry/nspanel-ui.be) yourself under *Manage File System* and
restart Tasmota.

## 6. Install the display software

Under **Panels**, press *Update* next to *Display software*. This takes about 5 minutes. Do not unplug the panel
meanwhile. Afterwards the panel shows its start page.

## 7. Design it

1. Draw the [floor plan](Floor-plan.md): one tile per room.
2. Put [tiles](Tiles.md) on the room pages.
3. Add [pages](Pages.md) such as trash, energy or music.
4. Set a PIN under [Display](Display.md): without one, the service page, locks and alarm stay locked.

If something does not work, see [Troubleshooting](Troubleshooting.md).

<!-- next -->
---

[Overview](README.md) · [Migration](Migration.md) →
<!-- /next -->
