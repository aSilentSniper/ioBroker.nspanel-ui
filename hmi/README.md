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

1. Change the code in `src/`. Rules: one calculation per line, variables from `Program.s`.
2. Raise the version in `src/page0.tm1.timer.txt` (`hello~…`) and `HMI_VERSION` in `src/lib/protocol.ts`.
3. Run `hmi/build.py`. It puts code, symbol fonts and pictures into `nspanel-ui.HMI` and compiles
   `nspanel-ui.tft`. It needs [nxwright](https://github.com/nixiewright/nxwright) 0.6.33
   and the installed Nextion Editor 1.68.2, which stays closed. nxwright is not on PyPI, so install it from GitHub
   into an environment of its own, outside this folder, and run the script with the Python of that environment:

   ```powershell
   python -m venv "$HOME\.venvs\nxwright"
   & "$HOME\.venvs\nxwright\Scripts\python.exe" -m pip install git+https://github.com/nixiewright/nxwright@a37bc32c8d49144fbcef96c4e753aad59547fa85
   & "$HOME\.venvs\nxwright\Scripts\python.exe" hmi\build.py
   ```
4. Commit `.HMI`, `.tft` and `src/` together.

Without nxwright: paste the code into the matching events in the Nextion Editor, then *File > TFT file output*.
New pictures go at the end, their number in the display software is their place in `icons/` by file name.

The protocol between adapter and panel is described in `docs/protocol.md` (German).
