"""Renders the weather symbols for the screensaver as PNGs (needs Playwright with Chromium).

Style: outline icons like the design draft (Lucide-style paths, ISC license).
Run:  python make_icons.py
Result, in picture-id order (file names sort the same way):
  w00..w07  48x48 on the card color      (ids 0-7,  big symbol)
  w08..w15  32x32 on the card color      (ids 8-15, forecast)
  w16..w23  32x32 dark on the accent     (ids 16-23, forecast "today")
"""
from playwright.sync_api import sync_playwright

CARD = '#1A1D23'
ACCENT = '#FF6B2C'
DARK = '#111111'
WHITE = '#F2F3F5'
YELLOW = '#FFD60A'
BLUE = '#5AC8FA'
GRAY = '#A7ADB8'

CLOUD = 'M7 15h10a4 4 0 0 0 .5-8A6 6 0 0 0 6 6.5 4.3 4.3 0 0 0 7 15z'
BIG_CLOUD = 'M7 18h10a4 4 0 0 0 .5-8A6 6 0 0 0 6 9.5 4.3 4.3 0 0 0 7 18z'
# (name, [(path, color key)]) color key: 'main' = symbol color, otherwise fixed color
SYMBOLS = [
    ('sun', [('M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z', YELLOW), ('M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4', YELLOW)]),
    ('moon', [('M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z', WHITE)]),
    ('partly', [('M12 2v2M4.93 4.93l1.41 1.41M20 12h2M19.07 4.93l-1.41 1.41M15.947 12.65a4 4 0 0 0-5.925-4.128', YELLOW),
                ('M13 22H7a5 5 0 1 1 4.9-6H13a3 3 0 0 1 0 6Z', WHITE)]),
    ('cloud', [(BIG_CLOUD, WHITE)]),
    ('fog', [('M4 14.899A7 7 0 1 1 15.71 8h1.79a4.5 4.5 0 0 1 2.5 8.242', WHITE), ('M16 17H7M17 21H9', GRAY)]),
    ('rain', [(CLOUD, BLUE), ('M8 18l-1 3M12 18l-1 3M16 18l-1 3', BLUE)]),
    ('snow', [('M4 14.899A7 7 0 1 1 15.71 8h1.79a4.5 4.5 0 0 1 2.5 8.242', WHITE), ('M8 15h.01M8 19h.01M12 17h.01M12 21h.01M16 15h.01M16 19h.01', WHITE)]),
    ('thunder', [('M6 16.326A7 7 0 1 1 15.71 8h1.79a4.5 4.5 0 0 1 .5 8.973', WHITE), ('M13 12l-3 5h4l-3 5', YELLOW)]),
]


def svg(parts, size, bg, dark):
    paths = ''.join(
        f'<path d="{d}" stroke="{DARK if dark else c}"/>' for d, c in parts
    )
    return (f'<html><body style="margin:0;background:{bg}">'
            f'<svg width="{size}" height="{size}" viewBox="0 0 24 24" fill="none" stroke-width="1.8" '
            f'stroke-linecap="round" stroke-linejoin="round">{paths}</svg></body></html>')


with sync_playwright() as p:
    browser = p.chromium.launch()
    jobs = [(0, 48, CARD, False), (8, 32, CARD, False), (16, 32, ACCENT, True)]
    for base, size, bg, dark in jobs:
        page = browser.new_page(viewport={'width': size, 'height': size}, device_scale_factor=1)
        for i, (name, parts) in enumerate(SYMBOLS):
            page.set_content(svg(parts, size, bg, dark))
            page.screenshot(path=f'w{base + i:02d}_{name}_{size}{"_dark" if dark else ""}.png')
    browser.close()
print('24 pictures written')
