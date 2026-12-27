<!-- nav -->
[Overview](README.md) › [Page types](README.md#page-types) › **Schedule** · [Deutsch](../de/Zeitplan.md)
<!-- /nav -->

# Schedule

Switching times that the adapter runs itself.

![Schedule](../img/en/panel-schedule.png)

A switching time sets a datapoint to a value at a certain time on the chosen days, for example the coffee machine to
`true` at 6:30.

## Changing it on the panel

The switch on the right turns a time on or off. A tap on the row opens it: the time in steps of 1 hour or 15 minutes, and
the days. From five switching times on, the button at the top right turns pages.

![Changing a switching time on the panel](../img/en/panel-detail-schedule.png)

What was changed on the panel takes precedence over the values in the admin. The changes are stored in
`panels.<id>.schedules`. Write `{}` there and restart the adapter to get the values of the admin back.

The switching times only run while the adapter is running.

<!-- next -->
---

← [Chart](Chart.md) · [Overview](README.md) · [Service page](Service-page.md) →
<!-- /next -->
