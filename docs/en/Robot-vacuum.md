<!-- nav -->
[Overview](README.md) › [Page types](README.md#page-types) › **Robot vacuum** · [Deutsch](../de/Saugroboter.md)
<!-- /nav -->

# Robot vacuum

<!-- toc -->
**On this page:** [Valetudo](#valetudo) · [Any other robot](#any-other-robot) · [Rooms as tiles](#rooms-as-tiles)
<!-- /toc -->

Tap rooms, start cleaning, see the status.

The page looks different depending on the robot: Valetudo has its own layout, and what your robot does not report is left
out. Eight rooms fit on one page, after that the panel turns pages.

## Valetudo

| Rooms and cleaning | Care |
| --- | --- |
| ![Valetudo: rooms, mode, suction, water](../img/en/panel-robot.png) | ![Valetudo: care](../img/en/panel-detail-robot-care.png) |

1. Switch on MQTT in Valetudo, and the map data for MQTT as well.
2. On the page, choose **Valetudo (via MQTT)** as the kind of robot.
3. Click the robot that was found, or choose any of its datapoints.

Rooms, suction, water, mode and care then come by themselves. New rooms appear automatically.
If your robot does not report one of these, for example water, that button is left out.

## Any other robot

| With status, battery and buttons | Only a push button per room |
| --- | --- |
| ![Robot with status](../img/en/panel-detail-robot-own.png) | ![Robot without status](../img/en/panel-detail-robot-simple.png) |

Choose **Own datapoints** as the kind of robot. A tap on a room starts it at once.

| Field | Meaning |
| --- | --- |
| Rooms | one datapoint per room that starts cleaning. Without a value of your own, `true` is written for a moment |
| Status | words are recognized, and so are the numbers of Xiaomi and Roborock. Otherwise enter your own values |
| Battery, current room, error text | optional |
| Pause, Resume, Stop, To the dock | each button only appears with a datapoint |

Without a status, the page shows the room that was started last.

## Rooms as tiles

Tiles of the type “Button” offer the rooms and buttons of the robot. **＋ Tile page with buttons** creates all of them at
once.

<!-- next -->
---

← [Network](Network.md) · [Overview](README.md) · [Alarm page](Alarm-page.md) →
<!-- /next -->
