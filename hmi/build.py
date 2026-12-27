"""Builds the display software without the Nextion Editor's window: nspanel-ui.HMI and nspanel-ui.tft.

Takes the code from src/, the symbol fonts from fonts/ and the pictures from icons/*.png
(by file name, that is their number in the display software) and puts them into nspanel-ui.HMI.
Everything else in the project stays as it is.

Needs Python 3.11 or newer, the installed Nextion Editor 1.68.2 (the firmware comes from there) and
nxwright 0.6.33 (https://github.com/nixiewright/nxwright, Apache 2.0), installed as described in README.md

Run:  python hmi/build.py [folder]
With a folder the two files are written there and the ones in hmi/ stay untouched.
"""
import re
import subprocess
import sys
import tempfile
from pathlib import Path

HMI = Path(__file__).resolve().parent
NAME = 'nspanel-ui'
FONTS = {7: 'nspanel-icons.zi', 8: 'nspanel-mdi.zi'}
EVENTS = {'press': 'down', 'release': 'up', 'timer': 'timer'}


def nxwright(*args):
    program = Path(sys.executable).with_name('nxwright.exe' if sys.platform == 'win32' else 'nxwright')
    done = subprocess.run([str(program), *map(str, args)], capture_output=True, text=True)
    if done.returncode:
        raise SystemExit(f'nxwright {args[0]}: {done.stdout}{done.stderr}')
    return done.stdout.strip()


def source_lines(path):
    """The code of a text file, in the encoding of the project."""
    text = path.read_text(encoding='utf-8').rstrip('\n')
    return [line.encode('latin-1') for line in text.split('\n')]


def dump_line(line):
    """One line of code the way a dump writes it."""
    if all(32 <= byte < 127 for byte in line):
        return '    | ' + line.decode('ascii')
    return '    raw ' + line.hex()


def replace_event(lines, component, event, code):
    """Puts the code into an event of a component in the text of a page."""
    current = None
    for start, line in enumerate(lines):
        found = re.match(r'object \d+ (\S+)', line)
        if found:
            current = found[1]
        if current == component and line == f'  event {event}':
            end = start + 1
            while end < len(lines) and re.match(r'    (\||raw )', lines[end]):
                end += 1
            lines[start + 1:end] = [dump_line(entry) for entry in code]
            return
    raise SystemExit(f'{component}: no event {event}')


def main():
    target = Path(sys.argv[1]).resolve() if len(sys.argv) > 1 else HMI
    project = HMI / f'{NAME}.HMI'
    with tempfile.TemporaryDirectory() as temp:
        dump = Path(temp) / 'dump'
        nxwright('dump', project, dump)
        page = dump / 'pages/00-page0.txt'
        lines = page.read_text(encoding='latin-1').split('\n')
        for path in sorted((HMI / 'src').glob('page0.*.txt')):
            _, component, event, _ = path.name.split('.')
            replace_event(lines, component, EVENTS[event], source_lines(path))
        page.write_text('\n'.join(lines), encoding='latin-1', newline='\n')
        program = b'\r\n'.join(source_lines(HMI / 'src/Program.s'))
        old = (dump / 'program.s').read_bytes()
        if old.replace(b'\r\n', b'\n').rstrip(b'\n') != program.replace(b'\r\n', b'\n'):
            (dump / 'program.s').write_bytes(program)
        for number, name in FONTS.items():
            (dump / f'fonts/{number:02}.zi').write_bytes((HMI / 'fonts' / name).read_bytes())
        pictures = sorted((HMI / 'icons').glob('*.png'))
        for number, picture in enumerate(pictures):
            (dump / f'images/{number:04}.png').write_bytes(picture.read_bytes())
        built = Path(temp) / f'{NAME}.HMI'
        print(nxwright('write', project, dump, built))
        if not built.exists():
            built = project
        compiled = Path(temp) / f'{NAME}.tft'
        nxwright('compile', built, compiled)
        nxwright('tft-read', compiled)
        new_project, new_tft = built.read_bytes(), compiled.read_bytes()
    target.mkdir(parents=True, exist_ok=True)
    (target / f'{NAME}.HMI').write_bytes(new_project)
    (target / f'{NAME}.tft').write_bytes(new_tft)
    print(f'{len(pictures)} pictures, {len(new_tft)} bytes: {target / f"{NAME}.tft"}')


main()
