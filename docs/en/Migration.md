<!-- nav -->
[Overview](README.md) › [First steps](README.md#first-steps) › **Migration** · [Deutsch](../de/Umstieg.md)
<!-- /nav -->

# Migration

## From nspanel-lovelace-ui

Tasmota is already on the panel, so there is no soldering and no serial flashing. Pages and settings can **not** be
taken over, you create them again in the admin.

1. **Turn off the old one:** In ioBroker stop the script `NsPanelTs` of this panel; with the adapter
   `nspanel-lovelace-ui` remove the panel there or stop the instance. Otherwise both send to the same panel. Delete the
   script only when everything works.
2. **Reset Tasmota:** The guides of nspanel-lovelace-ui change the full topic to `SmartHome/%topic%/%prefix%/`. With
   that, the panel never reports here. Enter in the Tasmota console:
   ```
   Backlog Rule2 0; FullTopic %prefix%/%topic%/
   ```
   `Rule2 0` turns off the old rule for the two buttons. If you have a rule of your own there, leave that part out.
3. **Replace the old driver:** Under *Tools → Manage File System* open the file `autoexec.be`, delete its **whole**
   content (that is the old driver) and save only this line:
   ```
   load("nspanel-ui.be")
   ```
   If there is a file `autoexec.bec`, delete it.
4. **In the adapter under Connection:** Choose the broker Tasmota is already connected to (see
   [step 3](Setup.md#3-connect-the-adapter)) and save.
5. **In the adapter under Panels:**
   - **Name:** any name, e.g. `Hall`.
   - **Panel topic:** exactly the topic from Tasmota (console: `Topic`), e.g. `NSPanel_1`. Only this word, without
     `mqtt.0`, `SmartHome`, `cmnd` or `tele`.
   - Everything else can stay as it is for now. **Save.**
   - After about a minute, *Status and update* shows *online*.
6. **Driver:** Press the button next to *Driver* there. The panel restarts, then the version is shown.
7. **Display software:** Press the button and wait about 5 minutes, do not unplug the panel. It overwrites the old
   interface.

**Back to nspanel-lovelace-ui:** Delete this panel in the adapter or stop the instance, then set up driver, full topic
and display software again with the [guide of nspanel-lovelace-ui](https://github.com/joBr99/nspanel-lovelace-ui).

## From the original firmware (Sonoff)

- Tasmota replaces the Sonoff firmware. The panel disappears from the **eWeLink app**, along with its scenes and
  schedules. Write down what you need beforehand.
- **Backup:** If you may want to go back, read the memory of the ESP32 with the serial adapter before flashing (with
  [esptool](https://docs.espressif.com/projects/esptool/en/latest/esp32/esptool/basic-commands.html)) and keep the file:
  ```
  esptool --port COM3 read-flash 0 ALL nspanel-original.bin
  ```
  Replace `COM3` with your port. The file contains your Wi-Fi password, so do not pass it on.
- The backup does **not** contain the interface in the display. Step 6 of the setup overwrites it, and it cannot be read out.
- Then continue with the [setup](Setup.md#1-flash-tasmota) from step 1.

In the adapter you set only two things under **Panels**: a **name** and the **panel topic** from Tasmota (step 2). Then
save, and install driver and display software. The list on that page always shows the next step.

<!-- next -->
---

← [Setup](Setup.md) · [Overview](README.md) · [Using the panel](Using-the-panel.md) →
<!-- /next -->
