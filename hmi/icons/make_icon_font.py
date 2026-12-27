"""Builds the icon font for symbols on the accent color (needs: pip install fonttools skia-pathops picosvg).

Pictures on the panel cannot change their background, a font is drawn in any color.
Same paths as make_menu_icons.py and make_icons.py (Lucide-style outline, ISC license).

Run:  python make_icon_font.py
Result: ../fonts/nspanel-icons.ttf, one font cell of 32x32 px:
  A..G  menu symbols, 28 px, in the order of PAGE_ICONS: bin, car, bolt, wifi, train, note, grid
  H..O  weather symbols, 32 px, in the order of SYMBOLS: sun, moon, partly, cloud, fog, rain, snow, thunder
"""
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.cu2quPen import Cu2QuPen
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.svgLib.path import parse_path
from picosvg.svg import SVG
import pathops

UNITS = 1024
CELL = 32
NAME = 'NSPanel Icons'

CLOUD = 'M7 15h10a4 4 0 0 0 .5-8A6 6 0 0 0 6 6.5 4.3 4.3 0 0 0 7 15z'
BIG_CLOUD = 'M7 18h10a4 4 0 0 0 .5-8A6 6 0 0 0 6 9.5 4.3 4.3 0 0 0 7 18z'
CLOUD_OPEN = 'M4 14.899A7 7 0 1 1 15.71 8h1.79a4.5 4.5 0 0 1 2.5 8.242'

# (glyph, size in px, path)
SYMBOLS = [
    ('A', 28, 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6'),
    ('B', 28, 'M5 17h14M6 17l1.5-6h9L18 17M7 17v2M17 17v2M9 14h.01M15 14h.01'),
    ('C', 28, 'M13 3L5 14h6l-1 7 8-11h-6z'),
    ('D', 28, 'M3 9a14 14 0 0118 0M6 12.5a9 9 0 0112 0M9 16a4.5 4.5 0 016 0M12 19.5h.01'),
    ('E', 28, 'M7 3h10a2 2 0 012 2v10a3 3 0 01-3 3H8a3 3 0 01-3-3V5a2 2 0 012-2zM5 10h14M8 21l2-3M16 21l-2-3'),
    ('F', 28, 'M9 18V6l10-2v12M9 18a3 3 0 11-3-3 3 3 0 013 3zM19 16a3 3 0 11-3-3 3 3 0 013 3z'),
    ('G', 28, 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z'),
    ('H', 32, 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2'
              'M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4'),
    ('I', 32, 'M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z'),
    ('J', 32, 'M12 2v2M4.93 4.93l1.41 1.41M20 12h2M19.07 4.93l-1.41 1.41M15.947 12.65a4 4 0 0 0-5.925-4.128'
              'M13 22H7a5 5 0 1 1 4.9-6H13a3 3 0 0 1 0 6Z'),
    ('K', 32, BIG_CLOUD),
    ('L', 32, CLOUD_OPEN + 'M16 17H7M17 21H9'),
    ('M', 32, CLOUD + 'M8 18l-1 3M12 18l-1 3M16 18l-1 3'),
    ('N', 32, CLOUD_OPEN + 'M8 15h.01M8 19h.01M12 17h.01M12 21h.01M16 15h.01M16 19h.01'),
    ('O', 32, 'M6 16.326A7 7 0 1 1 15.71 8h1.79a4.5 4.5 0 0 1 .5 8.973M13 12l-3 5h4l-3 5'),
]


def outline(path):
    """Turns the stroked path into one filled outline in the 24 x 24 box."""
    svg = SVG.fromstring(
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="{path}" fill="none" stroke="#000" '
        'stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>'
    ).topicosvg()
    union = pathops.Path()
    for shape in svg.shapes():
        parse_path(shape.as_path().d, union.getPen())
    union.simplify(fix_winding=True)
    return union


def glyph(path, size):
    """Places the symbol centered in the cell of the font, as quadratic TrueType outline."""
    scale = UNITS / CELL * size / 24
    offset = UNITS * (CELL - size) / CELL / 2
    pen = TTGlyphPen(None)
    target = TransformPen(Cu2QuPen(pen, 1.0, reverse_direction=True), (scale, 0, 0, -scale, offset, UNITS - offset))
    outline(path).draw(target)
    return pen.glyph()


def main():
    glyphs = {'.notdef': TTGlyphPen(None).glyph(), 'space': TTGlyphPen(None).glyph()}
    cmap = {32: 'space'}
    for char, size, path in SYMBOLS:
        glyphs[char] = glyph(path, size)
        cmap[ord(char)] = char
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
    font.save('../fonts/nspanel-icons.ttf')
    print(f'{len(SYMBOLS)} symbols written')


main()
