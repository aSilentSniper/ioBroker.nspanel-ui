"""Builds the symbol font of the panel from Material Design Icons (Apache 2.0, https://pictogrammers.com).

Needs: pip install fonttools, and the paths of the icons: npm pack @mdi/js, unpack it.

Run:  python make_mdi_font.py <path to package/mdi.js>
Result: ../fonts/nspanel-mdi.ttf, one font cell of 32x32 px, one letter per symbol.
Names and letters come from src/lib/symbols.ts, which the adapter uses to find the letters.
"""
import re
import sys
from pathlib import Path

from fontTools.fontBuilder import FontBuilder
from fontTools.pens.cu2quPen import Cu2QuPen
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.svgLib.path import parse_path

UNITS = 1024
NAME = 'NSPanel MDI'
FIRST = 0x21
SKIPPED = {0x22, 0x5c, 0x7c, 0x7e, 0x7f, 0xa0, 0xad}
GAP = range(0x80, 0xa0)


def symbols():
    """Names in the order of src/lib/symbols.ts."""
    source = (Path(__file__).parent / '../../src/lib/symbols.ts').read_text(encoding='utf-8')
    block = re.search(r'SYMBOLS = \[(.*?)\] as const', source, re.S).group(1)
    return re.findall(r"'([a-z0-9-]+)'", block)


def codes(count):
    """Letters of the font, skipped the same way as in symbols.ts."""
    result = []
    code = FIRST
    while len(result) < count:
        if code not in SKIPPED and code not in GAP:
            result.append(code)
        code += 1
    if result[-1] > 0xff:
        raise SystemExit(f'{count} symbols do not fit into one byte')
    return result


def icon_paths(path):
    """Paths of all icons by name: mdiLightbulbOutline becomes lightbulb-outline."""
    text = Path(path).read_text(encoding='utf-8')
    found = {}
    for name, data in re.findall(r'mdi([A-Z0-9][A-Za-z0-9]*)\s*=\s*"([^"]+)"', text):
        key = re.sub(r'(?<!^)([A-Z]|(?<![0-9])[0-9])', r'-\1', name).lower()
        found[key] = data
    return found


def glyph(path):
    """The 24 x 24 box of the icon fills the cell of the font."""
    scale = UNITS / 24
    pen = TTGlyphPen(None)
    target = TransformPen(Cu2QuPen(pen, 1.0, reverse_direction=True), (scale, 0, 0, -scale, 0, UNITS))
    parse_path(path, target)
    return pen.glyph()


def main():
    names = symbols()
    paths = icon_paths(sys.argv[1])
    missing = [name for name in names if name not in paths]
    if missing:
        raise SystemExit(f'not in this version of the icons: {missing}')
    glyphs = {'.notdef': TTGlyphPen(None).glyph(), 'space': TTGlyphPen(None).glyph()}
    cmap = {32: 'space'}
    for name, code in zip(names, codes(len(names))):
        key = f'u{code:04X}'
        glyphs[key] = glyph(paths[name])
        cmap[code] = key
    font = FontBuilder(UNITS, isTTF=True)
    font.setupGlyphOrder(list(glyphs))
    font.setupCharacterMap(cmap)
    font.setupGlyf(glyphs)
    # the left edge of every symbol: with 0 Windows moves narrow symbols to the left
    font.setupHorizontalMetrics({name: (UNITS, getattr(shape, 'xMin', 0)) for name, shape in glyphs.items()})
    font.setupHorizontalHeader(ascent=UNITS, descent=0)
    # Windows refuses a font without all these names, the regular flag and a code page
    font.setupNameTable({
        'familyName': NAME,
        'styleName': 'Regular',
        'uniqueFontIdentifier': f'{NAME} 1.0',
        'fullName': NAME,
        'version': 'Version 1.000',
        'psName': NAME.replace(' ', '') + '-Regular',
    })
    font.setupOS2(
        sTypoAscender=UNITS, sTypoDescender=0, usWinAscent=UNITS, usWinDescent=0,
        fsSelection=0x40, ulCodePageRange1=1, ulUnicodeRange1=1,
    )
    font.setupPost()
    font.save(Path(__file__).parent / '../fonts/nspanel-mdi.ttf')
    print(f'{len(names)} symbols written')


main()
