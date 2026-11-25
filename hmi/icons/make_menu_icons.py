"""Renders the menu symbols (Lucide-style outline, ISC license) as PNGs (needs Playwright with Chromium).

Run:  python make_menu_icons.py
Result, in picture-id order (the names sort after the weather symbols):
  z00..z06  28x28 muted on the tile color   (ids 24-30)
  z07..z13  28x28 dark on the accent color  (ids 31-37, tile that needs attention)
Order of the symbols: bin, car, bolt, wifi, train, note, grid
"""
from playwright.sync_api import sync_playwright

TILE = '#1A1D23'
ACCENT = '#FF6B2C'
MUTED = '#A7ADB8'
DARK = '#111111'

SYMBOLS = [
    ('bin', 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6'),
    ('car', 'M5 17h14M6 17l1.5-6h9L18 17M7 17v2M17 17v2M9 14h.01M15 14h.01'),
    ('bolt', 'M13 3L5 14h6l-1 7 8-11h-6z'),
    ('wifi', 'M3 9a14 14 0 0118 0M6 12.5a9 9 0 0112 0M9 16a4.5 4.5 0 016 0M12 19.5h.01'),
    ('train', 'M7 3h10a2 2 0 012 2v10a3 3 0 01-3 3H8a3 3 0 01-3-3V5a2 2 0 012-2zM5 10h14M8 21l2-3M16 21l-2-3'),
    ('note', 'M9 18V6l10-2v12M9 18a3 3 0 11-3-3 3 3 0 013 3zM19 16a3 3 0 11-3-3 3 3 0 013 3z'),
    ('grid', 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z'),
]
SIZE = 28


def svg(path, color, bg):
    return (f'<html><body style="margin:0;background:{bg}">'
            f'<svg width="{SIZE}" height="{SIZE}" viewBox="0 0 24 24" fill="none" stroke="{color}" stroke-width="2" '
            f'stroke-linecap="round" stroke-linejoin="round"><path d="{path}"/></svg></body></html>')


with sync_playwright() as p:
    browser = p.chromium.launch()
    page = browser.new_page(viewport={'width': SIZE, 'height': SIZE}, device_scale_factor=1)
    for base, color, bg in [(0, MUTED, TILE), (7, DARK, ACCENT)]:
        for i, (name, path) in enumerate(SYMBOLS):
            page.set_content(svg(path, color, bg))
            page.screenshot(path=f'z{base + i:02d}_{name}_{SIZE}{"_dark" if base else ""}.png')
    browser.close()
print('14 pictures written')
