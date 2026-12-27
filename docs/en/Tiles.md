<!-- nav -->
[Overview](README.md) › [Design](README.md#design) › **Tiles** · [Deutsch](../de/Kacheln.md)
<!-- /nav -->

# Tiles

<!-- toc -->
**On this page:** [Adding a tile](#adding-a-tile) · [The types](#the-types) · [Good to know](#good-to-know) · [Light](#light) · [Shutter](#shutter) · [Button](#button) · [Fan](#fan) · [Select](#select) · [Timer](#timer) · [Lock](#lock) · [Value](#value)
<!-- /toc -->

Room pages and tile pages hold tiles: six per page on up to 4 pages, so 24 in all.

![Room page with six tiles](../img/en/panel-room.png)

## Adding a tile

![Room page in the admin](../img/en/admin-room.png)

1. Open a room page (in the [floor plan](Floor-plan.md)) or a tile page (under [Pages](Pages.md)).
2. Click an empty place and choose the type.
3. Choose the datapoint. Title, second line and symbol are optional.
4. Save.

**＋ Page** adds another page with six places. Empty pages do not appear on the panel.

## The types

| Type | Datapoint | Tap | Long press |
| --- | --- | --- | --- |
| Light | true/false, several lamps possible | switches all of them | brightness, color temperature, color |
| Socket | true/false, power in watts if you like | switches all of them | |
| Shutter | position 0 to 100 (100 = open) | ▲ opens, ▼ closes | position, stop, slats |
| Heating | target temperature | − and + in steps of 0.5° | thermostat page |
| Music | playback true/false | pause/play or music page | |
| Screen | true = down | toggles, or opens the screen page | |
| Windows | window contacts, `true` = open | display only | |
| Value | any datapoint | display only | |
| Switch | any true/false datapoint | toggles | |
| Button | scene, push button, own value | triggers it | |
| Fan | true/false, level | switches | up to 5 levels |
| Select | datapoint with fixed values | opens the selection | |
| Timer | none needed | opens the timer | |
| Lock | `true` = locked | opens the controls | |
| Page | none, shows the status of the page | opens the page | |

![Tile page with fan, selection, timer and lock](../img/en/panel-tiles.png)

## Good to know

### Light

For the details, also enter the datapoints for brightness, color temperature or color. If your lamp counts brightness up
to 254, enter that under **Brightness: value for 100 %**. Color works as hue from 0 to 360 or as `#rrggbb`.

### Shutter

If your shutter has its own datapoint for moving, enter it under **Set position**. Stop and slats only appear with a
datapoint.

![Details of a shutter](../img/en/panel-detail-shutter.png)

### Button

A tap writes `true` for a moment, then `false` again. With **Written value** it writes that value instead, such as a
number or a text, and the value stays. If you have a [robot vacuum page](Robot-vacuum.md), you can choose its rooms and
buttons right here.

### Fan

Up to 5 levels. **Level counts** sets whether the datapoint counts the levels (1, 2, 3) or expects percent.

![Levels of a fan](../img/en/panel-detail-fan.png)

### Select

Up to 8 options, one per line: `value=text`, for example `1=Television`. If you leave the field empty, the tile takes the
values of the datapoint.

![Selecting a source](../img/en/panel-detail-select.png)

### Timer

Start value from 1 to 999 minutes. At the end the panel beeps and shows a notice. If you enter a datapoint, it is then
set to `true`.

![Running timer](../img/en/panel-detail-timer.png)

### Lock

Locking always works, unlocking asks for the [PIN](Display.md#pin). With a door opener datapoint there is also the button
OPEN DOOR.

![Controls of a lock](../img/en/panel-detail-lock.png)

### Value

The unit and 0 to 3 decimals can be set. W becomes kW from 1000 on.

<!-- next -->
---

← [Floor plan](Floor-plan.md) · [Overview](README.md) · [Pages](Pages.md) →
<!-- /next -->
