<!-- nav -->
[Overview](README.md) › [Page types](README.md#page-types) › **Car** · [Deutsch](../de/Auto.md)
<!-- /nav -->

# Car

<!-- toc -->
**On this page:** [Any car](#any-car) · [BYD](#byd) · [Set up the BYD adapter](#set-up-the-byd-adapter) · [Car as a tile](#car-as-a-tile)
<!-- /toc -->

Charge, range and charging at a glance. Cars from BYD can be controlled too.

| Any car | BYD |
| --- | --- |
| ![Car with own datapoints](../img/en/panel-car.png) | ![BYD from above with tyre pressure and buttons](../img/en/panel-byd.png) |

## Any car

A click in the picture chooses what you set up, its fields are below. The kind of the car is to the right of the picture.

Choose the kind **Own datapoints**. Only the battery level is needed, everything else appears once it has a datapoint.

| Field | Meaning |
| --- | --- |
| Battery level | 0 to 100. Up to 15 % the car is red |
| Car is charging | `true`, or own values like `charging` |
| Cable plugged in | `true` or a number above 0 |
| Time until full | in minutes or hours |
| Lock | `true` = locked |
| Values below the car | up to four, e.g. mileage or inside temperature, red for `true` or `false` if you like |

## BYD

Choose the kind **BYD (adapter “byd”)** and click the car that was found. Vehicle number and license plate never appear on the panel.

| Door open | Other model | Climate |
| --- | --- | --- |
| ![Open door in red](../img/en/panel-detail-car-bydopen.png) | ![Neutral BYD in blue](../img/en/panel-detail-car-neutral.png) | ![Temperature and time of the climate](../img/en/panel-detail-car-running.png) |

- **Picture:** The Sealion 7 has its own, all other models show a neutral BYD. The color can be chosen. The picture needs display software (TFT) 0.10.0 or newer.
- **Tyre pressure:** below 2.3 bar it turns yellow.
- **Six places:** Each shows a button (lock, climate, seats, preheat battery, close windows, find, flash, reload), a value (inside, outside, consumption) or nothing. Not every model can preheat its battery, as far as known today the Sealion 7 cannot. The car reports the outside temperature only at times, otherwise "--" is shown.
- **Lock:** Locking works at once, unlocking needs a second tap within 4 seconds or the [PIN](Display.md#pin).
- **“sending”:** Commands go through the BYD cloud, the car answers after some seconds. Until then the page takes no other command.
- **Climate:** turns on and off, the adapter sets 21 °C and 10 minutes. The view with temperature and time only appears once the adapter has the datapoints `climateTemperature` and `climateDuration`.

## Set up the BYD adapter

You find the adapter at [TA2k/ioBroker.byd](https://github.com/TA2k/ioBroker.byd). As of December 2026:

1. **Create a second BYD account.** An account can only be signed in at one place, otherwise the adapter throws out the app on your phone. In the BYD app, share the car with a second email address.
2. Sign in to the app with the second account, set a password and **its own control PIN**. Then sign in with the first account again.
3. Enter the second account, the control PIN and the country in the adapter.
4. Do not poll too often: every request can wake the car and costs some charge.

## Car as a tile

A [tile](Tiles.md) of the kind “Page” that opens a car page shows charge, bar and range.
If the car is not locked, a red open lock appears.
While charging it is in the accent color.

![Two car tiles](../img/en/panel-car-tiles.png)

<!-- next -->
---

← [Robot vacuum](Robot-vacuum.md) · [Overview](README.md) · [Alarm page](Alarm-page.md) →
<!-- /next -->
