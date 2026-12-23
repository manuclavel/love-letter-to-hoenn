"""Only serve the compiled web assets. No raw decompilation files."""
from pathlib import Path
from cache import cache

# Deliberate allowlist used by both the local server and the Pages exporter.
FILES = ('entries.json', 'fronts.png', 'icons.png', 'footprints.png', 'may.png', 'brendan.png',
         'info.png', 'size.png', 'region.png', 'area_marker.png', 'area_glow.png',
         'area_unknown.png', 'title.png', 'selection.png', 'tabs.png')


def dex_assets():
    for name in FILES:
        yield '/pokedex/' + name, ('application/json' if name.endswith('.json') else 'image/png', cache / 'pokedex' / name)
    for name, mime in [('pokedex.js', 'text/javascript'), ('pokedex.css', 'text/css; charset=utf-8')]:
        yield '/' + name, (mime, Path('src') / name)
