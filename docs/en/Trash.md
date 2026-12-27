<!-- nav -->
[Overview](README.md) › [Page types](README.md#page-types) › **Trash** · [Deutsch](../de/Muell.md)
<!-- /nav -->

# Trash

The page shows the next pickups and reminds you the evening before.

![Reminder the evening before](../img/en/panel-trash-tomorrow.png)

## What you need

The adapter [trashschedule](https://github.com/klein0r/ioBroker.trashschedule) with a calendar set up. The names and
colors of the bins come from there.

## Settings

| Field | Meaning |
| --- | --- |
| Instance of trashschedule | e.g. `trashschedule.0` |
| Bins | show only these, empty = all. Names as in trashschedule |
| Rows in the list | 3 or 4 |
| Big card | highlights a pickup today or tomorrow |
| “Put out” button | ends the reminder until the bin has been emptied |
| Reminder from | time on the day before, 18:00 by default |
| “out by …” | time on the card, 6:00 by default |

With **Open by itself on an event**, the page appears as soon as a pickup is due. At night the panel stays dark.

If nothing is due, the page only shows the list:

![List of the next pickups](../img/en/panel-trash.png)

<!-- next -->
---

← [Notices](Notices.md) · [Overview](README.md) · [Departures](Departures.md) →
<!-- /next -->
