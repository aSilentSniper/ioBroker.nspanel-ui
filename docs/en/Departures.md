<!-- nav -->
[Overview](README.md) › [Page types](README.md#page-types) › **Departures** · [Deutsch](../de/Abfahrten.md)
<!-- /nav -->

# Departures

The next connections at your stop, with delays and cancellations.

![Departures](../img/en/panel-departures.png)

`+3` is the delay in minutes. A cancelled trip is struck through.

## Data source

Choose the adapter, then the **stop** from the list. It shows all stops that are set up and turned on in the adapter.
If there is only one, it is chosen as soon as you change the adapter.

With **Enter by hand** it also works without the list:

| Source | Enter |
| --- | --- |
| dbtimetables (Deutsche Bahn) | number of the departure board: the number at the end of `dbtimetables.0.DepartureTimetable0` |
| public-transport (HAFAS, EFA, MOTIS …) | ID of the stop from `public-transport.0.Stations.<ID>.json` |

With public-transport, the stop has to deliver “Raw data of all departures” there.

## Display

- **Name of the stop:** up to about 24 characters, shown at the top right. The field grows with the name.
- **Rows:** 3 or 4.

<!-- next -->
---

← [Trash](Trash.md) · [Overview](README.md) · [Energy and wallbox](Energy-and-wallbox.md) →
<!-- /next -->
