<!-- nav -->
[Overview](README.md) › [Technology](README.md#technology) › **Troubleshooting** · [Deutsch](../de/Fehlersuche.md)
<!-- /nav -->

# Troubleshooting

<!-- toc -->
**On this page:** [Connection](#connection) · [Updates](#updates) · [Operation](#operation) · [Help](#help)
<!-- /toc -->

First look at **Connection** and **Panels** in the admin: the lists there show which step is still missing.

## Connection

| Problem | Check |
| --- | --- |
| Panel does not report | Same topic in Tasmota (console: `Topic`) and in the adapter? Full topic (console: `FullTopic`) set to `%prefix%/%topic%/`? Tasmota connected to the same broker? |
| Broker disconnected | Is the instance of the MQTT adapter running? If it asks for a login, its password has to be entered here too. |
| Panel stays on the waiting screen | Driver loaded? Tasmota console: `NspInfo`. |
| Nothing arrives from the display | Swap `PIN_RX` and `PIN_TX` at the top of `nspanel-ui.be`. |

## Updates

| Problem | Check |
| --- | --- |
| Update does not start | Port 8099 (setting *Port* under Connection) open in the firewall? With Docker, set the *Address of the ioBroker server*. |
| Update of Tasmota fails | Does the panel have internet access? |

## Operation

| Problem | Check |
| --- | --- |
| Changes do not appear | Saved in the admin? |
| Taps miss their target | [Measure the touch](Several-panels.md#measuring-the-touch) |
| Service page, lock or alarm stay locked | Set a [PIN](Display.md#pin) under Display. |
| A tile is dimmed | It has no function yet, see [Floor plan](Floor-plan.md#what-a-tap-does). |
| A button or value is missing | Its datapoint is not set. |
| Shutter says OPEN but is closed | Switch on [Count the other way round](Shutters-and-screen.md#shutters). |
| Temperature at the panel too high | Temperature correction under [Panels](Several-panels.md#settings-per-panel) |
| Energy page stutters | Switch off *Move the dashes*. |

## Help

If you are stuck, open an [issue on GitHub](https://github.com/aSilentSniper/ioBroker.nspanel-ui/issues). Helpful details
are the versions of the adapter, driver, display software and Tasmota, and the log of the instance. Remove passwords from
it first.

<!-- next -->
---

← [Updates and backup](Updates-and-backup.md) · [Overview](README.md)
<!-- /next -->
