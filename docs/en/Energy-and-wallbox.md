<!-- nav -->
[Overview](README.md) › [Page types](README.md#page-types) › **Energy and wallbox** · [Deutsch](../de/Energie-und-Wallbox.md)
<!-- /nav -->

# Energy and wallbox

<!-- toc -->
**On this page:** [Four looks](#four-looks) · [Settings](#settings) · [Wallbox](#wallbox)
<!-- /toc -->

Sun, storage, grid, house and car on one page. Nothing is mandatory: what has no datapoint is left out on the panel.

## Four looks

| House | Energy flow |
| --- | --- |
| ![Drawn house](../img/en/panel-energy-house.png) | ![Energy flow](../img/en/panel-energy-flow.png) |

| Tiles with the course of the day | Grid and phases |
| --- | --- |
| ![Tiles](../img/en/panel-energy-tiles.png) | ![Grid and phases](../img/en/panel-energy-grid.png) |

This is the energy flow with only sun and grid:

![Energy flow without storage and car](../img/en/panel-detail-energy-small.png)

## Settings

![Energy page in the admin](../img/en/admin-energy.png)

Choose the look on the right, then click a device in the preview and enter its datapoints below.

| Device | Datapoints |
| --- | --- |
| Sun | power of the PV system, produced today |
| Storage | power, charge in % |
| Grid | power at the grid connection, fed in today |
| House | consumption, consumed today |
| Car | power, charged today, or the values of a wallbox page |

- **Unit of the powers:** W or kW, for all datapoints of the page.
- **A positive value means:** import or export, charging or supplying. The text below the field says what the value means
  right now, so you see at once whether it is correct.
- **Consumption of the house:** if empty, it is calculated from the other devices. If your meter includes the car, switch
  on **Consumption includes the car**.
- **Course of the day** (only “Tiles with the course of the day”): for the curve, the power has to be recorded in `history`, `influxdb` or `sql`.
- **Cost** (only “Grid and phases”): a datapoint of its own or a price per kWh. The panel font has no euro sign, hence “EUR”.
- **Phases** (only “Grid and phases”): up to three, with a setting for the watts of a full bar.
- **Move the dashes** (only “House” and “Energy flow”): switch this off if the panel stutters.
- **Tap opens:** every device can open another page.

## Wallbox

| With all values | Power only, no car |
| --- | --- |
| ![Wallbox while charging](../img/en/panel-wallbox.png) | ![Wallbox without a car](../img/en/panel-detail-wallbox.png) |

The big tile shows the state: CHARGING, READY, PAUSED, NOT AUTHORIZED, ERROR or NOT CONNECTED. Paused, not authorized and
error only exist with a charging state that reports them.

| Field | Meaning |
| --- | --- |
| Charging power | in W or kW |
| Charging state | number or letter. Presets: Weidmüller AC SMART, A to F (IEC 61851), own values |
| Car connected, Charging | true/false, if there is no charging state. Without “Charging”, more than 100 W counts as charging |
| Charged energy | in kWh, Wh or mWh |
| Duration | in minutes or seconds |
| Allow charging | datapoint for the button: true/false or a number, 0 stops |

<!-- next -->
---

← [Departures](Departures.md) · [Overview](README.md) · [Shutters and screen](Shutters-and-screen.md) →
<!-- /next -->
