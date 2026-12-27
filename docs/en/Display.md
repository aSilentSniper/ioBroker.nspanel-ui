<!-- nav -->
[Overview](README.md) › [Design](README.md#design) › **Display** · [Deutsch](../de/Anzeige.md)
<!-- /nav -->

# Display

<!-- toc -->
**On this page:** [Accent color and language](#accent-color-and-language) · [When nobody uses the panel](#when-nobody-uses-the-panel) · [Night mode](#night-mode) · [PIN](#pin) · [Seasons](#seasons)
<!-- /toc -->

![Display in the admin](../img/en/admin-display.png)

## Accent color and language

The accent color is used for active tiles and highlights. The admin warns you if it is hard to read on the panel. The
panel language follows ioBroker, or is always German or English.

## When nobody uses the panel

| Setting | Default | Meaning |
| --- | --- | --- |
| Screensaver after | 60 s | shows clock and [weather](Weather.md), 0 = never |
| Back to the start page after | 0 | goes from a sub page to the start page, 0 = never |
| Brightness in use | 100 % | |
| Brightness in the screensaver | 8 % | 0 = display off |

The return to the start page only has an effect if it comes before the screensaver.

## Night mode

Between two times (23:00 to 06:00 by default) the display is off. Buttons and relays keep working.

- **Tapping wakes it for:** the display stays on this long, 0 = it stays dark.
- **Keep it on very dimly:** shows the screensaver very dimly instead of turning off.
- **First tap only turns on the light:** only the second tap opens the start page, so nobody switches something by
  accident in the dark.

At night, only notices of the level alarm appear.

## PIN

Four digits, valid for all panels. It protects the service page, pages with “Ask for the PIN”, the lock and the alarm.
**Without a PIN, all of these stay locked.**

## Seasons

| Lights | Snow break |
| :---: | :---: |
| ![Screensaver with lights](../img/en/panel-detail-saver-winter.png) | ![Snow break with a large clock](../img/en/panel-detail-snow.png) |

The boot animation and the screensaver decorate themselves: Christmas from December 1 to January 6, New Year's Eve on
December 31 and January 1. This includes lights, snow, and fireworks from midnight on New Year's Day until somebody taps
the panel.

You can switch everything off, always show the same occasion, or use only some parts. **Show fireworks on the panel** lets
you try it out.

<!-- next -->
---

← [Pages](Pages.md) · [Overview](README.md) · [Weather](Weather.md) →
<!-- /next -->
