<!-- nav -->
[Overview](README.md) › [Technology](README.md#technology) › **Updates and backup** · [Deutsch](../de/Updates-und-Sicherung.md)
<!-- /nav -->

# Updates and backup

## Updates

In the admin, **Panels → Status and update** shows what is installed and whether there is something new. The header of the
admin also tells you when an update is available, and ioBroker reports it once with its bell. The notification disappears
by itself after the update.

| Part | Duration | Source |
| --- | --- | --- |
| Display software | about 5 minutes | the adapter |
| Driver | less than 1 minute, the panel restarts | the adapter |
| Tasmota | 1 to 2 minutes | `ota.tasmota.com`, the panel needs internet access for it |

**Do not disconnect the panel from power meanwhile.** If the Wi-Fi drops, the update of the display software continues
afterwards.

After an update of the adapter, have a look at this page: new functions sometimes need the new display software or driver,
too.

### Network

The panel fetches the files from the adapter over HTTP, on port 8099 by default. The port has to be open in the firewall.
With Docker, also enter the *Address of the ioBroker server* under **Connection** and publish the port.

## Backup

Under **Import / Export** you save panels, floor plan, pages, display, notices and weather as a file.

- Connection, passwords and PIN are **not included**.
- An import first checks the file and then asks you. It replaces the areas contained in the file.
- The import takes effect when you **save**.

<!-- next -->
---

← [Datapoints](Datapoints.md) · [Overview](README.md) · [Troubleshooting](Troubleshooting.md) →
<!-- /next -->
