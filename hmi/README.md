# Display software (Nextion / TJC)

The display software of the NSPanel, built from scratch for this adapter
(no files from other NSPanel projects, see `docs/protocol.md`, section "Lizenzen").

| Path | Content |
| --- | --- |
| `nspanel-ui.HMI` | Project for the Nextion Editor. One page (`page0`); everything visible is drawn from messages of the adapter. |
| `nspanel-ui.tft` | Compiled display software. The adapter ships it and updates the panel with it. |
| `src/` | The code of the project as text, so changes can be read in Git: `Program.s` (start-up, global variables) and the events of `page0` (`page0.<component>.<event>.txt`, e.g. `tm0.timer` parses the messages). |
| `fonts/` | Fonts as `.zi` for the editor, generated from Manrope and Barlow Condensed (SIL Open Font License 1.1) and the symbol fonts. |
| `icons/` | Weather and menu pictures, and the scripts that build the symbol fonts (Material Design Icons, Apache 2.0). |

Licenses of the fonts and symbols: `admin/fonts/` (OFL-Manrope.txt, OFL-Barlow.txt, LICENSE-MDI.txt).

## Changing the display software

1. Change the code in `src/` and paste it into the matching event in the Nextion Editor
   (the editor does not import text files). Keep both in sync.
2. Rules of the code: one calculation per line, variables from `Program.s`.
3. Raise the version in the project and `HMI_VERSION` in `src/lib/protocol.ts`.
4. *File > TFT file output*, save as `nspanel-ui.tft`.
5. Commit `.HMI`, `.tft` and `src/` together.

The protocol between adapter and panel is described in `docs/protocol.md` (German).
