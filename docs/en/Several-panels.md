<!-- nav -->
[Overview](README.md) › [Technology](README.md#technology) › **Several panels** · [Deutsch](../de/Mehrere-Panels.md)
<!-- /nav -->

# Several panels

<!-- toc -->
**On this page:** [Adding a panel](#adding-a-panel) · [Shared or own](#shared-or-own) · [Settings per panel](#settings-per-panel) · [Measuring the touch](#measuring-the-touch)
<!-- /toc -->

One instance controls as many panels as you like, all over the same broker.

![Panels in the admin](../img/en/admin-panels.png)

## Adding a panel

- **＋ Panel** adds an empty one, **＋ Copy** takes over the settings of an existing one.
- Every panel needs its own topic in Tasmota.
- Driver and display software are installed per panel, see [Setup](Setup.md#5-install-the-driver).

## Shared or own

Floor plan, pages, display and weather apply to all panels at first. At the top of each area you switch from **Shared** to
**Only for “…”**; this panel then has its own settings there. Going back to Shared discards them.

PIN, language and seasons always apply to all panels.

## Settings per panel

| Field | Meaning |
| --- | --- |
| Name | any name you like |
| Panel topic | the topic from Tasmota |
| Start page | floor plan, menu or a page |
| Temperature correction | the sensor sits behind the display and reads too high, e.g. `-2` |
| Touch correction X and Y | if taps miss their target |

## Measuring the touch

If the panel does not react where you tap: under *Status and update*, press **Measure touch** and tap five crosses on the
panel. It then shows the correction to enter here.

<!-- next -->
---

← [Service page](Service-page.md) · [Overview](README.md) · [Buttons and relays](Buttons-and-relays.md) →
<!-- /next -->
